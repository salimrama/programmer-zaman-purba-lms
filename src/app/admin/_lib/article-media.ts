import path from "node:path";
import { Prisma } from "@/generated/prisma/client";
import { AdminActionError } from "@/app/admin/_lib/api";
import { prisma } from "@/lib/db";
import {
  ARTICLE_MEDIA_MAX_SIZES,
  createStorageFileName,
  deleteStorageFile,
  normalizeStoragePath,
  saveUploadedFile,
  statStorageFile,
  validateFileUpload,
  writeStorageFile,
} from "@/lib/storage";
import {
  convertOfficeBufferToPdf,
  countPdfPages,
} from "@/lib/slide-converter/libreoffice";
import {
  articleMediaKindForPath,
  collectArticleMediaPaths,
  type ArticleMediaKindValue,
  type ArticleMediaReference,
} from "@/lib/article-media/document";

type TransactionClient = Prisma.TransactionClient;

export type ArticleMediaUploadKind = "image" | "video" | "slide";

export interface StoredArticleMediaUpload {
  kind: ArticleMediaKindValue;
  path: string;
  url: string;
  originalPath?: string;
  pdfPath?: string;
  fileName?: string;
  originalExtension?: string;
  pageCount?: number;
  fileSizeBytes?: number;
}

export function storageFilePathToUrl(relativePath: string) {
  return `/api/files/${relativePath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
}

function uploadFileToUrl(relativePath: string) {
  return storageFilePathToUrl(relativePath);
}

function ensureValidMediaKind(value: string): ArticleMediaUploadKind {
  if (value === "image" || value === "video" || value === "slide") {
    return value;
  }
  throw new AdminActionError("Jenis media artikel tidak dikenal", 400);
}

export async function storeArticleMediaUpload(input: {
  kind: string;
  fileName: string;
  buffer: Buffer;
  uploadedById: string;
}): Promise<StoredArticleMediaUpload> {
  const kind = ensureValidMediaKind(input.kind);
  const fileName = input.fileName.trim() || (kind === "image" ? "foto.jpg" : kind === "video" ? "video.mp4" : "slide.pdf");
  const buffer = input.buffer;

  if (kind === "image") {
    const validation = validateFileUpload(
      "articles",
      fileName,
      buffer.byteLength,
      buffer,
      { maxSizeBytes: ARTICLE_MEDIA_MAX_SIZES.image },
    );
    if (!validation.valid) {
      throw new AdminActionError(validation.error, 400);
    }
    const savedPath = await saveUploadedFile("articles", fileName, buffer, {
      maxSizeBytes: ARTICLE_MEDIA_MAX_SIZES.image,
    }).catch((error: unknown) => {
      throw new AdminActionError(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan foto artikel",
        400,
      );
    });
    try {
      await prisma.articleMedia.create({
        data: {
          path: savedPath,
          kind: "IMAGE",
          uploadedById: input.uploadedById,
        },
      });
    } catch (error) {
      await deleteStorageFile(savedPath).catch(() => undefined);
      throw error;
    }
    return {
      kind: "IMAGE",
      path: savedPath,
      url: uploadFileToUrl(savedPath),
      fileName,
      fileSizeBytes: buffer.byteLength,
    };
  }

  if (kind === "video") {
    const validation = validateFileUpload(
      "videos",
      fileName,
      buffer.byteLength,
      buffer,
      { maxSizeBytes: ARTICLE_MEDIA_MAX_SIZES.video },
    );
    if (!validation.valid) {
      throw new AdminActionError(validation.error, 400);
    }
    const savedPath = await saveUploadedFile("videos", fileName, buffer, {
      maxSizeBytes: ARTICLE_MEDIA_MAX_SIZES.video,
    }).catch((error: unknown) => {
      throw new AdminActionError(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan video artikel",
        400,
      );
    });
    try {
      await prisma.articleMedia.create({
        data: {
          path: savedPath,
          kind: "VIDEO",
          uploadedById: input.uploadedById,
        },
      });
    } catch (error) {
      await deleteStorageFile(savedPath).catch(() => undefined);
      throw error;
    }
    return {
      kind: "VIDEO",
      path: savedPath,
      url: uploadFileToUrl(savedPath),
      fileName,
      fileSizeBytes: buffer.byteLength,
    };
  }

  const validation = validateFileUpload(
    "slides",
    fileName,
    buffer.byteLength,
    buffer,
    { maxSizeBytes: ARTICLE_MEDIA_MAX_SIZES.slide },
  );
  if (!validation.valid) {
    throw new AdminActionError(validation.error, 400);
  }

  const extension = path
    .extname(fileName)
    .toLowerCase()
    .replace(".", "");
  const createdPaths: string[] = [];

  try {
    const originalPath = await saveUploadedFile("slides", fileName, buffer, {
      maxSizeBytes: ARTICLE_MEDIA_MAX_SIZES.slide,
    }).catch((error: unknown) => {
      throw new AdminActionError(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan berkas slide artikel",
        400,
      );
    });
    createdPaths.push(originalPath);

    let pdfBuffer: Buffer;
    let pdfPath: string;
    if (extension === "pdf") {
      pdfBuffer = buffer;
      pdfPath = originalPath;
    } else {
      try {
        pdfBuffer = await convertOfficeBufferToPdf(buffer, extension);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Konversi slide gagal diproses";
        throw new AdminActionError(
          message,
          message.includes("tidak tersedia") ? 500 : 400,
        );
      }
      const pdfFileName = createStorageFileName(
        fileName.replace(/\.[^.]+$/, ".pdf"),
      );
      pdfPath = await writeStorageFile(`slides/${pdfFileName}`, pdfBuffer);
      createdPaths.push(pdfPath);
    }

    let pageCount: number;
    try {
      pageCount = await countPdfPages(pdfBuffer);
    } catch (error) {
      throw new AdminActionError(
        error instanceof Error
          ? error.message
          : "Jumlah halaman slide tidak dapat dihitung",
        400,
      );
    }

    const rows = [
      { path: originalPath, kind: "SLIDE" as const },
      ...(pdfPath !== originalPath
        ? [{ path: pdfPath, kind: "SLIDE" as const }]
        : []),
    ];
    for (const row of rows) {
      await prisma.articleMedia.create({
        data: {
          path: row.path,
          kind: row.kind,
          uploadedById: input.uploadedById,
        },
      });
    }

    return {
      kind: "SLIDE",
      path: pdfPath,
      pdfPath,
      originalPath,
      originalExtension: extension,
      fileName,
      pageCount,
      fileSizeBytes: buffer.byteLength,
      url: uploadFileToUrl(pdfPath),
    };
  } catch (error) {
    if (createdPaths.length > 0) {
      await prisma.articleMedia
        .deleteMany({
          where: { path: { in: createdPaths }, materialId: null },
        })
        .catch(() => undefined);
      await Promise.all(
        createdPaths.map((filePath) =>
          deleteStorageFile(filePath).catch(() => undefined),
        ),
      );
    }
    throw error;
  }
}

export async function discardPendingArticleMedia(paths: string[]) {
  const normalized: string[] = [];
  for (const candidate of paths) {
    try {
      const safePath = normalizeStoragePath(candidate);
      if (articleMediaKindForPath(safePath)) {
        normalized.push(safePath);
      }
    } catch {
      continue;
    }
  }
  const uniquePaths = Array.from(new Set(normalized));
  if (uniquePaths.length === 0) {
    return [] as string[];
  }

  const pendingRows = await prisma.articleMedia.findMany({
    where: {
      path: { in: uniquePaths },
      materialId: null,
    },
    select: { path: true },
  });
  if (pendingRows.length === 0) {
    return [] as string[];
  }
  const deletablePaths = pendingRows.map((row) => row.path);
  await prisma.articleMedia.deleteMany({
    where: {
      path: { in: deletablePaths },
      materialId: null,
    },
  });
  await Promise.all(
    deletablePaths.map((filePath) =>
      deleteStorageFile(filePath).catch(() => undefined),
    ),
  );
  return deletablePaths;
}

export function addCoverReference(
  references: ArticleMediaReference[],
  coverPath: string | null,
) {
  if (
    coverPath &&
    articleMediaKindForPath(coverPath) === "IMAGE" &&
    !references.some((reference) => reference.path === coverPath)
  ) {
    return [...references, { path: coverPath, kind: "IMAGE" as const }];
  }
  return references;
}

export async function verifyArticleMediaReferences(
  references: ArticleMediaReference[],
) {
  const normalized: ArticleMediaReference[] = [];
  const seen = new Set<string>();

  for (const reference of references) {
    let safePath: string;
    try {
      safePath = normalizeStoragePath(reference.path);
    } catch {
      throw new AdminActionError("Path media artikel tidak valid", 400);
    }
    const expectedKind = articleMediaKindForPath(safePath);
    if (!expectedKind || expectedKind !== reference.kind) {
      throw new AdminActionError("Jenis media artikel tidak sesuai", 400);
    }
    if (!seen.has(safePath)) {
      seen.add(safePath);
      normalized.push({ path: safePath, kind: expectedKind });
    }
    const stat = await statStorageFile(safePath);
    if (!stat) {
      throw new AdminActionError(
        "Berkas media artikel tidak ditemukan di penyimpanan",
        400,
      );
    }
  }

  return normalized;
}

export async function bindArticleMediaReferences(
  tx: TransactionClient,
  materialId: string,
  references: ArticleMediaReference[],
  uploadedById?: string | null,
) {
  for (const reference of references) {
    const existing = await tx.articleMedia.findUnique({
      where: { path: reference.path },
      select: { id: true, materialId: true },
    });
    if (existing?.materialId && existing.materialId !== materialId) {
      throw new AdminActionError(
        "Media artikel ini sudah terikat ke materi lain",
        400,
      );
    }
    if (existing) {
      await tx.articleMedia.update({
        where: { id: existing.id },
        data: { kind: reference.kind, materialId },
      });
    } else {
      await tx.articleMedia.create({
        data: {
          path: reference.path,
          kind: reference.kind,
          materialId,
          uploadedById: uploadedById ?? null,
        },
      });
    }
  }
}

export async function syncArticleMediaReferences(
  tx: TransactionClient,
  materialId: string,
  references: ArticleMediaReference[],
  uploadedById?: string | null,
) {
  const currentRows = await tx.articleMedia.findMany({
    where: { materialId },
    select: { id: true, path: true },
  });
  const nextPathSet = new Set(references.map((reference) => reference.path));
  const staleRows = currentRows.filter((row) => !nextPathSet.has(row.path));

  await bindArticleMediaReferences(tx, materialId, references, uploadedById);

  if (staleRows.length > 0) {
    await tx.articleMedia.deleteMany({
      where: {
        id: { in: staleRows.map((row) => row.id) },
        materialId,
      },
    });
  }

  return staleRows.map((row) => row.path);
}

export async function isStoragePathReferencedByAnotherMaterial(
  filePath: string,
  excludeMaterialId?: string,
) {
  const mediaOwner = await prisma.articleMedia.findFirst({
    where: {
      path: filePath,
      materialId: {
        not: null,
        ...(excludeMaterialId
          ? { not: excludeMaterialId }
          : {}),
      },
    },
    select: { id: true },
  });
  if (mediaOwner) {
    return true;
  }

  const [material, contentMaterials] = await Promise.all([
    prisma.material.findFirst({
      where: {
        ...(excludeMaterialId ? { id: { not: excludeMaterialId } } : {}),
        OR: [
          { videoPathOrUrl: filePath },
          { articleImagePath: filePath },
          { slideOriginalPath: filePath },
          { slidePdfPath: filePath },
        ],
      },
      select: { id: true },
    }),
    prisma.material.findMany({
      where: {
        ...(excludeMaterialId ? { id: { not: excludeMaterialId } } : {}),
        articleContent: { not: Prisma.DbNull },
      },
      select: { articleContent: true },
    }),
  ]);
  if (material) {
    return true;
  }
  return contentMaterials.some((item) =>
    collectArticleMediaPaths(item.articleContent).includes(filePath),
  );
}

export async function cleanupUnreferencedFiles(
  paths: string[],
  excludeMaterialId?: string,
) {
  const unique = Array.from(new Set(paths.filter(Boolean)));
  for (const filePath of unique) {
    try {
      const safePath = normalizeStoragePath(filePath);
      const referenced = await isStoragePathReferencedByAnotherMaterial(
        safePath,
        excludeMaterialId,
      );
      if (!referenced) {
        await deleteStorageFile(safePath).catch(() => undefined);
      }
    } catch {
      continue;
    }
  }
}
