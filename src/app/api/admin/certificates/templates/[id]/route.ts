import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { saveCertificateTemplateWithAssignments } from "@/app/admin/_lib/certificate-template-assignment";
import { verifyTemplateBackground } from "@/app/admin/_lib/certificate-template";
import { cleanupStorageFiles } from "@/app/admin/_lib/material-service";
import { certificateTemplateSchema } from "@/app/admin/_lib/validation";
import {
  evaluateCertificateTemplateDeletion,
  parseCertificateLayoutConfig,
} from "@/lib/certificate-template";
import { requireSameOrigin } from "@/lib/security/http";
import { prisma } from "@/lib/db";

const TEMPLATE_DELETE_TX_OPTIONS = {
  timeout: 20_000,
  maxWait: 5_000,
} as const;

async function handleUpdate(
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
    const template = await saveCertificateTemplateWithAssignments({
      adminId: admin.id,
      templateId: id,
      background,
      layoutConfig,
      data: {
        name: data.name,
        isDefault: data.isDefault,
        courseIds: data.courseIds,
        certPrefix: data.certPrefix,
      },
    });

    return NextResponse.json({
      message: `Template "${template.name}" berhasil diperbarui.`,
      id: template.id,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal memperbarui template sertifikat.");
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleUpdate(request, context);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return handleUpdate(request, context);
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
    const result = await prisma.$transaction(
      async (tx) => {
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

        const initialLinkedIds = template.courses
          .map((course) => course.id)
          .sort();
        if (initialLinkedIds.length > 0) {
          await tx.$queryRaw`
            SELECT id FROM "course"
            WHERE id IN (${Prisma.join(initialLinkedIds)})
            ORDER BY id
            FOR UPDATE
          `;
        }

        const linkedCourses =
          initialLinkedIds.length > 0
            ? await tx.course.findMany({
                where: { id: { in: initialLinkedIds } },
                select: {
                  id: true,
                  code: true,
                  title: true,
                  status: true,
                  certificateTemplateId: true,
                },
              })
            : [];
        const currentlyLinkedCourses = linkedCourses.filter(
          (course) => course.certificateTemplateId === id,
        );
        const linkedCourseIds = currentlyLinkedCourses.map(
          (course) => course.id,
        );
        const usedByCertificates =
          linkedCourseIds.length > 0
            ? await tx.certificate.count({
                where: {
                  courseId: { in: linkedCourseIds },
                },
              })
            : 0;
        const deletion = evaluateCertificateTemplateDeletion({
          templateName: template.name,
          linkedCourses: currentlyLinkedCourses,
          certificateCount: usedByCertificates,
        });
        if (!deletion.ok) {
          throw new AdminActionError(deletion.message, deletion.status);
        }

        const auditEntries: Prisma.AuditLogCreateManyInput[] = [];

        if (linkedCourseIds.length > 0) {
          await tx.course.updateMany({
            where: { id: { in: linkedCourseIds } },
            data: {
              certificateTemplateId: null,
              hasCertificateTemplate: false,
            },
          });
          for (const course of deletion.draftCourses) {
            auditEntries.push({
              actorId: admin.id,
              action: "Melepas template sertifikat dari kelas",
              target: course.title,
              detail: `Kelas ${course.title} (${course.code}) dilepas dari template "${template.name}" karena template dihapus`,
            });
          }
        }

        await tx.certificateTemplate.delete({ where: { id } });
        auditEntries.push({
          actorId: admin.id,
          action: "Menghapus template sertifikat",
          target: template.name,
          detail: `Template sertifikat "${template.name}" dihapus${
            deletion.draftCourses.length > 0
              ? ` dan kelas Draft berikut dilepas: ${deletion.draftCourses
                  .map((course) => `${course.title} (${course.code})`)
                  .join(", ")}`
              : ""
          }`,
        });
        await tx.auditLog.createMany({ data: auditEntries });

        const otherReferences = await tx.certificateTemplate.count({
          where: { bgImagePath: template.bgImagePath },
        });
        return {
          name: template.name,
          bgImagePath:
            otherReferences === 0 ? template.bgImagePath : null,
        };
      },
      TEMPLATE_DELETE_TX_OPTIONS,
    );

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
