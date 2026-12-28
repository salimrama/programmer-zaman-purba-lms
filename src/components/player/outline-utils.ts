const CHAPTER_PREFIX_PATTERN =
  /^\s*bab\s*\d+\s*(?:[\u2014\u2013:.\-]|\s-\s)\s*/i;

export function stripChapterPrefix(title: string): string {
  const trimmed = title.trim();
  const cleaned = trimmed.replace(CHAPTER_PREFIX_PATTERN, "").trim();
  return cleaned || trimmed;
}

export function getChapterDisplayTitle(title: string): string {
  return stripChapterPrefix(title);
}

export function compareNumericOrder(left: number, right: number): number {
  const safeLeft = Number.isFinite(left) ? left : 0;
  const safeRight = Number.isFinite(right) ? right : 0;
  return safeLeft - safeRight;
}

export function sortByNumericOrder<T>(
  items: readonly T[],
  getOrder: (item: T) => number,
): T[] {
  return [...items].sort((left, right) =>
    compareNumericOrder(getOrder(left), getOrder(right)),
  );
}

export function sortChaptersByOrder<T extends { order: number }>(
  chapters: readonly T[],
): T[] {
  return sortByNumericOrder(chapters, (chapter) => chapter.order);
}

export function sortMaterialsByOrder<T extends { order: number }>(
  materials: readonly T[],
): T[] {
  return sortByNumericOrder(materials, (material) => material.order);
}

export function sortQuizItemsByOrder<
  T extends { chapterOrder: number; materialOrder: number },
>(items: readonly T[]): T[] {
  return [...items].sort(
    (left, right) =>
      compareNumericOrder(left.chapterOrder, right.chapterOrder) ||
      compareNumericOrder(left.materialOrder, right.materialOrder),
  );
}
