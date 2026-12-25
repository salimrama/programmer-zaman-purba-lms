import { renderCertificatePdfBuffer } from "@/lib/pdf/render-certificate-pdf";
import {
  renderCertificatePngBuffer,
  type CertificateImageTemplateInput,
} from "@/lib/pdf/render-certificate-image";
import { writeStorageFile } from "@/lib/storage";
import { formatDateId } from "@/lib/utils";

export interface GenerateCertificatePdfInput {
  studentName: string;
  courseTitle: string;
  certificateCode: string;
  issuedAt: Date;
}

export interface CertificateTemplateSnapshot {
  id: string;
  name: string;
  bgImagePath: string;
  bgWidth: number;
  bgHeight: number;
  layoutConfig: unknown;
}

export interface CertificateMetadataSnapshot {
  studentName: string;
  courseTitle: string;
  certificateCode: string;
  issuedAt: string;
}

export interface CertificateArchiveEntry {
  archivedAt: string;
  reason: "regenerate";
  metadata: CertificateMetadataSnapshot;
  templateSnapshot: CertificateTemplateSnapshot | null;
  certificateTemplateId: string | null;
  previousPdfPath: string;
  previousImagePath: string | null;
  previousMimeType: string | null;
  previousIssuedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function buildCertificateTemplateSnapshot(template: {
  id: string;
  name: string;
  bgImagePath: string;
  bgWidth: number;
  bgHeight: number;
  layoutConfig: unknown;
}): CertificateTemplateSnapshot {
  return {
    id: template.id,
    name: template.name,
    bgImagePath: template.bgImagePath,
    bgWidth: template.bgWidth,
    bgHeight: template.bgHeight,
    layoutConfig: template.layoutConfig,
  };
}

export function parseCertificateTemplateSnapshot(
  value: unknown,
): CertificateTemplateSnapshot | null {
  if (!isRecord(value)) {
    return null;
  }
  if (
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.bgImagePath !== "string" ||
    typeof value.bgWidth !== "number" ||
    typeof value.bgHeight !== "number"
  ) {
    return null;
  }
  return {
    id: value.id,
    name: value.name,
    bgImagePath: value.bgImagePath,
    bgWidth: value.bgWidth,
    bgHeight: value.bgHeight,
    layoutConfig: value.layoutConfig ?? null,
  };
}

export function buildCertificateMetadataSnapshot(input: {
  studentName: string;
  courseTitle: string;
  certificateCode: string;
  issuedAt: Date | string;
}): CertificateMetadataSnapshot {
  return {
    studentName: input.studentName.trim(),
    courseTitle: input.courseTitle.trim(),
    certificateCode: input.certificateCode.trim(),
    issuedAt:
      typeof input.issuedAt === "string"
        ? input.issuedAt
        : input.issuedAt.toISOString(),
  };
}

export function resolveCertificateMetadataSnapshot(
  value: unknown,
  fallback: CertificateMetadataSnapshot,
): CertificateMetadataSnapshot {
  const record = isRecord(value) ? value : {};
  const pick = (
    key: keyof CertificateMetadataSnapshot,
  ): string => {
    const candidate = record[key];
    return typeof candidate === "string" && candidate.trim()
      ? candidate
      : fallback[key];
  };
  return {
    studentName: pick("studentName"),
    courseTitle: pick("courseTitle"),
    certificateCode: pick("certificateCode"),
    issuedAt: pick("issuedAt"),
  };
}

export function readCertificateArchiveHistory(value: unknown): unknown[] {
  return Array.isArray(value) ? [...value] : [];
}

function extractCertificatePathVersion(path: string | null | undefined) {
  if (!path) {
    return 0;
  }
  const match = /-v(\d+)\.[A-Za-z0-9]+$/.exec(path);
  if (!match) {
    return 0;
  }
  const version = Number(match[1]);
  return Number.isInteger(version) && version > 0 ? version : 0;
}

export function resolveNextCertificateVersion(input: {
  currentPdfPath: string;
  currentImagePath: string | null;
  archiveHistory: readonly unknown[];
}) {
  let maxVersion = Math.max(
    1,
    extractCertificatePathVersion(input.currentPdfPath),
    extractCertificatePathVersion(input.currentImagePath),
  );
  for (const entry of input.archiveHistory) {
    if (!isRecord(entry)) {
      continue;
    }
    const previousPaths = [
      entry.previousPdfPath,
      entry.previousImagePath,
      entry.pdfPath,
      entry.imagePath,
    ];
    for (const previousPath of previousPaths) {
      if (typeof previousPath !== "string") {
        continue;
      }
      maxVersion = Math.max(
        maxVersion,
        extractCertificatePathVersion(previousPath),
      );
    }
  }
  return Math.max(2, maxVersion + 1);
}

export async function generateCertificatePdf(
  input: GenerateCertificatePdfInput,
): Promise<Buffer> {
  const pdfBytes = await renderCertificatePdfBuffer({
    studentName: input.studentName,
    courseName: input.courseTitle,
    issueDate: formatDateId(input.issuedAt),
    certificateCode: input.certificateCode,
  });

  if (
    pdfBytes.length < 5 ||
    pdfBytes.subarray(0, 5).toString("ascii") !== "%PDF-"
  ) {
    throw new Error("Berkas PDF sertifikat yang dihasilkan tidak valid");
  }

  return pdfBytes;
}

function buildCertificateStoragePath(certificateCode: string) {
  const safeCode =
    certificateCode
      .trim()
      .replace(/[^A-Za-z0-9._-]/g, "-")
      .replace(/^-+|-+$/g, "") || "sertifikat";
  return `certificates/${safeCode}.pdf`;
}

export async function saveCertificatePdf(input: GenerateCertificatePdfInput) {
  const bytes = await generateCertificatePdf(input);
  const pdfPath = buildCertificateStoragePath(input.certificateCode);
  await writeStorageFile(pdfPath, bytes);
  return {
    pdfPath,
    pdfBytes: bytes,
  };
}

export interface GenerateCertificateImageInput
  extends GenerateCertificatePdfInput {
  template?: CertificateImageTemplateInput | null;
  version?: number;
}

export function buildCertificateImageStoragePath(
  certificateCode: string,
  version?: number,
) {
  const safeCode =
    certificateCode
      .trim()
      .replace(/[^A-Za-z0-9._-]/g, "-")
      .replace(/^-+|-+$/g, "") || "sertifikat";
  if (typeof version === "number" && Number.isInteger(version) && version >= 2) {
    return `certificates/${safeCode}-v${version}.png`;
  }
  return `certificates/${safeCode}.png`;
}

export async function saveCertificateImagePng(
  input: GenerateCertificateImageInput,
) {
  const rendered = await renderCertificatePngBuffer({
    data: {
      studentName: input.studentName,
      courseName: input.courseTitle,
      issueDate: formatDateId(input.issuedAt),
      certificateCode: input.certificateCode,
    },
    template: input.template,
  });
  const imagePath = buildCertificateImageStoragePath(
    input.certificateCode,
    input.version,
  );
  await writeStorageFile(imagePath, rendered.pngBytes);
  return {
    imagePath,
    pdfPath: imagePath,
    mimeType: rendered.mimeType,
    width: rendered.width,
    height: rendered.height,
    pngBytes: rendered.pngBytes,
    usedCustomTemplate: rendered.usedCustomTemplate,
  };
}
