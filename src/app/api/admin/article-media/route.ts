import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
} from "@/app/admin/_lib/api";
import {
  discardPendingArticleMedia,
  storeArticleMediaUpload,
} from "@/app/admin/_lib/article-media";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  ARTICLE_MEDIA_MAX_SIZES,
  normalizeStoragePath,
} from "@/lib/storage";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import {
  articleMediaKindForPath,
} from "@/lib/article-media/document";
import {
  readFormDataBodyLimited,
  readJsonBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";

const MAX_REQUEST_BYTES = 105 * 1024 * 1024;
const DELETE_REQUEST_MAX_BYTES = 64 * 1024;
const ENDPOINT_LABEL = "media artikel";

function maxFileBytesForKind(kind: string) {
  if (kind === "image") {
    return ARTICLE_MEDIA_MAX_SIZES.image;
  }
  if (kind === "video") {
    return ARTICLE_MEDIA_MAX_SIZES.video;
  }
  if (kind === "slide") {
    return ARTICLE_MEDIA_MAX_SIZES.slide;
  }
  return null;
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const rate = checkRateLimit({
    key: `article-media-upload:${admin.id}:${getClientIp(request)}`,
    limit: 40,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  let createdPaths: string[] = [];
  try {
    const bodyResult = await readFormDataBodyLimited(
      request,
      MAX_REQUEST_BYTES,
    );
    if (!bodyResult.ok) {
      if (bodyResult.response.status === 413) {
        throw new AdminActionError(
          "Ukuran unggahan terlalu besar. Maksimal 100 MB untuk video, 20 MB untuk slide, dan 5 MB untuk foto.",
          413,
        );
      }
      throw new AdminActionError("Format unggahan tidak valid", 400);
    }
    const formData = bodyResult.formData;

    const kindValue = formData.get("kind");
    const kind = typeof kindValue === "string" ? kindValue.trim() : "";
    const maxBytes = maxFileBytesForKind(kind);
    if (maxBytes === null) {
      throw new AdminActionError(
        "Pilih jenis media: foto, video, atau slide",
        400,
      );
    }

    const fileValue = formData.get("file");
    if (
      typeof File === "undefined" ||
      !(fileValue instanceof File) ||
      fileValue.size <= 0
    ) {
      throw new AdminActionError("Pilih berkas media yang akan diunggah", 400);
    }
    if (fileValue.size > maxBytes) {
      const maxMb = Math.round(maxBytes / (1024 * 1024));
      throw new AdminActionError(
        `Ukuran berkas melebihi batas maksimal ${maxMb} MB`,
        400,
      );
    }

    const buffer = Buffer.from(await fileValue.arrayBuffer());
    const stored = await storeArticleMediaUpload({
      kind,
      fileName: fileValue.name,
      buffer,
      uploadedById: admin.id,
    });

    createdPaths = Array.from(
      new Set(
        [stored.originalPath, stored.path, stored.pdfPath].filter(
          (value): value is string => Boolean(value),
        ),
      ),
    );

    await createAuditLog({
      actorId: admin.id,
      action: "Mengunggah media artikel",
      target: fileValue.name || ENDPOINT_LABEL,
      detail:
        stored.kind === "SLIDE"
          ? `Slide ${stored.fileName ?? fileValue.name} (${stored.pageCount ?? 0} halaman) disimpan di ${stored.pdfPath ?? stored.path}`
          : `Media ${stored.kind.toLowerCase()} disimpan di ${stored.path}`,
    });

    return NextResponse.json({
      message:
        stored.kind === "SLIDE"
          ? "Slide berhasil diunggah dan siap ditampilkan."
          : stored.kind === "VIDEO"
            ? "Video berhasil diunggah."
            : "Foto berhasil diunggah.",
      ...stored,
    });
  } catch (error) {
    if (createdPaths.length > 0) {
      try {
        await discardPendingArticleMedia(createdPaths);
      } catch (cleanupError) {
        console.error(
          "[article-media] Gagal membersihkan media pending setelah unggahan gagal:",
          cleanupError,
        );
      }
    }
    return actionErrorResponse(
      error,
      "Gagal mengunggah media artikel. Coba lagi beberapa saat.",
    );
  }
}

export async function DELETE(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const rate = checkRateLimit({
    key: `article-media-delete:${admin.id}:${getClientIp(request)}`,
    limit: 60,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  try {
    const jsonResult = await readJsonBodyLimited(
      request,
      DELETE_REQUEST_MAX_BYTES,
    );
    if (!jsonResult.ok) {
      if (jsonResult.response.status === 413) {
        throw new AdminActionError("Ukuran permintaan terlalu besar", 413);
      }
      throw new AdminActionError("Permintaan tidak valid", 400);
    }
    const body = jsonResult.data;

    if (
      !body ||
      typeof body !== "object" ||
      !Array.isArray((body as { paths?: unknown }).paths)
    ) {
      throw new AdminActionError("Daftar media tidak valid", 400);
    }

    const rawPaths = (body as { paths: unknown[] }).paths;
    if (
      rawPaths.length === 0 ||
      rawPaths.length > 200 ||
      !rawPaths.every((item) => typeof item === "string")
    ) {
      throw new AdminActionError("Daftar media tidak valid", 400);
    }

    const validPaths: string[] = [];
    for (const rawPath of rawPaths as string[]) {
      try {
        const safePath = normalizeStoragePath(rawPath);
        if (articleMediaKindForPath(safePath)) {
          validPaths.push(safePath);
        }
      } catch {
        continue;
      }
    }

    const removedPaths = await prisma.$transaction(
      async (tx) => {
        const discarded = await discardPendingArticleMedia(validPaths, { tx });
        if (discarded.length > 0) {
          await createAuditLog(
            {
              actorId: admin.id,
              action: "Menghapus media artikel sementara",
              target: "Media artikel sementara",
              detail: `Menghapus ${discarded.length} media sementara: ${discarded.join(", ")}`,
            },
            tx,
          );
        }
        return discarded;
      },
      { timeout: 30_000, maxWait: 5_000 },
    );
    return NextResponse.json({
      message:
        removedPaths.length > 0
          ? `${removedPaths.length} media sementara dibersihkan.`
          : "Tidak ada media sementara yang perlu dibersihkan.",
      removed: removedPaths.length,
    });
  } catch (error) {
    return actionErrorResponse(
      error,
      "Gagal membersihkan media artikel sementara.",
    );
  }
}
