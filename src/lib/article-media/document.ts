export type ArticleMediaKindValue = "IMAGE" | "VIDEO" | "SLIDE";

export const ARTICLE_IMAGE_SIZES = ["sm", "md", "full"] as const;
export type ArticleImageSize = (typeof ARTICLE_IMAGE_SIZES)[number];

export const ARTICLE_BLOCK_ALIGNS = ["left", "center", "right"] as const;
export type ArticleBlockAlign = (typeof ARTICLE_BLOCK_ALIGNS)[number];

export const CALLOUT_VARIANTS = ["tip", "info", "warning"] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];

export const ARTICLE_SIZE_LABELS: Record<ArticleImageSize, string> = {
  sm: "Kecil",
  md: "Sedang",
  full: "Penuh",
};

export const ARTICLE_ALIGN_LABELS: Record<ArticleBlockAlign, string> = {
  left: "Kiri",
  center: "Tengah",
  right: "Kanan",
};

export const CALLOUT_VARIANT_LABELS: Record<CalloutVariant, string> = {
  tip: "Tips",
  info: "Info",
  warning: "Peringatan",
};

export const EMPTY_ARTICLE_DOC: Record<string, unknown> = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export interface ArticleMediaReference {
  path: string;
  kind: ArticleMediaKindValue;
}

interface TiptapLikeNode {
  type?: unknown;
  attrs?: Record<string, unknown>;
  content?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function articleMediaKindForPath(path: string): ArticleMediaKindValue | null {
  if (path.startsWith("articles/")) {
    return "IMAGE";
  }
  if (path.startsWith("videos/")) {
    return "VIDEO";
  }
  if (path.startsWith("slides/")) {
    return "SLIDE";
  }
  return null;
}

export function isSafeStorageRelativePath(path: string) {
  if (
    !path ||
    path.includes("\\") ||
    path.includes("\0") ||
    path.startsWith("/")
  ) {
    return false;
  }
  const segments = path.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    return false;
  }
  return articleMediaKindForPath(path) !== null;
}

function pushStoragePath(target: Set<string>, value: unknown) {
  if (typeof value !== "string") {
    return;
  }
  const trimmed = value.trim();
  if (isSafeStorageRelativePath(trimmed)) {
    target.add(trimmed);
  }
}

function collectFromUnknown(value: unknown, target: Set<string>) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectFromUnknown(item, target);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }

  const node = value as TiptapLikeNode;
  const attrs = isRecord(node.attrs) ? node.attrs : {};

  switch (node.type) {
    case "articleImage":
    case "image":
      pushStoragePath(target, attrs.src);
      break;
    case "articleVideo":
      if (attrs.source === "LOCAL") {
        pushStoragePath(target, attrs.url);
      }
      break;
    case "articleSlide":
      pushStoragePath(target, attrs.pdfPath);
      pushStoragePath(target, attrs.originalPath);
      break;
    default:
      break;
  }

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      collectFromUnknown(child, target);
    }
  }
}

export function collectArticleMediaPaths(value: unknown): string[] {
  const paths = new Set<string>();
  collectFromUnknown(value, paths);
  return Array.from(paths);
}

export function collectArticleMediaReferences(
  value: unknown,
): ArticleMediaReference[] {
  return collectArticleMediaPaths(value)
    .map((path) => {
      const kind = articleMediaKindForPath(path);
      return kind ? { path, kind } : null;
    })
    .filter((item): item is ArticleMediaReference => item !== null);
}

export function collectArticleContentFiles(value: unknown): string[] {
  const paths = new Set<string>(collectArticleMediaPaths(value));
  return Array.from(paths);
}

function nodeHasText(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => nodeHasText(item));
  }
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.text === "string" && value.text.trim().length > 0) {
    return true;
  }
  if (Array.isArray(value.content)) {
    return value.content.some((item) => nodeHasText(item));
  }
  return false;
}

function nodeHasMedia(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => nodeHasMedia(item));
  }
  if (!isRecord(value)) {
    return false;
  }
  const type = typeof value.type === "string" ? value.type : "";
  const attrs = isRecord(value.attrs) ? value.attrs : {};
  if (type === "articleImage" || type === "image") {
    return typeof attrs.src === "string" && attrs.src.trim().length > 0;
  }
  if (type === "articleVideo") {
    return typeof attrs.url === "string" && attrs.url.trim().length > 0;
  }
  if (type === "articleSlide") {
    return (
      typeof attrs.pdfPath === "string" && attrs.pdfPath.trim().length > 0
    );
  }
  if (Array.isArray(value.content)) {
    return value.content.some((item) => nodeHasMedia(item));
  }
  return false;
}

export function articleDocumentHasContent(value: unknown): boolean {
  return nodeHasText(value) || nodeHasMedia(value);
}

export function normalizeArticleDocument(value: unknown): Record<string, unknown> {
  if (isRecord(value) && value.type === "doc" && Array.isArray(value.content)) {
    return value;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    return {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: value }],
        },
      ],
    };
  }
  return EMPTY_ARTICLE_DOC;
}

export function getArticleSize(value: unknown): ArticleImageSize {
  return ARTICLE_IMAGE_SIZES.includes(value as ArticleImageSize)
    ? (value as ArticleImageSize)
    : "full";
}

export function getArticleAlign(value: unknown): ArticleBlockAlign {
  return ARTICLE_BLOCK_ALIGNS.includes(value as ArticleBlockAlign)
    ? (value as ArticleBlockAlign)
    : "center";
}

export function getCalloutVariant(value: unknown): CalloutVariant {
  return CALLOUT_VARIANTS.includes(value as CalloutVariant)
    ? (value as CalloutVariant)
    : "tip";
}

export function getSafeTextAlign(
  value: unknown,
): "left" | "center" | "right" | "justify" | undefined {
  return value === "left" ||
    value === "center" ||
    value === "right" ||
    value === "justify"
    ? value
    : undefined;
}
