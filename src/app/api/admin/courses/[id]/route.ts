import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import {
  cleanupUnreferencedFiles,
} from "@/app/admin/_lib/article-media";
import { collectArticleMediaPaths } from "@/lib/article-media/document";
import { courseSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { requireSameOrigin } from "@/lib/security/http";
import { prisma } from "@/lib/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  const parsed = await parseJsonBody(request, courseSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;
  const discountPrice = data.discountPrice ?? null;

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
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "course" WHERE id = ${id} FOR UPDATE
      `;
      const existing = await tx.course.findUnique({
        where: { id },
        select: {
          id: true,
          code: true,
          title: true,
          hasCertificateTemplate: true,
          certificateTemplateId: true,
          certificateTemplate: {
            select: { id: true, name: true },
          },
        },
      });
      if (!existing) {
        throw new AdminActionError("Kelas tidak ditemukan", 404);
      }

      if (data.status === "DRAFT") {
        const publishedPackageCount = await tx.packageCourse.count({
          where: { courseId: id, package: { status: "PUBLISHED" } },
        });
        if (publishedPackageCount > 0) {
          throw new AdminActionError(
            "Kelas tidak dapat diubah menjadi Draft karena masih tergabung dalam paket berstatus Terbit. Ubah paket tersebut terlebih dahulu.",
            409,
          );
        }
      }

      const requestedTemplateId =
        data.certificateTemplateId !== undefined
          ? data.certificateTemplateId
          : existing.certificateTemplateId;
      let nextTemplate: { id: string; name: string } | null = null;
      if (requestedTemplateId) {
        nextTemplate = await tx.certificateTemplate.findUnique({
          where: { id: requestedTemplateId },
          select: { id: true, name: true },
        });
        if (!nextTemplate) {
          throw new AdminActionError(
            "Template sertifikat yang dipilih tidak ditemukan",
            404,
          );
        }
      }

      if (data.status === "PUBLISHED" && requestedTemplateId === null) {
        throw new AdminActionError(
          "Status Terbit baru bisa dipilih setelah kelas terhubung ke template sertifikat",
          400,
        );
      }

      const templateChanged =
        requestedTemplateId !== existing.certificateTemplateId;
      const updated = await tx.course.update({
        where: { id },
        data: {
          title: data.title,
          category: data.category,
          level: data.level,
          price: data.price,
          discountPrice,
          status: data.status,
          description: data.description,
          cardTheme: data.cardTheme,
          hasCertificateTemplate: requestedTemplateId !== null,
          ...(templateChanged
            ? {
                certificateTemplate: requestedTemplateId
                  ? { connect: { id: requestedTemplateId } }
                  : { disconnect: true },
              }
            : {}),
        },
        select: { title: true, code: true },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Memperbarui kelas",
          target: updated.title,
          detail: `Data kelas ${updated.code} diperbarui`,
        },
        tx,
      );
      if (templateChanged) {
        const oldTemplateName =
          existing.certificateTemplate?.name ?? "Tanpa template";
        const newTemplateName = nextTemplate?.name ?? "Tanpa template";
        await createAuditLog(
          {
            actorId: admin.id,
            action: "Mengganti template sertifikat kelas",
            target: updated.title,
            detail: `Kelas ${updated.title} (${updated.code}) mengganti template sertifikat dari "${oldTemplateName}" ke "${newTemplateName}". Perubahan hanya berlaku untuk lulusan baru.`,
          },
          tx,
        );
      }
    });

    return NextResponse.json({
      message: `Perubahan kelas ${data.title} berhasil disimpan.`,
    });
  } catch (error) {
    return actionErrorResponse(
      error,
      "Gagal memperbarui kelas. Coba lagi beberapa saat.",
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  try {
    const files = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "course" WHERE id = ${id} FOR UPDATE
      `;
      const course = await tx.course.findUnique({
        where: { id },
        include: {
          chapters: {
            include: {
              materials: {
                select: {
                  videoSource: true,
                  videoPathOrUrl: true,
                  articleContent: true,
                  articleImagePath: true,
                  slideOriginalPath: true,
                  slidePdfPath: true,
                  articleMedia: { select: { path: true } },
                },
              },
            },
          },
        },
      });
      if (!course) {
        throw new AdminActionError("Kelas tidak ditemukan", 404);
      }

      const orderCount = await tx.order.count({ where: { courseId: id } });
      const orderCourseCount = await tx.orderCourse.count({
        where: { courseId: id },
      });
      const packageCourseCount = await tx.packageCourse.count({
        where: { courseId: id },
      });
      const enrollmentCount = await tx.enrollment.count({
        where: { courseId: id },
      });
      const certificateCount = await tx.certificate.count({
        where: { courseId: id },
      });
      if (orderCount + orderCourseCount + enrollmentCount + certificateCount > 0) {
        throw new AdminActionError(
          "Kelas tidak dapat dihapus karena sudah memiliki riwayat pesanan, enrollment, atau sertifikat.",
          409,
        );
      }
      if (packageCourseCount > 0) {
        throw new AdminActionError(
          "Kelas tidak dapat dihapus karena masih tergabung dalam paket. Keluarkan kelas dari paket terlebih dahulu.",
          409,
        );
      }

      const filePaths: string[] = [];
      for (const chapter of course.chapters) {
        for (const material of chapter.materials) {
          if (material.videoPathOrUrl?.startsWith("videos/")) {
            filePaths.push(material.videoPathOrUrl);
          }
          if (material.articleImagePath) {
            filePaths.push(material.articleImagePath);
          }
          for (const mediaPath of collectArticleMediaPaths(
            material.articleContent,
          )) {
            filePaths.push(mediaPath);
          }
          for (const media of material.articleMedia) {
            filePaths.push(media.path);
          }
          if (material.slideOriginalPath) {
            filePaths.push(material.slideOriginalPath);
          }
          if (material.slidePdfPath) {
            filePaths.push(material.slidePdfPath);
          }
        }
      }

      await tx.course.delete({ where: { id } });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menghapus kelas",
          target: course.title,
          detail: `Kelas ${course.code} beserta bab dan materinya dihapus`,
        },
        tx,
      );
      return filePaths;
    });

    await cleanupUnreferencedFiles(files);
    return NextResponse.json({
      message: "Kelas berhasil dihapus permanen.",
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2003"
    ) {
      return NextResponse.json(
        {
          error:
            "Kelas tidak dapat dihapus karena masih direferensikan data lain.",
        },
        { status: 409 },
      );
    }
    return actionErrorResponse(
      error,
      "Gagal menghapus kelas. Coba lagi beberapa saat.",
    );
  }
}
