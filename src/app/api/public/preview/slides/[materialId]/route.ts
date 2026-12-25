import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  isStorageFileNotFoundError,
  readStorageFile,
} from "@/lib/storage";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

interface SlidePreviewRouteContext {
  params: Promise<{ materialId: string }>;
}

export async function GET(
  request: Request,
  context: SlidePreviewRouteContext,
) {
  const rate = checkRateLimit({
    key: `slide-preview:${getClientIp(request)}`,
    limit: 60,
    windowMs: 60 * 1000,
  });
  if (!rate.allowed) {
    const limited = rateLimitResponse(rate.retryAfterSeconds);
    limited.headers.set("Cache-Control", "private, no-store");
    return limited;
  }

  const { materialId } = await context.params;

  let material;
  try {
    material = await prisma.material.findUnique({
      where: { id: materialId },
      select: {
        isFreePreview: true,
        slidePdfPath: true,
        slideOriginalPath: true,
        chapter: {
          select: {
            course: { select: { status: true } },
          },
        },
      },
    });
  } catch (error) {
    console.error(
      `Gagal memuat data preview slide ${materialId}:`,
      error,
    );
    return NextResponse.json(
      { error: "Gagal memuat preview slide. Coba lagi beberapa saat." },
      { status: 500 },
    );
  }

  if (
    !material ||
    !material.isFreePreview ||
    material.chapter.course.status !== "PUBLISHED"
  ) {
    return NextResponse.json(
      { error: "Preview slide tidak ditemukan." },
      { status: 404 },
    );
  }

  const pdfPath =
    material.slidePdfPath ??
    (material.slideOriginalPath &&
    material.slideOriginalPath.toLowerCase().endsWith(".pdf")
      ? material.slideOriginalPath
      : null);

  if (!pdfPath) {
    return NextResponse.json(
      { error: "Berkas preview slide belum tersedia." },
      { status: 404 },
    );
  }

  try {
    const fileBuffer = await readStorageFile(pdfPath);
    return new Response(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="preview-slide.pdf"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (isStorageFileNotFoundError(error)) {
      return NextResponse.json(
        { error: "Berkas preview slide tidak ditemukan." },
        { status: 404 },
      );
    }
    console.error(
      `Gagal membaca berkas preview slide ${materialId}:`,
      error,
    );
    return NextResponse.json(
      { error: "Berkas preview slide gagal dimuat. Coba lagi beberapa saat." },
      { status: 500 },
    );
  }
}
