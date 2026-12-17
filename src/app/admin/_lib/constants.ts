export const COURSE_CATEGORY_OPTIONS = [
  "AI Agent",
  "Arsitektur",
  "Database",
  "DevOps",
  "Framework",
  "Fundamental",
  "Mobile",
  "Pemrograman",
  "Quality Assurance",
  "Tools",
] as const;

export const COURSE_LEVEL_OPTIONS = [
  { value: "PEMULA", label: "Pemula" },
  { value: "MENENGAH", label: "Menengah" },
  { value: "MAHIR", label: "Mahir" },
] as const;

export const CARD_THEME_OPTIONS = [
  { value: "CORAL", label: "Coral" },
  { value: "LIME", label: "Lime" },
  { value: "PURPLE", label: "Ungu" },
] as const;

export const PUBLISH_STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "PUBLISHED", label: "Terbit" },
] as const;

export const MATERIAL_TYPE_OPTIONS = [
  { value: "VIDEO", label: "Video" },
  { value: "ARTICLE", label: "Artikel" },
  { value: "QUIZ", label: "Kuis" },
  { value: "SLIDE", label: "Slide" },
] as const;

export const VIDEO_SOURCE_OPTIONS = [
  { value: "LOCAL", label: "Lokal (upload .mp4)" },
  { value: "YOUTUBE", label: "YouTube" },
] as const;

export const PRICING_MODE_OPTIONS = [
  { value: "DISCOUNT_NOMINAL", label: "Potongan (Rp)" },
  { value: "DISCOUNT_PERCENT", label: "Diskon (%)" },
  { value: "FIXED", label: "Harga langsung" },
] as const;

export const COUPON_TYPE_OPTIONS = [
  { value: "PERCENT", label: "Persen" },
  { value: "NOMINAL", label: "Nominal" },
] as const;

export const COUPON_SCOPE_OPTIONS = [
  { value: "ALL", label: "Semua produk" },
  { value: "SPECIFIC_COURSES", label: "Kelas tertentu" },
  { value: "SPECIFIC_PACKAGES", label: "Paket tertentu" },
] as const;

export const BANK_NAME_SUGGESTIONS = ["BCA", "BRI", "BNI", "Mandiri"] as const;

export const MATERIAL_TYPE_LABELS: Record<string, string> = {
  VIDEO: "Video",
  ARTICLE: "Artikel",
  QUIZ: "Kuis",
  SLIDE: "Slide",
};
