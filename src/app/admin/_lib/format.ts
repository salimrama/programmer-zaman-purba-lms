import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export interface TimelineLogEntry {
  event: string;
  timestamp: string;
  note?: string;
}

export interface CertCoordField {
  x: number;
  y: number;
  size: number;
  bgWidth?: number;
  bgHeight?: number;
}

export interface CertCoordValue {
  name: CertCoordField;
  course: CertCoordField;
  date: CertCoordField;
  code: CertCoordField;
}

export const CERT_PREVIEW_WIDTH = 842;
export const CERT_PREVIEW_HEIGHT = 595;

export const DEFAULT_CERT_COORD_CONFIG: CertCoordValue = {
  name: { x: 300, y: 230, size: 28 },
  course: { x: 300, y: 280, size: 18 },
  date: { x: 140, y: 370, size: 12 },
  code: { x: 420, y: 370, size: 12 },
};

function parseCoordPoint(
  value: unknown,
  fallback: CertCoordField,
): CertCoordField {
  if (!value || typeof value !== "object") {
    return { ...fallback };
  }
  const point = value as Record<string, unknown>;
  const x =
    typeof point.x === "number" && Number.isFinite(point.x)
      ? point.x
      : fallback.x;
  const y =
    typeof point.y === "number" && Number.isFinite(point.y)
      ? point.y
      : fallback.y;
  const size =
    typeof point.size === "number" && Number.isFinite(point.size)
      ? point.size
      : fallback.size;
  const bgWidth =
    typeof point.bgWidth === "number" &&
    Number.isFinite(point.bgWidth) &&
    point.bgWidth > 0
      ? point.bgWidth
      : undefined;
  const bgHeight =
    typeof point.bgHeight === "number" &&
    Number.isFinite(point.bgHeight) &&
    point.bgHeight > 0
      ? point.bgHeight
      : undefined;
  return {
    x,
    y,
    size,
    ...(bgWidth !== undefined ? { bgWidth } : {}),
    ...(bgHeight !== undefined ? { bgHeight } : {}),
  };
}

export function parseCertCoordConfig(value: unknown): CertCoordValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return DEFAULT_CERT_COORD_CONFIG;
  }
  const record = value as Record<string, unknown>;
  return {
    name: parseCoordPoint(record.name, DEFAULT_CERT_COORD_CONFIG.name),
    course: parseCoordPoint(record.course, DEFAULT_CERT_COORD_CONFIG.course),
    date: parseCoordPoint(record.date, DEFAULT_CERT_COORD_CONFIG.date),
    code: parseCoordPoint(record.code, DEFAULT_CERT_COORD_CONFIG.code),
  };
}

export function parseTimeline(value: unknown): TimelineLogEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const entries: TimelineLogEntry[] = [];
  for (const item of value) {
    if (
      item &&
      typeof item === "object" &&
      "event" in item &&
      typeof (item as { event?: unknown }).event === "string"
    ) {
      const entry = item as { event: string; timestamp?: unknown; note?: unknown };
      entries.push({
        event: entry.event,
        timestamp:
          typeof entry.timestamp === "string"
            ? entry.timestamp
            : new Date().toISOString(),
        note: typeof entry.note === "string" ? entry.note : undefined,
      });
    }
  }
  return entries;
}

export function appendTimeline(
  current: unknown,
  event: string,
  note?: string,
): Prisma.InputJsonValue {
  const entries = parseTimeline(current);
  entries.push({
    event,
    timestamp: new Date().toISOString(),
    ...(note ? { note } : {}),
  });
  return entries as unknown as Prisma.InputJsonValue;
}

export function formatDateTimeId(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatShortDateId(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateInputValue(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const day = parts.find((part) => part.type === "day")?.value ?? "";
  return `${year}-${month}-${day}`;
}

export function storageFileUrl(relativePath: string | null | undefined) {
  if (!relativePath) {
    return null;
  }
  if (relativePath.startsWith("/api/files/")) {
    return relativePath;
  }
  const normalized = relativePath.replace(/^\/+/, "");
  const segments = normalized
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment));
  return `/api/files/${segments.join("/")}`;
}

export function formatBytes(bytes: number | null | undefined) {
  if (!bytes || bytes <= 0) {
    return "-";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function effectiveCoursePrice(course: {
  price: number;
  discountPrice: number | null;
}) {
  return course.discountPrice ?? course.price;
}

export function calculatePackageFinalPrice(
  mode: "DISCOUNT_NOMINAL" | "DISCOUNT_PERCENT" | "FIXED",
  priceValue: number,
  normalPrice: number,
) {
  if (mode === "FIXED") {
    return Math.max(0, Math.round(priceValue));
  }
  if (mode === "DISCOUNT_PERCENT") {
    const percent = Math.min(Math.max(priceValue, 0), 100);
    return Math.max(0, Math.round(normalPrice * (1 - percent / 100)));
  }
  return Math.max(0, Math.round(normalPrice - priceValue));
}

export function calculateRecommendedRefundPercent(progress: number) {
  if (progress <= 0) {
    return 100;
  }
  if (progress <= 20) {
    return 50;
  }
  return 0;
}

export async function getSequencePreview(
  type: "KLS" | "PKT" | "KPN" | "SIS" | "ADM",
  date = new Date(),
) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "2-digit",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  const period = `${year}${month}`;
  const sequence = await prisma.sequence.findUnique({
    where: { key: `${type}:${period}` },
    select: { value: true },
  });
  const nextValue = (sequence?.value ?? 0) + 1;
  return `${type}-${period}-${nextValue.toString().padStart(4, "0")}`;
}
