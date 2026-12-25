import { formatDateId } from "@/lib/utils";

const STORAGE_FILE_DIRECTORIES = new Set([
  "articles",
  "avatars",
  "certificates",
  "proofs",
  "slides",
  "templates",
  "videos",
]);

function isSafeStorageSegments(segments: string[]) {
  return (
    segments.length >= 2 &&
    STORAGE_FILE_DIRECTORIES.has(segments[0] ?? "") &&
    segments.every(
      (segment) => Boolean(segment) && segment !== "." && segment !== "..",
    )
  );
}

export function buildFileUrl(relativePath: string | null | undefined) {
  if (!relativePath) {
    return null;
  }

  const trimmed = relativePath.trim();
  if (
    !trimmed ||
    trimmed.includes("\\") ||
    trimmed.includes("\0") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://")
  ) {
    return null;
  }

  if (trimmed.startsWith("/api/files/")) {
    let decodedSegments: string[];
    try {
      decodedSegments = trimmed
        .slice("/api/files/".length)
        .split("/")
        .map((segment) => decodeURIComponent(segment));
    } catch {
      return null;
    }
    if (!isSafeStorageSegments(decodedSegments)) {
      return null;
    }
    return `/api/files/${decodedSegments
      .map((segment) => encodeURIComponent(segment))
      .join("/")}`;
  }

  if (trimmed.startsWith("/")) {
    return null;
  }

  const segments = trimmed.split("/");
  if (!isSafeStorageSegments(segments)) {
    return null;
  }

  return `/api/files/${segments
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
}

export function formatClock(seconds: number | null | undefined) {
  if (!seconds || seconds <= 0) {
    return "00:00";
  }
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const remaining = total % 60;
  return `${minutes.toString().padStart(2, "0")}:${remaining
    .toString()
    .padStart(2, "0")}`;
}

export function formatDurationText(seconds: number | null | undefined) {
  if (!seconds || seconds <= 0) {
    return null;
  }

  const minutes = Math.round(seconds / 60);
  if (minutes < 1) {
    return "kurang dari 1 menit";
  }
  if (minutes < 60) {
    return `${minutes} menit`;
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours} jam ${rest} menit` : `${hours} jam`;
}

export function formatFileSize(bytes: number | null | undefined) {
  if (!bytes || bytes <= 0) {
    return null;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  const megabytes = bytes / (1024 * 1024);
  return `${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 1,
  }).format(megabytes)} MB`;
}

export function formatRelativeTimeId(
  value: Date | string,
  now: Date = new Date(),
) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 60 * 1000) {
    return "baru saja";
  }

  const diffMinutes = Math.floor(diffMs / (60 * 1000));
  if (diffMinutes < 60) {
    return `${diffMinutes} menit lalu`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} jam lalu`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    return "kemarin";
  }
  if (diffDays < 7) {
    return `${diffDays} hari lalu`;
  }

  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 5) {
    return `${diffWeeks} minggu lalu`;
  }

  return formatDateId(date, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export const MATERIAL_TYPE_LABEL: Record<string, string> = {
  VIDEO: "Video",
  ARTICLE: "Artikel",
  QUIZ: "Kuis",
  SLIDE: "Slide",
};

export function getMaterialTypeLabel(type: string) {
  return MATERIAL_TYPE_LABEL[type] ?? "Materi";
}

export function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

export function parseIntArray(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is number => typeof item === "number" && Number.isFinite(item),
  );
}
