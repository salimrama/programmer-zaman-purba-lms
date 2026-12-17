export const COURSE_CATEGORIES = [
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

export const CATALOG_FILTERS = ["Semua", ...COURSE_CATEGORIES] as const;

export type CatalogFilter = (typeof CATALOG_FILTERS)[number];

export const CATALOG_PAGE_SIZE = 6;

export function isCatalogCategory(value: string): value is CatalogFilter {
  return (CATALOG_FILTERS as readonly string[]).includes(value);
}
