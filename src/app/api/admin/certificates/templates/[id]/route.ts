import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { verifyTemplateBackground } from "@/app/admin/_lib/certificate-template";
import { cleanupStorageFiles } from "@/app/admin/_lib/material-service";
import { certificateTemplateSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { parseCertificateLayoutConfig } from "@/lib/certificate-template";
import { prisma } from "@/lib/db";

const CERT_PREFIX_PATTERN = /^[A-Za-z0-9-]+$/;

function normalizeCertPrefix(rawValue: string) {
  const normalized = rawValue.trim().toUpperCase();
  if (
    normalized.length < 3 ||
    normalized.length > 30 ||
    !CERT_PREFIX_PATTERN.test(normalized)
  ) {
    throw new AdminActionError(
      "Awalan kode sertifikat minimal 3 karakter dan hanya boleh berisi huruf, angka, serta tanda hubung",
      400,
    );
  }
  return normalized;
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  const parsed = await parseJsonBody(request, certificateTemplateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  try {
    const background = await verifyTemplateBackground({
      bgImagePath: data.bgImagePath,
      bgWidth: data.bgWidth,
      bgHeight: data.bgHeight,
    });
    const layoutConfig = parseCertificateLayoutConfig(data.layoutConfig);
    const courseId = data.courseId.trim();
    const certPrefix = courseId
      ? normalizeCertPrefix(data.certPrefix)
      : data.certPrefix.trim();

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.certificateTemplate.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          bgImagePath: true,
        },
      });
      if (!existing) {
        throw new AdminActionError("Template sertifikat tidak ditemukan", 404);
      }

      if (courseId) {
        const course = await tx.course.findUnique({
          where: { id: courseId },
          select: { id: true, title: true, code: true },
        });
        if (!course) {
          throw new AdminActionError("Kelas yang dipilih tidak ditemukan", 404);
        }
      }

      if (data.isDefault) {
        await tx.certificateTemplate.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }

      const updated = await tx.certificateTemplate.update({
        where: { id },
        data: {
          name: data.name,
          bgImagePath: background.path,
          bgWidth: background.width,
          bgHeight: background.height,
          layoutConfig: layoutConfig as unknown as Prisma.InputJsonValue,
          isDefault: data.isDefault,
        },
        select: { id: true, name: true },
      });

      if (courseId) {
        const course = await tx.course.findUnique({
          where: { id: courseId },
          select: { title: true, code: true },
        });
        await tx.course.update({
          where: { id: courseId },
          data: {
            certificateTemplateId: updated.id,
            certPrefix,
            hasCertificateTemplate: true,
          },
        });
        await createAuditLog(
          {
            actorId: admin.id,
            action: "Menerapkan template sertifikat ke kelas",
            target: course?.title ?? courseId,
            detail: `Kelas ${course?.code ?? courseId} memakai template "${updated.name}" dengan awalan ${certPrefix}`,
          },
          tx,
        );
      }

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Memperbarui template sertifikat",
          target: updated.name,
          detail: `Template sertifikat ${background.width} × ${background.height} px diperbarui`,
        },
        tx,
      );

      let oldBackgroundToDelete: string | null = null;
      if (existing.bgImagePath !== background.path) {
        const otherReferences = await tx.certificateTemplate.count({
          where: { bgImagePath: existing.bgImagePath, id: { not: id } },
        });
        if (otherReferences === 0) {
          oldBackgroundToDelete = existing.bgImagePath;
        }
      }

      return { updated, oldBackgroundToDelete };
    });

    if (
      result.oldBackgroundToDelete &&
      result.oldBackgroundToDelete.startsWith("templates/")
    ) {
      await cleanupStorageFiles([result.oldBackgroundToDelete]);
    }

    return NextResponse.json({
      message: `Template "${result.updated.name}" berhasil diperbarui.`,
      id: result.updated.id,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal memperbarui template sertifikat.");
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const template = await tx.certificateTemplate.findUnique({
        where: { id },
        include: {
          courses: {
            select: { id: true },
          },
        },
      });
      if (!template) {
        throw new AdminActionError("Template sertifikat tidak ditemukan", 404);
      }

      const linkedCourseIds = template.courses.map((course) => course.id);
      if (linkedCourseIds.length > 0) {
        const usedByCertificates = await tx.certificate.count({
          where: {
            courseId: { in: linkedCourseIds },
          },
        });
        if (usedByCertificates > 0) {
          throw new AdminActionError(
            "Template tidak dapat dihapus karena masih dipakai oleh sertifikat yang sudah terbit.",
            409,
          );
        }
        await tx.course.updateMany({
          where: { id: { in: linkedCourseIds } },
          data: {
            certificateTemplateId: null,
            hasCertificateTemplate: false,
          },
        });
      }

      await tx.certificateTemplate.delete({ where: { id } });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menghapus template sertifikat",
          target: template.name,
          detail: `Template sertifikat "${template.name}" dihapus`,
        },
        tx,
      );

      const otherReferences = await tx.certificateTemplate.count({
        where: { bgImagePath: template.bgImagePath },
      });
      return {
        name: template.name,
        bgImagePath:
          otherReferences === 0 ? template.bgImagePath : null,
      };
    });

    if (result.bgImagePath?.startsWith("templates/")) {
      await cleanupStorageFiles([result.bgImagePath]);
    }

    return NextResponse.json({
      message: `Template "${result.name}" berhasil dihapus.`,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menghapus template sertifikat.");
  }
}
