import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { DEFAULT_CERT_COORD_CONFIG } from "@/app/admin/_lib/format";
import { generateUniqueCourseSlug } from "@/app/admin/_lib/slug";
import { courseSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { generateCode } from "@/lib/sequence";

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, courseSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;
  const discountPrice = data.discountPrice ?? null;

  if (data.status === "PUBLISHED") {
    return NextResponse.json(
      {
        error:
          "Status Terbit baru bisa dipilih setelah sertifikat kelas dibuat",
      },
      { status: 400 },
    );
  }

  if (
    discountPrice !== null &&
    (discountPrice < 0 || discountPrice >= data.price)
  ) {
    return NextResponse.json(
      {
        error:
          "Harga akhir diskon harus antara 0 dan lebih kecil dari harga normal",
      },
      { status: 400 },
    );
  }

  try {
    const course = await prisma.$transaction(async (tx) => {
      const code = await generateCode("KLS", { tx });
      const slug = await generateUniqueCourseSlug(tx, data.title);
      const created = await tx.course.create({
        data: {
          code,
          slug,
          title: data.title,
          category: data.category,
          level: data.level,
          price: data.price,
          discountPrice,
          status: data.status,
          description: data.description,
          cardTheme: data.cardTheme,
          hasCertificateTemplate: false,
          certPrefix: "PZP-KLS",
          certCoordConfig:
            DEFAULT_CERT_COORD_CONFIG as unknown as Prisma.InputJsonValue,
        },
        select: { id: true, code: true, title: true, slug: true },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah kelas",
          target: created.title,
          detail: `Kelas ${created.code} dibuat`,
        },
        tx,
      );
      return created;
    });

    return NextResponse.json({
      id: course.id,
      code: course.code,
      message: `Kelas ${course.title} berhasil dibuat. Tambahkan bab dan materi.`,
    });
  } catch (error) {
    if (error instanceof AdminActionError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return actionErrorResponse(
      error,
      "Gagal membuat kelas. Coba lagi beberapa saat.",
    );
  }
}
