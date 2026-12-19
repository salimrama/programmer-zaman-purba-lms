import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { cleanupStorageFiles } from "@/app/admin/_lib/material-service";
import { certificateRegenerateSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { saveCertificateImagePng } from "@/lib/pdf/certificate";

export const maxDuration = 300;

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, certificateRegenerateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const { certificateId, all } = parsed.data;

  try {
    const certificates = await prisma.certificate.findMany({
      where: all ? undefined : { id: certificateId },
      orderBy: { issuedAt: "asc" },
      select: {
        id: true,
        certificateCode: true,
        pdfPath: true,
        imagePath: true,
        issuedAt: true,
        user: { select: { name: true } },
        course: {
          select: {
            title: true,
            certificateTemplate: {
              select: {
                bgImagePath: true,
                bgWidth: true,
                bgHeight: true,
                layoutConfig: true,
              },
            },
          },
        },
      },
    });

    if (certificates.length === 0) {
      throw new AdminActionError("Sertifikat tidak ditemukan", 404);
    }

    const oldFilesToDelete: string[] = [];
    const failedCodes: string[] = [];
    let regenerated = 0;

    for (const certificate of certificates) {
      try {
        const saved = await saveCertificateImagePng({
          studentName: certificate.user.name,
          courseTitle: certificate.course.title,
          certificateCode: certificate.certificateCode,
          issuedAt: certificate.issuedAt,
          template: certificate.course.certificateTemplate ?? null,
        });

        await prisma.certificate.update({
          where: { id: certificate.id },
          data: {
            pdfPath: saved.pdfPath,
            imagePath: saved.imagePath,
            mimeType: saved.mimeType,
          },
        });

        const previousPaths = [certificate.pdfPath, certificate.imagePath]
          .filter((path): path is string => Boolean(path))
          .filter((path) => path !== saved.imagePath && path.startsWith("certificates/"));
        oldFilesToDelete.push(...previousPaths);
        regenerated += 1;
      } catch (error) {
        console.error(
          `Gagal meregenerasi sertifikat ${certificate.certificateCode}:`,
          error,
        );
        failedCodes.push(certificate.certificateCode);
      }
    }

    await createAuditLog({
      actorId: admin.id,
      action: "Regenerasi sertifikat",
      target:
        all
          ? `${certificates.length} sertifikat`
          : certificates[0]?.certificateCode ?? certificateId ?? "-",
      detail: all
        ? `Regenerasi massal selesai: ${regenerated} berhasil, ${failedCodes.length} gagal${failedCodes.length > 0 ? ` (${failedCodes.join(", ")})` : ""}`
        : `Sertifikat ${certificates[0]?.certificateCode ?? ""} diregenerasi menjadi PNG`,
    });

    await cleanupStorageFiles(oldFilesToDelete);

    if (regenerated === 0) {
      throw new AdminActionError(
        "Semua proses regenerasi sertifikat gagal. Periksa konfigurasi server.",
        500,
      );
    }

    return NextResponse.json({
      message:
        failedCodes.length > 0
          ? `${regenerated} sertifikat berhasil diregenerasi, ${failedCodes.length} gagal.`
          : all
            ? `${regenerated} sertifikat berhasil diregenerasi menjadi PNG.`
            : "Sertifikat berhasil diregenerasi menjadi PNG.",
      regenerated,
      failedCodes,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal meregenerasi sertifikat.");
  }
}
