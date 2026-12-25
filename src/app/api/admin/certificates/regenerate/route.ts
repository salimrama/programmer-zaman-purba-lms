import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { certificateRegenerateSchema } from "@/app/admin/_lib/validation";
import {
  CertificateRenderQueueError,
  withCertificateRenderSlot,
} from "@/app/api/learning/_lib/certificate-render-queue";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  buildCertificateImageStoragePath,
  buildCertificateMetadataSnapshot,
  buildCertificateTemplateSnapshot,
  parseCertificateTemplateSnapshot,
  readCertificateArchiveHistory,
  resolveCertificateMetadataSnapshot,
  resolveNextCertificateVersion,
  saveCertificateImagePng,
  type CertificateArchiveEntry,
} from "@/lib/pdf/certificate";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import { deleteStorageFile, statStorageFile } from "@/lib/storage";

export const maxDuration = 300;

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const rate = checkRateLimit({
    key: `admin-certificate-regenerate:${admin.id}:${getClientIp(request)}`,
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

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
        mimeType: true,
        issuedAt: true,
        certificateTemplateId: true,
        templateSnapshot: true,
        metadataSnapshot: true,
        archiveHistory: true,
        user: { select: { name: true } },
        course: {
          select: {
            title: true,
            certificateTemplate: {
              select: {
                id: true,
                name: true,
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

    const failedCodes: string[] = [];
    const regeneratedVersionDetails: string[] = [];
    const regeneratedVersions: number[] = [];
    let regenerated = 0;
    let queueFailureCount = 0;
    let lastQueueError: CertificateRenderQueueError | null = null;

    for (const certificate of certificates) {
      let newFilePath: string | null = null;
      try {
        const currentTemplate = certificate.course.certificateTemplate;
        const currentTemplateSnapshot = currentTemplate
          ? buildCertificateTemplateSnapshot(currentTemplate)
          : null;
        const currentMetadata = buildCertificateMetadataSnapshot({
          studentName: certificate.user.name,
          courseTitle: certificate.course.title,
          certificateCode: certificate.certificateCode,
          issuedAt: certificate.issuedAt,
        });
        const previousMetadata = resolveCertificateMetadataSnapshot(
          certificate.metadataSnapshot,
          currentMetadata,
        );
        const previousTemplateSnapshot = parseCertificateTemplateSnapshot(
          certificate.templateSnapshot,
        );
        const archiveHistory = readCertificateArchiveHistory(
          certificate.archiveHistory,
        );
        let nextVersion = resolveNextCertificateVersion({
          currentPdfPath: certificate.pdfPath,
          currentImagePath: certificate.imagePath,
          archiveHistory,
        });
        while (
          await statStorageFile(
            buildCertificateImageStoragePath(
              certificate.certificateCode,
              nextVersion,
            ),
          )
        ) {
          nextVersion += 1;
        }
        const archiveEntry: CertificateArchiveEntry = {
          archivedAt: new Date().toISOString(),
          reason: "regenerate",
          metadata: previousMetadata,
          templateSnapshot: previousTemplateSnapshot,
          certificateTemplateId: certificate.certificateTemplateId,
          previousPdfPath: certificate.pdfPath,
          previousImagePath: certificate.imagePath,
          previousMimeType: certificate.mimeType,
          previousIssuedAt: certificate.issuedAt.toISOString(),
        };

        const saved = await withCertificateRenderSlot(() =>
          saveCertificateImagePng({
            studentName: certificate.user.name,
            courseTitle: certificate.course.title,
            certificateCode: certificate.certificateCode,
            issuedAt: certificate.issuedAt,
            template: currentTemplate ?? null,
            version: nextVersion,
          }),
        );
        newFilePath = saved.imagePath;

        await prisma.certificate.update({
          where: { id: certificate.id },
          data: {
            pdfPath: saved.pdfPath,
            imagePath: saved.imagePath,
            mimeType: saved.mimeType,
            certificateTemplateId: currentTemplate?.id ?? null,
            templateSnapshot: currentTemplateSnapshot
              ? (currentTemplateSnapshot as unknown as Prisma.InputJsonValue)
              : Prisma.DbNull,
            metadataSnapshot:
              currentMetadata as unknown as Prisma.InputJsonValue,
            archiveHistory: [
              ...archiveHistory,
              archiveEntry,
            ] as unknown as Prisma.InputJsonValue,
          },
        });

        newFilePath = null;
        regenerated += 1;
        regeneratedVersions.push(nextVersion);
        regeneratedVersionDetails.push(
          `${certificate.certificateCode} (versi ${nextVersion})`,
        );
      } catch (error) {
        if (error instanceof CertificateRenderQueueError) {
          queueFailureCount += 1;
          lastQueueError = error;
        }
        console.error(
          `Gagal meregenerasi sertifikat ${certificate.certificateCode}:`,
          error,
        );
        if (newFilePath) {
          await deleteStorageFile(newFilePath).catch((cleanupError) => {
            console.error(
              "Gagal membersihkan berkas sertifikat yatim:",
              cleanupError,
            );
          });
        }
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
        ? `Regenerasi massal selesai: ${regenerated} berhasil${regeneratedVersionDetails.length > 0 ? ` (${regeneratedVersionDetails.join(", ")})` : ""}, ${failedCodes.length} gagal${failedCodes.length > 0 ? ` (${failedCodes.join(", ")})` : ""}. Arsip lama tetap disimpan.`
        : `Sertifikat ${certificates[0]?.certificateCode ?? ""} diregenerasi menjadi PNG${regeneratedVersions[0] ? ` versi ${regeneratedVersions[0]}` : ""}; arsip lama tetap disimpan`,
    });

    if (regenerated === 0) {
      if (
        lastQueueError &&
        queueFailureCount === certificates.length
      ) {
        const response = NextResponse.json(
          { error: lastQueueError.message, failedCodes },
          { status: lastQueueError.status },
        );
        response.headers.set(
          "Retry-After",
          String(lastQueueError.retryAfterSeconds),
        );
        return response;
      }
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
    if (error instanceof CertificateRenderQueueError) {
      const response = NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
      response.headers.set("Retry-After", String(error.retryAfterSeconds));
      return response;
    }
    return actionErrorResponse(error, "Gagal meregenerasi sertifikat.");
  }
}
