export type CardThemeKey = "CORAL" | "LIME" | "PURPLE";

export function normalizeCardTheme(value: string): CardThemeKey {
  if (value === "CORAL" || value === "PURPLE" || value === "LIME") {
    return value;
  }
  return "CORAL";
}

const CARD_BG_CLASSES: Record<CardThemeKey, string> = {
  CORAL: "bg-coral",
  LIME: "bg-lime",
  PURPLE: "bg-purple",
};

export function getCardBgClass(value: string) {
  return CARD_BG_CLASSES[normalizeCardTheme(value)];
}

export function getLevelLabel(level: string) {
  switch (level) {
    case "MENENGAH":
      return "Menengah";
    case "MAHIR":
      return "Mahir";
    case "PEMULA":
    default:
      return "Pemula";
  }
}

export function getMaterialTypeLabel(type: string) {
  switch (type) {
    case "VIDEO":
      return "Video";
    case "ARTICLE":
      return "Artikel";
    case "QUIZ":
      return "Kuis";
    case "SLIDE":
      return "Slide";
    default:
      return "Materi";
  }
}

export function formatDurationLabel(seconds: number | null | undefined) {
  if (!seconds || seconds <= 0) {
    return null;
  }
  if (seconds < 60) {
    return `${seconds} detik`;
  }
  if (seconds < 3600) {
    return `${Math.round(seconds / 60)} menit`;
  }
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return minutes > 0 ? `${hours} jam ${minutes} menit` : `${hours} jam`;
}

export function formatCompactDate(value: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(value);
}
