import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  deleteStorageFile,
  MAX_IMAGE_SIZE_BYTES,
  saveUploadedFile,
  validateFileUpload,
} from "@/lib/storage";
import { requireApiSession } from "@/app/api/learning/_lib/auth";
import {
  ApiError,
  apiErrorResponse,
} from "@/app/api/learning/_lib/errors";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const MIME_EXTENSIONS: Record<string, string[]> = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
};

export async function POST(request: Request) {
  try {
    const rate = checkRateLimit({
      key: `avatar:${getClientIp(request)}`,
      limit: 20,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > 3 * 1024 * 1024) {
      throw new ApiError("Ukuran unggahan terlalu besar. Maksimal 2 MB", 413);
    }

    const user = await requireApiSession();

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ApiError("Format unggahan tidak valid", 400);
    }

    const file = formData.get("avatar");
    if (!(file instanceof File)) {
      throw new ApiError("Pilih berkas foto terlebih dahulu", 400);
    }

    if (file.size <= 0) {
      throw new ApiError("Berkas foto kosong atau tidak valid", 400);
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      throw new ApiError("Ukuran foto maksimal 2 MB", 400);
    }

    const allowedExtensions = MIME_EXTENSIONS[file.type];
    if (!allowedExtensions) {
      throw new ApiError(
        "Format foto harus JPG, PNG, atau WEBP",
        400,
      );
    }

    const originalName = file.name || `avatar.${allowedExtensions[0]}`;
    const extension = path.extname(originalName).toLowerCase().replace(".", "");
    if (!allowedExtensions.includes(extension)) {
      throw new ApiError(
        "Ekstensi berkas tidak sesuai dengan format foto. Gunakan JPG, PNG, atau WEBP",
        400,
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.byteLength > MAX_IMAGE_SIZE_BYTES) {
      throw new ApiError("Ukuran foto maksimal 2 MB", 400);
    }
    const contentValidation = validateFileUpload(
      "avatars",
      originalName,
      buffer.byteLength,
      buffer,
    );
    if (!contentValidation.valid) {
      throw new ApiError(contentValidation.error, 400);
    }

    let storedPath: string;
    try {
      storedPath = await saveUploadedFile("avatars", originalName, buffer);
    } catch (error) {
      console.error("Gagal menyimpan foto profil:", error);
      throw new ApiError(
        "Gagal menyimpan foto profil. Periksa kembali berkas lalu coba lagi.",
        400,
      );
    }

    const current = await prisma.user.findUnique({
      where: { id: user.id },
      select: { image: true },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: { image: storedPath },
    });

    const previousImage = current?.image;
    if (
      previousImage &&
      previousImage.startsWith("avatars/") &&
      previousImage !== storedPath
    ) {
      try {
        await deleteStorageFile(previousImage);
      } catch {
        // Berkas lama yang gagal dihapus tidak menghalangi pembaruan avatar.
      }
    }

    return NextResponse.json({
      success: true,
      image: storedPath,
      imageUrl: `/api/files/${storedPath}`,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
