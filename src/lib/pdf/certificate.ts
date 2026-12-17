import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { readStorageFile, writeStorageFile } from "@/lib/storage";
import { formatDateId } from "@/lib/utils";

export const CERTIFICATE_TEMPLATE_PATH = "templates/certificate-base.pdf";

const ACRO_FIELD_NAMES = {
  name: "Nama_Siswa",
  course: "Nama_Kelas",
  date: "Tanggal",
  code: "Kode_Sertifikat",
} as const;

const PLACEHOLDER_TEXT = {
  name: "Nama_Siswa",
  course: "Nama_Kelas",
  date: "Tanggal",
  code: "Kode_Sertifikat",
} as const;

const BACKGROUND_COLOR = rgb(250 / 255, 249 / 255, 245 / 255);
const TEXT_COLOR = rgb(24 / 255, 34 / 255, 24 / 255);

type CertificateFieldKey = keyof typeof ACRO_FIELD_NAMES;

interface CertificateFieldConfig {
  x: number;
  y: number;
  size: number;
  bgWidth?: number;
  bgHeight?: number;
}

type ParsedCoordConfig = Record<CertificateFieldKey, CertificateFieldConfig>;

export interface GenerateCertificatePdfInput {
  studentName: string;
  courseTitle: string;
  certificateCode: string;
  issuedAt: Date;
  coordConfig: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function parseCoordConfig(value: unknown): ParsedCoordConfig {
  if (!isRecord(value)) {
    throw new Error(
      "Konfigurasi koordinat sertifikat kelas belum diatur atau tidak valid",
    );
  }

  const keys: CertificateFieldKey[] = ["name", "course", "date", "code"];
  const parsed = {} as ParsedCoordConfig;

  for (const key of keys) {
    const field = value[key];
    if (!isRecord(field)) {
      throw new Error(
        `Koordinat sertifikat untuk kolom ${key} belum lengkap pada konfigurasi kelas`,
      );
    }

    const x = toFiniteNumber(field.x);
    const y = toFiniteNumber(field.y);
    const size = toFiniteNumber(field.size);
    if (x === null || y === null || size === null || size <= 0) {
      throw new Error(
        `Koordinat sertifikat untuk kolom ${key} harus memiliki x, y, dan size yang valid`,
      );
    }

    const bgWidth = toFiniteNumber(field.bgWidth);
    const bgHeight = toFiniteNumber(field.bgHeight);

    parsed[key] = {
      x,
      y,
      size,
      bgWidth: bgWidth && bgWidth > 0 ? bgWidth : undefined,
      bgHeight: bgHeight && bgHeight > 0 ? bgHeight : undefined,
    };
  }

  return parsed;
}

function normalizeFieldName(name: string) {
  return name.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function resolveFieldName(
  availableNames: string[],
  targetName: string,
): string | null {
  if (availableNames.includes(targetName)) {
    return targetName;
  }
  const normalizedTarget = normalizeFieldName(targetName);
  return (
    availableNames.find(
      (candidate) => normalizeFieldName(candidate) === normalizedTarget,
    ) ?? null
  );
}

function toWinAnsiText(input: string) {
  const normalized = input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00a0/g, " ");

  return Array.from(normalized)
    .filter((character) => character.charCodeAt(0) <= 255)
    .join("")
    .trim();
}

async function loadTemplateDocument() {
  let templateBytes: Buffer;
  try {
    templateBytes = await readStorageFile(CERTIFICATE_TEMPLATE_PATH);
  } catch {
    throw new Error(
      "Template sertifikat belum tersedia di storage/templates/certificate-base.pdf. Unggah template terlebih dahulu melalui panel admin.",
    );
  }

  try {
    return await PDFDocument.load(templateBytes);
  } catch {
    throw new Error(
      "Template sertifikat di storage/templates/certificate-base.pdf tidak dapat dibaca. Pastikan berkas PDF valid.",
    );
  }
}

async function ensureFieldFont(
  pdfDocument: PDFDocument,
  key: CertificateFieldKey,
  embedded: Map<StandardFonts, PDFFont>,
) {
  const preferredFont =
    key === "name"
      ? StandardFonts.TimesRomanBold
      : key === "course"
        ? StandardFonts.TimesRoman
        : StandardFonts.Helvetica;
  const existing = embedded.get(preferredFont);
  if (existing) {
    return existing;
  }
  const font = await pdfDocument.embedFont(preferredFont);
  embedded.set(preferredFont, font);
  return font;
}

function drawOverlayField(
  page: PDFPage,
  field: CertificateFieldConfig,
  placeholder: string,
  value: string,
  font: PDFFont,
) {
  const pageHeight = page.getSize().height;
  const safeValue = toWinAnsiText(value) || "-";
  const safePlaceholder = toWinAnsiText(placeholder) || placeholder;
  const fontSize = Math.max(6, field.size);

  const valueWidth = font.widthOfTextAtSize(safeValue, fontSize);
  const placeholderWidth = font.widthOfTextAtSize(safePlaceholder, fontSize);

  const coverWidth =
    field.bgWidth && field.bgWidth > 0
      ? field.bgWidth
      : Math.max(valueWidth, placeholderWidth) + 20;
  const coverHeight =
    field.bgHeight && field.bgHeight > 0
      ? field.bgHeight
      : Math.ceil(fontSize * 1.6);

  const boxBottomY = pageHeight - field.y - coverHeight;

  page.drawRectangle({
    x: field.x,
    y: boxBottomY,
    width: coverWidth,
    height: coverHeight,
    color: BACKGROUND_COLOR,
  });

  const baselineY = boxBottomY + coverHeight / 2 - fontSize * 0.32;
  page.drawText(safeValue, {
    x: field.x + 4,
    y: baselineY,
    size: fontSize,
    font,
    color: TEXT_COLOR,
  });
}

export async function generateCertificatePdf(
  input: GenerateCertificatePdfInput,
) {
  const pdfDocument = await loadTemplateDocument();
  const pages = pdfDocument.getPages();
  if (pages.length === 0) {
    throw new Error(
      "Template sertifikat di storage/templates/certificate-base.pdf tidak memiliki halaman",
    );
  }

  const dateText = formatDateId(input.issuedAt);
  const values: Record<CertificateFieldKey, string> = {
    name: input.studentName,
    course: input.courseTitle,
    date: dateText,
    code: input.certificateCode,
  };

  const form = pdfDocument.getForm();
  const fieldNames = form.getFields().map((field) => field.getName());
  const resolvedFields = {} as Record<CertificateFieldKey, string | null>;

  for (const key of Object.keys(ACRO_FIELD_NAMES) as CertificateFieldKey[]) {
    resolvedFields[key] = resolveFieldName(fieldNames, ACRO_FIELD_NAMES[key]);
  }

  const hasAllAcroFields = Object.values(resolvedFields).every(
    (name): name is string => Boolean(name),
  );

  if (hasAllAcroFields) {
    for (const key of Object.keys(ACRO_FIELD_NAMES) as CertificateFieldKey[]) {
      const fieldName = resolvedFields[key];
      if (!fieldName) {
        continue;
      }
      const textField = form.getTextField(fieldName);
      textField.setText(toWinAnsiText(values[key]) || "-");
    }
    form.flatten();
    return await pdfDocument.save();
  }

  const coordConfig = parseCoordConfig(input.coordConfig);
  const firstPage = pages[0];
  const embeddedFonts = new Map<StandardFonts, PDFFont>();

  const fieldOrder: CertificateFieldKey[] = ["name", "course", "date", "code"];
  for (const key of fieldOrder) {
    const font = await ensureFieldFont(pdfDocument, key, embeddedFonts);
    drawOverlayField(
      firstPage,
      coordConfig[key],
      PLACEHOLDER_TEXT[key],
      values[key],
      font,
    );
  }

  return await pdfDocument.save();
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
