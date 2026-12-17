import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { readStorageFile } from "@/lib/storage";

interface SlidePreviewRouteContext {
  params: Promise<{ materialId: string }>;
}

export async function GET(
  _request: Request,
  context: SlidePreviewRouteContext,
) {
  const { materialId } = await context.params;

  const material = await prisma.material.findUnique({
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
  } catch {
    return NextResponse.json(
      { error: "Berkas preview slide tidak ditemukan." },
      { status: 404 },
    );
  }
}
