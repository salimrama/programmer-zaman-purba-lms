import {
  CERTIFICATE_FONT_FAMILIES,
  CERTIFICATE_FONT_WEIGHTS,
  type CertificateFontFamily,
} from "./certificate-fonts";

export { CERTIFICATE_FONT_FAMILIES, CERTIFICATE_FONT_WEIGHTS };
export type { CertificateFontFamily };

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

export type CertificateTextAlign = "left" | "center" | "right";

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

// Teks field disimpan satu baris dengan spasi tunggal agar pratinjau Konva
// dan hasil render Chromium memakai aturan whitespace serta wrap yang sama.
export function normalizeCertificateFieldText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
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

export type CertificateCourseStatus = "DRAFT" | "PUBLISHED";

export interface CertificateTemplateSelectionCourse {
  id: string;
  status: CertificateCourseStatus;
  certificateTemplateId: string | null;
  certificateTemplate: { id: string; name: string } | null;
}

export interface CourseTemplateSelectionPolicy {
  attachedToCurrent: boolean;
  isLocked: boolean;
  sourceTemplateName: string | null;
  lockedReason: string | null;
  statusKey:
    | "attached-draft"
    | "attached-published"
    | "unassigned-draft"
    | "unassigned-published"
    | "other-draft"
    | "other-published";
}

export function getCourseTemplateSelectionPolicy(
  course: CertificateTemplateSelectionCourse,
  templateId: string | null | undefined,
): CourseTemplateSelectionPolicy {
  const currentTemplateId = templateId ?? null;
  const attachedToCurrent =
    currentTemplateId !== null &&
    course.certificateTemplateId === currentTemplateId;
  const sourceTemplateName =
    course.certificateTemplateId !== null && !attachedToCurrent
      ? (course.certificateTemplate?.name ?? "template lain")
      : null;

  if (attachedToCurrent) {
    if (course.status === "PUBLISHED") {
      return {
        attachedToCurrent: true,
        isLocked: true,
        sourceTemplateName: null,
        lockedReason:
          "Kelas berstatus Terbit wajib memiliki sertifikat. Pindahkan ke template lain dari Edit kelas atau ubah ke Draft dulu.",
        statusKey: "attached-published",
      };
    }
    return {
      attachedToCurrent: true,
      isLocked: false,
      sourceTemplateName: null,
      lockedReason: null,
      statusKey: "attached-draft",
    };
  }

  if (course.certificateTemplateId === null) {
    return {
      attachedToCurrent: false,
      isLocked: false,
      sourceTemplateName: null,
      lockedReason: null,
      statusKey:
        course.status === "PUBLISHED"
          ? "unassigned-published"
          : "unassigned-draft",
    };
  }

  if (course.status === "PUBLISHED") {
    const sourceName = sourceTemplateName ?? "template lain";
    return {
      attachedToCurrent: false,
      isLocked: true,
      sourceTemplateName: sourceName,
      lockedReason: `Kelas sudah Terbit dan memakai ${sourceName}. Ubah ke Draft dulu atau ganti melalui Edit kelas.`,
      statusKey: "other-published",
    };
  }

  return {
    attachedToCurrent: false,
    isLocked: false,
    sourceTemplateName: sourceTemplateName ?? "template lain",
    lockedReason: null,
    statusKey: "other-draft",
  };
}

export interface CertificateTemplateAssignmentCourse
  extends CertificateTemplateSelectionCourse {
  code: string;
  title: string;
  certPrefix: string;
}

export type CertificateTemplateAssignmentChange =
  | {
      kind: "add";
      course: CertificateTemplateAssignmentCourse;
      destinationTemplateName: string;
    }
  | {
      kind: "move";
      course: CertificateTemplateAssignmentCourse;
      sourceTemplateName: string;
      destinationTemplateName: string;
    }
  | {
      kind: "remove";
      course: CertificateTemplateAssignmentCourse;
      sourceTemplateName: string;
    };

export interface EvaluateTemplateAssignmentPlanInput {
  templateId: string | null;
  existingTemplateName?: string | null;
  nextTemplateName: string;
  desiredCourseIds: readonly string[];
  courses: readonly CertificateTemplateAssignmentCourse[];
}

