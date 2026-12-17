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

export function baseFileName(filePath: string | null | undefined) {
  if (!filePath) {
    return "";
  }
  const parts = filePath.split("/");
  return parts[parts.length - 1] ?? filePath;
}
