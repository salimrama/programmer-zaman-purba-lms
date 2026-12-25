import path from "node:path";
import { Prisma } from "@/generated/prisma/client";
import { AdminActionError } from "@/app/admin/_lib/api";
import { prisma } from "@/lib/db";
import {
  ARTICLE_MEDIA_MAX_SIZES,
  createStorageFileName,
  deleteStorageFile,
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
  normalizeArticleMediaPath,
  type ArticleMediaKindValue,
  type ArticleMediaReference,
} from "@/lib/article-media/document";

type TransactionClient = Prisma.TransactionClient;
type DbClient = TransactionClient | typeof prisma;

const ARTICLE_MEDIA_LOCK_KEY = 728393;

async function lockArticleMediaTransaction(tx: TransactionClient) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ARTICLE_MEDIA_LOCK_KEY}::bigint)`;
}

async function removeStorageFileWithLog(
  filePath: string,
  context: string,
): Promise<boolean> {
  try {
    await deleteStorageFile(filePath);
    return true;
  } catch (error) {
    console.error(
      `[article-media] ${context}: gagal menghapus berkas ${filePath}`,
      error,
    );
    return false;
  }
}

async function saveArticleUploadFile(
  dir: "articles" | "videos" | "slides",
  fileName: string,
  buffer: Buffer,
  maxSizeBytes: number,
  failureMessage: string,
) {
  try {
    return await saveUploadedFile(dir, fileName, buffer, { maxSizeBytes });
  } catch (error) {
    console.error(`[article-media] ${failureMessage}:`, error);
    throw new AdminActionError(
      `${failureMessage}. Coba lagi beberapa saat.`,
      500,
    );
  }
}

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
  const fileName =
    input.fileName.trim() ||
    (kind === "image"
      ? "foto.jpg"
      : kind === "video"
        ? "video.mp4"
        : "slide.pdf");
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
    const savedPath = await saveArticleUploadFile(
      "articles",
      fileName,
      buffer,
      ARTICLE_MEDIA_MAX_SIZES.image,
      "Gagal menyimpan foto artikel",
    );
    try {
      await prisma.articleMedia.create({
        data: {
          path: savedPath,
          kind: "IMAGE",
          uploadedById: input.uploadedById,
        },
      });
    } catch (error) {
      console.error("[article-media] Gagal mencatat foto artikel:", error);
      await removeStorageFileWithLog(savedPath, "rollback unggah foto");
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
    const savedPath = await saveArticleUploadFile(
      "videos",
      fileName,
      buffer,
      ARTICLE_MEDIA_MAX_SIZES.video,
      "Gagal menyimpan video artikel",
    );
    try {
      await prisma.articleMedia.create({
        data: {
          path: savedPath,
          kind: "VIDEO",
          uploadedById: input.uploadedById,
        },
      });
    } catch (error) {
      console.error("[article-media] Gagal mencatat video artikel:", error);
      await removeStorageFileWithLog(savedPath, "rollback unggah video");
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
    const originalPath = await saveArticleUploadFile(
      "slides",
      fileName,
      buffer,
      ARTICLE_MEDIA_MAX_SIZES.slide,
      "Gagal menyimpan berkas slide artikel",
    );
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
      try {
        pdfPath = await writeStorageFile(`slides/${pdfFileName}`, pdfBuffer);
      } catch (error) {
        console.error(
          "[article-media] Gagal menyimpan hasil konversi slide artikel:",
          error,
        );
        throw new AdminActionError(
          "Gagal menyimpan berkas slide artikel. Coba lagi beberapa saat.",
          500,
        );
      }
      createdPaths.push(pdfPath);
    }

    let pageCount: number;
    try {
      pageCount = await countPdfPages(pdfBuffer);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Jumlah halaman slide tidak dapat dihitung";
      console.error(
        "[article-media] Gagal menghitung halaman slide artikel:",
        error,
      );
      throw new AdminActionError(message, 400);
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
      try {
        await prisma.articleMedia.deleteMany({
          where: { path: { in: createdPaths }, materialId: null },
        });
      } catch (cleanupError) {
        console.error(
          "[article-media] Gagal membersihkan baris media slide saat rollback:",
          cleanupError,
        );
      }
      await Promise.all(
        createdPaths.map((filePath) =>
          removeStorageFileWithLog(filePath, "rollback unggah slide"),
        ),
      );
    }
    throw error;
  }
}

async function collectReferencedArticlePaths(
  client: DbClient,
  paths: string[],
  options?: { excludeMaterialId?: string; excludePendingMediaRows?: boolean },
) {
  const referenced = new Set<string>();
  const candidates = Array.from(new Set(paths.filter(Boolean)));
  const candidateSet = new Set(candidates);
  if (candidates.length === 0) {
    return referenced;
  }

  const mediaWhere: Prisma.ArticleMediaWhereInput = {
    path: { in: candidates },
  };
  if (options?.excludePendingMediaRows) {
    mediaWhere.materialId = { not: null };
  } else if (options?.excludeMaterialId) {
    mediaWhere.OR = [
      { materialId: null },
      { materialId: { not: options.excludeMaterialId } },
    ];
  }
  const mediaRows = await client.articleMedia.findMany({
    where: mediaWhere,
    select: { path: true },
  });
  for (const row of mediaRows) {
    if (candidateSet.has(row.path)) {
      referenced.add(row.path);
    }
  }

  const materialScope: Prisma.MaterialWhereInput = options?.excludeMaterialId
    ? { id: { not: options.excludeMaterialId } }
    : {};
  const directMaterials = await client.material.findMany({
    where: {
      ...materialScope,
      OR: [
        { videoPathOrUrl: { in: candidates } },
        { articleImagePath: { in: candidates } },
        { slideOriginalPath: { in: candidates } },
        { slidePdfPath: { in: candidates } },
      ],
    },
    select: {
      videoPathOrUrl: true,
      articleImagePath: true,
      slideOriginalPath: true,
      slidePdfPath: true,
    },
  });
  for (const material of directMaterials) {
    const values = [
      material.videoPathOrUrl,
      material.articleImagePath,
      material.slideOriginalPath,
      material.slidePdfPath,
    ];
    for (const value of values) {
      if (value && candidateSet.has(value)) {
        referenced.add(value);
      }
    }
  }

  const contentMaterials = await client.material.findMany({
    where: {
      ...materialScope,
      articleContent: { not: Prisma.DbNull },
    },
    select: { articleContent: true },
  });
  for (const material of contentMaterials) {
    for (const mediaPath of collectArticleMediaPaths(material.articleContent)) {
      if (candidateSet.has(mediaPath)) {
        referenced.add(mediaPath);
      }
    }
  }

  return referenced;
}

export interface DiscardPendingArticleMediaOptions {
  tx?: TransactionClient;
}

export async function discardPendingArticleMedia(
  paths: string[],
  options?: DiscardPendingArticleMediaOptions,
) {
  const normalized: string[] = [];
  for (const candidate of paths) {
    const safePath = normalizeArticleMediaPath(candidate);
    if (safePath && articleMediaKindForPath(safePath)) {
      normalized.push(safePath);
    }
  }
  const uniquePaths = Array.from(new Set(normalized));
  if (uniquePaths.length === 0) {
    return [] as string[];
  }

  const run = async (tx: TransactionClient) => {
    await lockArticleMediaTransaction(tx);
    const pendingRows = await tx.articleMedia.findMany({
      where: {
        path: { in: uniquePaths },
        materialId: null,
      },
      select: { path: true },
    });
    if (pendingRows.length === 0) {
      return [] as string[];
    }
    const pendingPaths = pendingRows.map((row) => row.path);
    const referenced = await collectReferencedArticlePaths(tx, pendingPaths, {
      excludePendingMediaRows: true,
    });
    const deletablePaths = pendingPaths.filter(
      (filePath) => !referenced.has(filePath),
    );
    const skippedPaths = pendingPaths.filter((filePath) =>
      referenced.has(filePath),
    );
    if (skippedPaths.length > 0) {
      console.warn(
        "[article-media] Melewati media sementara yang masih direferensikan:",
        skippedPaths.join(", "),
      );
    }
    if (deletablePaths.length === 0) {
      return [] as string[];
    }

    const failedPaths: string[] = [];
    for (const filePath of deletablePaths) {
      const deleted = await removeStorageFileWithLog(
        filePath,
        "pembersihan media sementara",
      );
      if (!deleted) {
        failedPaths.push(filePath);
      }
    }
    if (failedPaths.length > 0) {
      throw new AdminActionError(
        "Gagal menghapus berkas media artikel sementara.",
        500,
      );
    }

    await tx.articleMedia.deleteMany({
      where: {
        path: { in: deletablePaths },
        materialId: null,
      },
    });
    return deletablePaths;
  };

  if (options?.tx) {
    return run(options.tx);
  }
  return prisma.$transaction(run, { timeout: 15_000, maxWait: 5_000 });
}

export function addCoverReference(
  references: ArticleMediaReference[],
  coverPath: string | null,
) {
  if (!coverPath || !coverPath.trim()) {
    return references;
  }
  const safeCoverPath = normalizeArticleMediaPath(coverPath);
  if (!safeCoverPath || articleMediaKindForPath(safeCoverPath) !== "IMAGE") {
    throw new AdminActionError(
      "Path sampul artikel tidak valid atau tidak diizinkan.",
      400,
    );
  }
  if (references.some((reference) => reference.path === safeCoverPath)) {
    return references;
  }
  return [...references, { path: safeCoverPath, kind: "IMAGE" as const }];
}

export async function verifyArticleMediaReferences(
  references: ArticleMediaReference[],
) {
  const normalized: ArticleMediaReference[] = [];
  const seen = new Set<string>();

  for (const reference of references) {
    const safePath = normalizeArticleMediaPath(reference.path);
    if (!safePath) {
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
    let stat;
    try {
      stat = await statStorageFile(safePath);
    } catch (error) {
      console.error(
        `[article-media] Gagal memeriksa berkas media artikel ${safePath}:`,
        error,
      );
      throw new AdminActionError(
        "Gagal memeriksa berkas media artikel di penyimpanan.",
        500,
      );
    }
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
  await lockArticleMediaTransaction(tx);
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
  await lockArticleMediaTransaction(tx);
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
  const safePath = normalizeArticleMediaPath(filePath);
  if (!safePath) {
    return false;
  }
  const referenced = await collectReferencedArticlePaths(
    prisma,
    [safePath],
    { excludeMaterialId },
  );
  return referenced.has(safePath);
}

export async function cleanupUnreferencedFiles(
  paths: string[],
  excludeMaterialId?: string,
) {
  const normalized: string[] = [];
  for (const rawPath of paths) {
    if (!rawPath) {
      continue;
    }
    const safePath = normalizeArticleMediaPath(rawPath);
    if (!safePath) {
      console.warn(
        "[article-media] Path media artikel tidak valid dilewati saat cleanup:",
        rawPath,
      );
      continue;
    }
    normalized.push(safePath);
  }
  const unique = Array.from(new Set(normalized));
  if (unique.length === 0) {
    return;
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await lockArticleMediaTransaction(tx);
        const referenced = await collectReferencedArticlePaths(tx, unique, {
          excludeMaterialId,
        });
        const deletable = unique.filter(
          (filePath) => !referenced.has(filePath),
        );
        for (const filePath of deletable) {
          try {
            const stat = await statStorageFile(filePath);
            if (!stat) {
              continue;
            }
            await deleteStorageFile(filePath);
          } catch (error) {
            console.error(
              `[article-media] Gagal menghapus berkas media artikel ${filePath}:`,
              error,
            );
          }
        }
      },
      { timeout: 30_000, maxWait: 5_000 },
    );
  } catch (error) {
    console.error(
      "[article-media] Gagal menjalankan pembersihan media artikel:",
      error,
    );
    throw error;
  }
}