export type EvaluateTemplateAssignmentPlanResult =
  | {
      ok: true;
      changes: CertificateTemplateAssignmentChange[];
    }
  | {
      ok: false;
      status: number;
      message: string;
    };

export function evaluateCertificateTemplateAssignmentPlan(
  input: EvaluateTemplateAssignmentPlanInput,
): EvaluateTemplateAssignmentPlanResult {
  const desiredIds = new Set(
    input.desiredCourseIds.map((id) => id.trim()).filter(Boolean),
  );
  const courseById = new Map(
    input.courses.map((course) => [course.id, course]),
  );

  for (const courseId of desiredIds) {
    if (!courseById.has(courseId)) {
      return {
        ok: false,
        status: 404,
        message: "Kelas yang dipilih tidak ditemukan",
      };
    }
  }

  const changes: CertificateTemplateAssignmentChange[] = [];
  for (const course of input.courses) {
    const isDesired = desiredIds.has(course.id);
    const policy = getCourseTemplateSelectionPolicy(course, input.templateId);

    if (isDesired) {
      if (policy.attachedToCurrent) {
        continue;
      }
      if (
        policy.statusKey === "unassigned-draft" ||
        policy.statusKey === "unassigned-published"
      ) {
        changes.push({
          kind: "add",
          course,
          destinationTemplateName: input.nextTemplateName,
        });
        continue;
      }
      if (policy.isLocked) {
        return {
          ok: false,
          status: 409,
          message:
            policy.statusKey === "other-published"
              ? `Kelas "${course.title}" sudah Terbit dan memakai ${policy.sourceTemplateName ?? "template lain"}. Ubah ke Draft dulu atau ganti melalui Edit kelas.`
              : `Kelas "${course.title}" berstatus Terbit wajib memiliki sertifikat. Pindahkan ke template lain dari Edit kelas atau ubah ke Draft dulu.`,
        };
      }
      changes.push({
        kind: "move",
        course,
        sourceTemplateName: policy.sourceTemplateName ?? "template lain",
        destinationTemplateName: input.nextTemplateName,
      });
      continue;
    }

    if (policy.attachedToCurrent) {
      if (policy.isLocked) {
        return {
          ok: false,
          status: 409,
          message: `Kelas "${course.title}" berstatus Terbit wajib memiliki sertifikat. Pindahkan ke template lain dari Edit kelas atau ubah ke Draft dulu.`,
        };
      }
      changes.push({
        kind: "remove",
        course,
        sourceTemplateName:
          input.existingTemplateName ?? input.nextTemplateName,
      });
    }
  }

  return { ok: true, changes };
}

export interface TemplateDeletionEvaluationInput {
  templateName: string;
  linkedCourses: Array<{
    id: string;
    code: string;
    title: string;
    status: CertificateCourseStatus;
  }>;
  certificateCount: number;
}

export type TemplateDeletionEvaluationResult =
  | {
      ok: true;
      draftCourses: TemplateDeletionEvaluationInput["linkedCourses"];
    }
  | {
      ok: false;
      status: 409;
      message: string;
    };

export function evaluateCertificateTemplateDeletion(
  input: TemplateDeletionEvaluationInput,
): TemplateDeletionEvaluationResult {
  const publishedCourses = input.linkedCourses.filter(
    (course) => course.status === "PUBLISHED",
  );
  if (publishedCourses.length > 0) {
    return {
      ok: false,
      status: 409,
      message: `Template "${input.templateName}" tidak dapat dihapus karena masih dipakai kelas berstatus Terbit: ${publishedCourses
        .map((course) => course.title)
        .join(", ")}.`,
    };
  }
  if (input.certificateCount > 0) {
    return {
      ok: false,
      status: 409,
      message: `Template "${input.templateName}" tidak dapat dihapus karena masih dipakai oleh ${input.certificateCount} sertifikat siswa yang sudah terbit.`,
    };
  }
  return {
    ok: true,
    draftCourses: input.linkedCourses.filter(
      (course) => course.status === "DRAFT",
    ),
  };
}
