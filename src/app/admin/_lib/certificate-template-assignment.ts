import { Prisma } from "@/generated/prisma/client";
import { AdminActionError } from "@/app/admin/_lib/api";
import { cleanupStorageFiles } from "@/app/admin/_lib/material-service";
import {
  evaluateCertificateTemplateAssignmentPlan,
  type CertificateLayoutConfig,
  type CertificateTemplateAssignmentCourse,
} from "@/lib/certificate-template";
import { prisma } from "@/lib/db";
import type { VerifiedTemplateBackground } from "./certificate-template";

const CERT_PREFIX_PATTERN = /^[A-Za-z0-9-]+$/;

const TEMPLATE_TX_OPTIONS = {
  timeout: 20_000,
  maxWait: 5_000,
} as const;

export function normalizeCertPrefix(rawValue: string) {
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

export interface SaveCertificateTemplateInput {
  adminId: string;
  templateId: string | null;
  background: VerifiedTemplateBackground;
  layoutConfig: CertificateLayoutConfig;
  data: {
    name: string;
    isDefault: boolean;
    courseIds: string[];
    certPrefix: string;
  };
}

const COURSE_SELECT = {
  id: true,
  code: true,
  title: true,
  status: true,
  certificateTemplateId: true,
  certPrefix: true,
  certificateTemplate: {
    select: {
      id: true,
      name: true,
    },
  },
} satisfies Prisma.CourseSelect;

export async function saveCertificateTemplateWithAssignments(
  input: SaveCertificateTemplateInput,
) {
  const desiredCourseIds = Array.from(
    new Set(
      input.data.courseIds.map((id) => id.trim()).filter(Boolean),
    ),
  );
  const rawCertPrefix = input.data.certPrefix.trim();
  if (rawCertPrefix && desiredCourseIds.length !== 1) {
    throw new AdminActionError(
      "Awalan kode sertifikat hanya dapat diubah saat tepat satu kelas dipilih",
      400,
    );
  }

  const result = await prisma.$transaction(
    async (tx) => {
      const existing = input.templateId
        ? await tx.certificateTemplate.findUnique({
            where: { id: input.templateId },
            select: {
              id: true,
              name: true,
              bgImagePath: true,
            },
          })
        : null;

      if (input.templateId && !existing) {
        throw new AdminActionError("Template sertifikat tidak ditemukan", 404);
      }

      const linkedCourseIds = existing
        ? (
            await tx.course.findMany({
              where: { certificateTemplateId: existing.id },
              select: { id: true },
            })
          ).map((course) => course.id)
        : [];

      const idsToLock = Array.from(
        new Set([...desiredCourseIds, ...linkedCourseIds]),
      ).sort();
      if (idsToLock.length > 0) {
        await tx.$queryRaw`
          SELECT id FROM "course"
          WHERE id IN (${Prisma.join(idsToLock)})
          ORDER BY id
          FOR UPDATE
        `;
      }

      const lockedCourses: CertificateTemplateAssignmentCourse[] =
        idsToLock.length > 0
          ? await tx.course.findMany({
              where: { id: { in: idsToLock } },
              select: COURSE_SELECT,
            })
          : [];

      const plan = evaluateCertificateTemplateAssignmentPlan({
        templateId: existing?.id ?? null,
        existingTemplateName: existing?.name ?? null,
        nextTemplateName: input.data.name,
        desiredCourseIds,
        courses: lockedCourses,
      });
      if (!plan.ok) {
        throw new AdminActionError(plan.message, plan.status);
      }
      const changes = plan.changes;
      const normalizedCertPrefix = rawCertPrefix
        ? normalizeCertPrefix(rawCertPrefix)
        : "";

      if (input.data.isDefault) {
        await tx.certificateTemplate.updateMany({
          where: {
            isDefault: true,
            ...(existing ? { id: { not: existing.id } } : {}),
          },
          data: { isDefault: false },
        });
      }

      const template = existing
        ? await tx.certificateTemplate.update({
            where: { id: existing.id },
            data: {
              name: input.data.name,
              bgImagePath: input.background.path,
              bgWidth: input.background.width,
              bgHeight: input.background.height,
              layoutConfig:
                input.layoutConfig as unknown as Prisma.InputJsonValue,
              isDefault: input.data.isDefault,
            },
            select: { id: true, name: true },
          })
        : await tx.certificateTemplate.create({
            data: {
              name: input.data.name,
              bgImagePath: input.background.path,
              bgWidth: input.background.width,
              bgHeight: input.background.height,
              layoutConfig:
                input.layoutConfig as unknown as Prisma.InputJsonValue,
              isDefault: input.data.isDefault,
            },
            select: { id: true, name: true },
          });

      const singleSelectedCourse =
        desiredCourseIds.length === 1
          ? lockedCourses.find((course) => course.id === desiredCourseIds[0])
          : undefined;
      const removeChanges = changes.filter(
        (change) => change.kind === "remove",
      );
      const assignChanges = changes.filter(
        (change) => change.kind !== "remove",
      );
      const prefixChange = normalizedCertPrefix
        ? assignChanges.find(
            (change) => change.course.id === singleSelectedCourse?.id,
          )
        : undefined;

      if (removeChanges.length > 0) {
        await tx.course.updateMany({
          where: {
            id: { in: removeChanges.map((change) => change.course.id) },
          },
          data: {
            certificateTemplateId: null,
            hasCertificateTemplate: false,
          },
        });
      }

      const bulkAssignIds = assignChanges
        .filter((change) => change.course.id !== prefixChange?.course.id)
        .map((change) => change.course.id);
      if (bulkAssignIds.length > 0) {
        await tx.course.updateMany({
          where: { id: { in: bulkAssignIds } },
          data: {
            certificateTemplateId: template.id,
            hasCertificateTemplate: true,
          },
        });
      }

      let certPrefixApplied = false;
      if (prefixChange && singleSelectedCourse) {
        await tx.course.update({
          where: { id: singleSelectedCourse.id },
          data: {
            certificateTemplateId: template.id,
            hasCertificateTemplate: true,
            certPrefix: normalizedCertPrefix,
          },
        });
        certPrefixApplied = true;
      }

      const auditEntries: Prisma.AuditLogCreateManyInput[] = [];

      for (const change of changes) {
        if (change.kind === "remove") {
          auditEntries.push({
            actorId: input.adminId,
            action: "Melepas template sertifikat dari kelas",
            target: change.course.title,
            detail: `Kelas ${change.course.title} (${change.course.code}) dilepas dari template "${change.sourceTemplateName}"`,
          });
          continue;
        }

        const applyPrefix =
          Boolean(normalizedCertPrefix) &&
          singleSelectedCourse?.id === change.course.id;
        if (change.kind === "move") {
          auditEntries.push({
            actorId: input.adminId,
            action: "Memindahkan template sertifikat kelas",
            target: change.course.title,
            detail: `Kelas ${change.course.title} (${change.course.code}) dipindahkan dari "${change.sourceTemplateName}" ke "${change.destinationTemplateName}"${
              applyPrefix ? ` dengan awalan ${normalizedCertPrefix}` : ""
            }`,
          });
        } else {
          auditEntries.push({
            actorId: input.adminId,
            action: "Menambahkan kelas ke template sertifikat",
            target: change.course.title,
            detail: `Kelas ${change.course.title} (${change.course.code}) ditambahkan ke template "${change.destinationTemplateName}"${
              applyPrefix ? ` dengan awalan ${normalizedCertPrefix}` : ""
            }`,
          });
        }
      }

      if (
        normalizedCertPrefix &&
        singleSelectedCourse &&
        !certPrefixApplied &&
        singleSelectedCourse.certificateTemplateId === template.id &&
        singleSelectedCourse.certPrefix !== normalizedCertPrefix
      ) {
        await tx.course.update({
          where: { id: singleSelectedCourse.id },
          data: { certPrefix: normalizedCertPrefix },
        });
        auditEntries.push({
          actorId: input.adminId,
          action: "Memperbarui awalan kode sertifikat kelas",
          target: singleSelectedCourse.title,
          detail: `Awalan kode sertifikat kelas ${singleSelectedCourse.title} (${singleSelectedCourse.code}) diubah menjadi ${normalizedCertPrefix}`,
        });
      }

      auditEntries.push({
        actorId: input.adminId,
        action: existing
          ? "Memperbarui template sertifikat"
          : "Menambah template sertifikat",
        target: template.name,
        detail: existing
          ? `Template sertifikat ${input.background.width} × ${input.background.height} px diperbarui`
          : `Template sertifikat ${input.background.width} × ${input.background.height} px dibuat`,
      });

      await tx.auditLog.createMany({ data: auditEntries });

      let oldBackgroundToDelete: string | null = null;
      if (existing && existing.bgImagePath !== input.background.path) {
        const otherReferences = await tx.certificateTemplate.count({
          where: {
            bgImagePath: existing.bgImagePath,
            id: { not: existing.id },
          },
        });
        if (otherReferences === 0) {
          oldBackgroundToDelete = existing.bgImagePath;
        }
      }

      return { template, oldBackgroundToDelete };
    },
    TEMPLATE_TX_OPTIONS,
  );

  if (
    result.oldBackgroundToDelete &&
    result.oldBackgroundToDelete.startsWith("templates/")
  ) {
    await cleanupStorageFiles([result.oldBackgroundToDelete]);
  }

  return result.template;
}
