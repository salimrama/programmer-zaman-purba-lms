export const CERTIFICATE_FIELD_KEYS = [
  "name",
  "course",
  "code",
  "date",
] as const;

export type CertificateFieldKey = (typeof CERTIFICATE_FIELD_KEYS)[number];

export const CERTIFICATE_FIELD_LABELS: Record<CertificateFieldKey, string> = {
  name: "Nama Siswa",
  course: "Nama Kelas",
  code: "Kode Sertifikat",
  date: "Tanggal Terbit",
};

export const CERTIFICATE_FONT_WEIGHTS: Record<
  CertificateFontFamily,
  readonly number[]
> = {
  "Playfair Display": [700],
  "Plus Jakarta Sans": [400, 500, 600, 700, 800],
};

export type CertificateFontFamily =
  | "Playfair Display"
  | "Plus Jakarta Sans";

export type CertificateTextAlign = "left" | "center" | "right";

export const CERTIFICATE_FONT_FAMILIES: readonly CertificateFontFamily[] = [
  "Playfair Display",
  "Plus Jakarta Sans",
];

export const CERTIFICATE_TEXT_ALIGNS: readonly CertificateTextAlign[] = [
  "left",
  "center",
  "right",
];

export interface CertificateFieldLayout {
  visible: boolean;
  xPercent: number;
  yPercent: number;
  maxWidthPercent: number;
  fontSizePx: number;
  fontFamily: CertificateFontFamily;
  fontWeight: number;
  color: string;
  align: CertificateTextAlign;
}

export interface CertificateLayoutConfig {
  version: 1;
  fields: Record<CertificateFieldKey, CertificateFieldLayout>;
}

export const DEFAULT_CERTIFICATE_LAYOUT: CertificateLayoutConfig = {
  version: 1,
  fields: {
    name: {
      visible: true,
      xPercent: 15,
      yPercent: 36,
      maxWidthPercent: 70,
      fontSizePx: 56,
      fontFamily: "Playfair Display",
      fontWeight: 700,
      color: "#182218",
      align: "center",
    },
    course: {
      visible: true,
      xPercent: 15,
      yPercent: 54,
      maxWidthPercent: 70,
      fontSizePx: 30,
      fontFamily: "Playfair Display",
      fontWeight: 700,
      color: "#182218",
      align: "center",
    },
    date: {
      visible: true,
      xPercent: 12,
      yPercent: 84,
      maxWidthPercent: 30,
      fontSizePx: 16,
      fontFamily: "Plus Jakarta Sans",
      fontWeight: 500,
      color: "#182218",
      align: "left",
    },
    code: {
      visible: true,
      xPercent: 58,
      yPercent: 84,
      maxWidthPercent: 30,
      fontSizePx: 15,
      fontFamily: "Plus Jakarta Sans",
      fontWeight: 500,
      color: "#182218",
      align: "right",
    },
  },
};

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function toFiniteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function parseFontFamily(value: unknown): CertificateFontFamily {
  return CERTIFICATE_FONT_FAMILIES.includes(value as CertificateFontFamily)
    ? (value as CertificateFontFamily)
    : "Plus Jakarta Sans";
}

function parseFontWeight(
  value: unknown,
  family: CertificateFontFamily,
): number {
  const allowed = CERTIFICATE_FONT_WEIGHTS[family];
  return typeof value === "number" && allowed.includes(value)
    ? value
    : allowed[0] ?? 400;
}

function parseAlign(value: unknown): CertificateTextAlign {
  return CERTIFICATE_TEXT_ALIGNS.includes(value as CertificateTextAlign)
    ? (value as CertificateTextAlign)
    : "left";
}

export function normalizeFieldLayout(
  value: unknown,
  fallback: CertificateFieldLayout,
): CertificateFieldLayout {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...fallback };
  }
  const record = value as Record<string, unknown>;
  const fontFamily = parseFontFamily(record.fontFamily);
  const color =
    typeof record.color === "string" && isValidHexColor(record.color)
      ? record.color.toUpperCase()
      : fallback.color;
  return {
    visible:
      typeof record.visible === "boolean" ? record.visible : fallback.visible,
    xPercent: clamp(
      toFiniteNumber(record.xPercent, fallback.xPercent),
      0,
      100,
    ),
    yPercent: clamp(
      toFiniteNumber(record.yPercent, fallback.yPercent),
      0,
      100,
    ),
    maxWidthPercent: clamp(
      toFiniteNumber(record.maxWidthPercent, fallback.maxWidthPercent),
      5,
      100,
    ),
    fontSizePx: clamp(
      toFiniteNumber(record.fontSizePx, fallback.fontSizePx),
      8,
      400,
    ),
    fontFamily,
    fontWeight: parseFontWeight(record.fontWeight, fontFamily),
    color,
    align: parseAlign(record.align),
  };
}

export function parseCertificateLayoutConfig(
  value: unknown,
): CertificateLayoutConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {
      version: 1,
      fields: {
        name: { ...DEFAULT_CERTIFICATE_LAYOUT.fields.name },
        course: { ...DEFAULT_CERTIFICATE_LAYOUT.fields.course },
        code: { ...DEFAULT_CERTIFICATE_LAYOUT.fields.code },
        date: { ...DEFAULT_CERTIFICATE_LAYOUT.fields.date },
      },
    };
  }
  const record = value as Record<string, unknown>;
  const fieldsValue =
    record.fields && typeof record.fields === "object" && !Array.isArray(record.fields)
      ? (record.fields as Record<string, unknown>)
      : record;
  return {
    version: 1,
    fields: {
      name: normalizeFieldLayout(
        fieldsValue.name,
        DEFAULT_CERTIFICATE_LAYOUT.fields.name,
      ),
      course: normalizeFieldLayout(
        fieldsValue.course,
        DEFAULT_CERTIFICATE_LAYOUT.fields.course,
      ),
      code: normalizeFieldLayout(
        fieldsValue.code,
        DEFAULT_CERTIFICATE_LAYOUT.fields.code,
      ),
      date: normalizeFieldLayout(
        fieldsValue.date,
        DEFAULT_CERTIFICATE_LAYOUT.fields.date,
      ),
    },
  };
}

export function cloneCertificateLayout(
  layout: CertificateLayoutConfig,
): CertificateLayoutConfig {
  return {
    version: 1,
    fields: {
      name: { ...layout.fields.name },
      course: { ...layout.fields.course },
      code: { ...layout.fields.code },
      date: { ...layout.fields.date },
    },
  };
}
