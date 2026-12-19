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
}

export function buildCertificateImageStoragePath(certificateCode: string) {
  const safeCode =
    certificateCode
      .trim()
      .replace(/[^A-Za-z0-9._-]/g, "-")
      .replace(/^-+|-+$/g, "") || "sertifikat";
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
  const imagePath = buildCertificateImageStoragePath(input.certificateCode);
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
