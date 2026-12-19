import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { verifyTemplateBackground } from "@/app/admin/_lib/certificate-template";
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

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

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

    const template = await prisma.$transaction(async (tx) => {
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
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }

      const created = await tx.certificateTemplate.create({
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
            certificateTemplateId: created.id,
            certPrefix,
            hasCertificateTemplate: true,
          },
        });
        await createAuditLog(
          {
            actorId: admin.id,
            action: "Menerapkan template sertifikat ke kelas",
            target: course?.title ?? courseId,
            detail: `Kelas ${course?.code ?? courseId} memakai template "${created.name}" dengan awalan ${certPrefix}`,
          },
          tx,
        );
      }

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah template sertifikat",
          target: created.name,
          detail: `Template sertifikat ${background.width} × ${background.height} px dibuat`,
        },
        tx,
      );

      return created;
    });

    return NextResponse.json({
      message: `Template "${template.name}" berhasil disimpan.`,
      id: template.id,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menyimpan template sertifikat.");
  }
}
