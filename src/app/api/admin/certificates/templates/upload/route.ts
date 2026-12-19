import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { createAuditLog } from "@/lib/audit";
import {
  MAX_CERTIFICATE_TEMPLATE_BYTES,
  MAX_CERTIFICATE_TEMPLATE_DIMENSION,
  detectSupportedImageMime,
  parseImageDimensions,
} from "@/lib/image-dimensions";
import { saveUploadedFile } from "@/lib/storage";

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  try {
    const formData = await request.formData();
    const value = formData.get("file");
    if (
      typeof File === "undefined" ||
      !(value instanceof File) ||
      value.size <= 0
    ) {
      throw new AdminActionError("Pilih berkas gambar PNG atau JPG terlebih dahulu", 400);
    }
    if (value.size > MAX_CERTIFICATE_TEMPLATE_BYTES) {
      throw new AdminActionError("Ukuran gambar background maksimal 5 MB", 400);
    }

    const buffer = Buffer.from(await value.arrayBuffer());
    const mimeType = detectSupportedImageMime(buffer);
    const dimensions = parseImageDimensions(buffer);
    if (!mimeType || !dimensions) {
      throw new AdminActionError(
        "Format gambar tidak valid. Gunakan berkas PNG atau JPG asli.",
        400,
      );
    }
    if (
      dimensions.width > MAX_CERTIFICATE_TEMPLATE_DIMENSION ||
      dimensions.height > MAX_CERTIFICATE_TEMPLATE_DIMENSION
    ) {
      throw new AdminActionError(
        "Dimensi gambar background maksimal 4096 × 4096 px",
        400,
      );
    }

    const extension = mimeType === "image/png" ? "png" : "jpg";
    const storedPath = await saveUploadedFile(
      "templates",
      `background-sertifikat.${extension}`,
      buffer,
    );

    await createAuditLog({
      actorId: admin.id,
      action: "Mengunggah background template sertifikat",
      target: value.name || "background-sertifikat",
      detail: `Background ${dimensions.width} × ${dimensions.height} px disimpan di ${storedPath}`,
    });

    return NextResponse.json({
      message: "Gambar background berhasil diunggah",
      bgImagePath: storedPath,
      bgWidth: dimensions.width,
      bgHeight: dimensions.height,
      mimeType,
      previewUrl: `/api/files/${storedPath
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/")}`,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal mengunggah gambar background.");
  }
}
