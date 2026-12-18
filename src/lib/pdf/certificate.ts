import { renderCertificatePdfBuffer } from "@/lib/pdf/render-certificate-pdf";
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
