import { AdminActionError } from "@/app/admin/_lib/api";
import {
  MAX_CERTIFICATE_TEMPLATE_BYTES,
  MAX_CERTIFICATE_TEMPLATE_DIMENSION,
  detectSupportedImageMime,
  parseImageDimensions,
} from "@/lib/image-dimensions";
import {
  isStorageFileNotFoundError,
  normalizeStoragePath,
  readStorageFile,
} from "@/lib/storage";

export interface VerifiedTemplateBackground {
  path: string;
  width: number;
  height: number;
  mimeType: "image/png" | "image/jpeg";
}

export async function verifyTemplateBackground(input: {
  bgImagePath: string;
  bgWidth: number;
  bgHeight: number;
}): Promise<VerifiedTemplateBackground> {
  let normalized: string;
  try {
    normalized = normalizeStoragePath(input.bgImagePath);
  } catch {
    throw new AdminActionError("Path background sertifikat tidak valid", 400);
  }
  if (!normalized.startsWith("templates/")) {
    throw new AdminActionError("Background sertifikat harus berada di folder templates", 400);
  }

  let buffer: Buffer;
  try {
    buffer = await readStorageFile(normalized);
  } catch (error) {
    if (isStorageFileNotFoundError(error)) {
      throw new AdminActionError(
        "Berkas background sertifikat tidak ditemukan",
        400,
      );
    }
    console.error(
      `[certificate-template] Gagal membaca background ${normalized}:`,
      error,
    );
    throw new AdminActionError(
      "Gagal membaca berkas background sertifikat. Coba lagi beberapa saat.",
      500,
    );
  }

  if (buffer.length <= 0 || buffer.length > MAX_CERTIFICATE_TEMPLATE_BYTES) {
    throw new AdminActionError("Ukuran background sertifikat maksimal 5 MB", 400);
  }
  const mimeType = detectSupportedImageMime(buffer);
  const dimensions = parseImageDimensions(buffer);
  if (!mimeType || !dimensions) {
    throw new AdminActionError("Background sertifikat harus berupa PNG atau JPG yang valid", 400);
  }
  if (
    dimensions.width !== input.bgWidth ||
    dimensions.height !== input.bgHeight
  ) {
    throw new AdminActionError(
      `Dimensi background tidak sesuai dengan berkas asli (${dimensions.width} × ${dimensions.height} px)`,
      400,
    );
  }
  if (
    dimensions.width > MAX_CERTIFICATE_TEMPLATE_DIMENSION ||
    dimensions.height > MAX_CERTIFICATE_TEMPLATE_DIMENSION
  ) {
    throw new AdminActionError("Dimensi background maksimal 4096 × 4096 px", 400);
  }

  return {
    path: normalized,
    width: dimensions.width,
    height: dimensions.height,
    mimeType,
  };
}
