import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { parseCertCoordConfig } from "@/app/admin/_lib/format";
import { certificateConfigSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";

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

  const parsed = await parseJsonBody(request, certificateConfigSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const config = parsed.data;

  function cleanField(field: {
    x: number;
    y: number;
    size: number;
    bgWidth?: number | null;
    bgHeight?: number | null;
  }) {
    const result: { x: number; y: number; size: number; bgWidth?: number; bgHeight?: number } =
      { x: field.x, y: field.y, size: field.size };
    if (field.bgWidth !== undefined && field.bgWidth !== null && field.bgWidth > 0) {
      result.bgWidth = field.bgWidth;
    }
    if (field.bgHeight !== undefined && field.bgHeight !== null && field.bgHeight > 0) {
      result.bgHeight = field.bgHeight;
    }
    return result;
  }

  try {
    await prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({
        where: { id },
        select: {
          id: true,
          title: true,
          code: true,
          certCoordConfig: true,
        },
      });
      if (!course) {
        throw new AdminActionError("Kelas tidak ditemukan", 404);
      }

      const existingConfig = parseCertCoordConfig(course.certCoordConfig);
      const savedConfig = {
        name: config.name ? cleanField(config.name) : existingConfig.name,
        course: config.course ? cleanField(config.course) : existingConfig.course,
        date: config.date ? cleanField(config.date) : existingConfig.date,
        code: config.code ? cleanField(config.code) : existingConfig.code,
      };

      await tx.course.update({
        where: { id },
        data: {
          certPrefix: config.certPrefix,
          certCoordConfig: savedConfig as unknown as Prisma.InputJsonValue,
          hasCertificateTemplate: true,
        },
      });

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Mengatur sertifikat kelas",
          target: course.title,
          detail: `Template sertifikat kelas ${course.code} disimpan dengan awalan ${config.certPrefix}`,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: `Sertifikat kelas berhasil disimpan. Status Terbit sekarang dapat dipilih.`,
    });
  } catch (error) {
    return actionErrorResponse(
      error,
      "Gagal menyimpan pengaturan sertifikat.",
    );
  }
}
