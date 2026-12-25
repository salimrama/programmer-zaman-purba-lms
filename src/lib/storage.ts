import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export const STORAGE_DIRS = [
  "articles",
  "avatars",
  "certificates",
  "proofs",
  "slides",
  "templates",
  "videos",
] as const;

export type StorageDir = (typeof STORAGE_DIRS)[number];

export const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024;
export const ARTICLE_MEDIA_MAX_SIZES = {
  image: 5 * 1024 * 1024,
  video: 100 * 1024 * 1024,
  slide: 20 * 1024 * 1024,
} as const;

interface UploadRule {
  maxSizeBytes: number;
  extensions: readonly string[];
}

const UPLOAD_RULES: Record<StorageDir, UploadRule> = {
  articles: {
    maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
    extensions: ["jpg", "jpeg", "png", "webp"],
  },
  avatars: {
    maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
    extensions: ["jpg", "jpeg", "png", "webp"],
  },
  proofs: {
    maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
    extensions: ["jpg", "jpeg", "png"],
  },
  slides: {
    maxSizeBytes: 50 * 1024 * 1024,
    extensions: ["pdf", "ppt", "pptx"],
  },
  templates: {
    maxSizeBytes: 5 * 1024 * 1024,
    extensions: ["pdf", "png", "jpg", "jpeg"],
  },
  videos: {
    maxSizeBytes: 500 * 1024 * 1024,
    extensions: ["mp4"],
  },
  certificates: {
    maxSizeBytes: 10 * 1024 * 1024,
    extensions: ["pdf", "png"],
  },
};

export type UploadValidationResult =
  | { valid: true }
  | { valid: false; error: string };

export function getStorageRoot() {
  const configured = process.env.STORAGE_ROOT?.trim() || "storage";
  return path.isAbsolute(configured)
    ? path.resolve(/*turbopackIgnore: true*/ configured)
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export function isStorageDir(value: string): value is StorageDir {
  return (STORAGE_DIRS as readonly string[]).includes(value);
}

export function normalizeStoragePath(relativePath: string) {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("\0")) {
    throw new Error("Path penyimpanan tidak valid");
  }

  const segments = normalized.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error("Path penyimpanan tidak aman");
  }

  if (!isStorageDir(segments[0])) {
    throw new Error("Direktori penyimpanan tidak dikenal");
  }

  return segments.join("/");
}

export function resolveStoragePath(relativePath: string) {
  const normalized = normalizeStoragePath(relativePath);
  const root = getStorageRoot();
  const absolutePath = path.resolve(root, normalized);
  const rootPrefix = `${root}${path.sep}`;

  if (absolutePath !== root && !absolutePath.startsWith(rootPrefix)) {
    throw new Error("Path penyimpanan berada di luar STORAGE_ROOT");
  }

  return absolutePath;
}

export function sanitizeFileName(originalName: string) {
  const baseName = path.basename(originalName);
  const extension = path.extname(baseName).toLowerCase();
  const nameWithoutExtension = path.basename(baseName, extension);
  const safeName = nameWithoutExtension
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .toLowerCase();

  return `${safeName || "file"}${extension}`;
}

export function createStorageFileName(originalName: string) {
  const safeName = sanitizeFileName(originalName);
  return `${randomUUID()}-${safeName}`;
}

export function buildStoragePath(dir: StorageDir, originalName: string) {
  return `${dir}/${createStorageFileName(originalName)}`;
}

function startsWithBytes(data: Uint8Array, signature: readonly number[]) {
  if (data.length < signature.length) {
    return false;
  }
  return signature.every((byte, index) => data[index] === byte);
}

function hasMagicSignature(extension: string, data: Uint8Array) {
  switch (extension) {
    case "jpg":
    case "jpeg":
      return startsWithBytes(data, [0xff, 0xd8, 0xff]);
    case "png":
      return startsWithBytes(data, [
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      ]);
    case "webp":
      return (
        data.length >= 12 &&
        Buffer.from(data.subarray(0, 4)).toString("ascii") === "RIFF" &&
        Buffer.from(data.subarray(8, 12)).toString("ascii") === "WEBP"
      );
    case "pdf":
      return startsWithBytes(data, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case "mp4":
      return (
        data.length >= 12 &&
        Buffer.from(data.subarray(4, 8)).toString("ascii") === "ftyp"
      );
    case "ppt":
      return startsWithBytes(data, [
        0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
      ]);
    case "pptx": {
      const isZip =
        startsWithBytes(data, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(data, [0x50, 0x4b, 0x05, 0x06]);
      if (!isZip) {
        return false;
      }
      const archive = Buffer.from(data).toString("latin1");
      return (
        archive.includes("[Content_Types].xml") &&
        archive.includes("ppt/presentation.xml")
      );
    }
    default:
      return false;
  }
}

export function validateFileUpload(
  dir: StorageDir,
  originalName: string,
  sizeBytes: number,
  data?: Uint8Array,
  options?: { maxSizeBytes?: number },
): UploadValidationResult {
  const rule = UPLOAD_RULES[dir];
  const maxSizeBytes = options?.maxSizeBytes ?? rule.maxSizeBytes;
  const extension = path.extname(originalName).toLowerCase().replace(".", "");

  if (!extension || !rule.extensions.includes(extension)) {
    return {
      valid: false,
      error: `Format file tidak didukung. Gunakan ${rule.extensions.join(", ")}`,
    };
  }

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: "Ukuran file tidak valid" };
  }

  if (sizeBytes > maxSizeBytes) {
    const maxMb = Math.round(maxSizeBytes / (1024 * 1024));
    return {
      valid: false,
      error: `Ukuran file maksimal ${maxMb} MB`,
    };
  }

  if (data && !hasMagicSignature(extension, data)) {
    return {
      valid: false,
      error: `Isi berkas tidak sesuai dengan format .${extension}. Gunakan berkas asli yang valid.`,
    };
  }

  return { valid: true };
}

function storageDirFromNormalizedPath(normalized: string): StorageDir {
  const [firstSegment] = normalized.split("/");
  if (!firstSegment || !isStorageDir(firstSegment)) {
    throw new Error("Direktori penyimpanan tidak dikenal");
  }
  return firstSegment;
}

export function isStorageFileNotFoundError(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  const code = (error as { code?: unknown }).code;
  return code === "ENOENT" || code === "ENOTDIR";
}

async function assertNoSymlinkComponents(normalized: string) {
  const root = getStorageRoot();
  const segments = normalized.split("/");
  let current = root;
  for (const segment of segments) {
    current = path.join(current, segment);
    try {
      const stats = await fs.lstat(current);
      if (stats.isSymbolicLink()) {
        throw new Error("Path penyimpanan tidak boleh melalui symlink");
      }
    } catch (error) {
      if (isStorageFileNotFoundError(error)) {
        return;
      }
      throw error;
    }
  }
}

async function assertRealPathInsideRoot(
  targetPath: string,
  expectedDir?: StorageDir,
) {
  const root = getStorageRoot();
  const realRoot = await fs.realpath(root);
  let realBase = realRoot;

  if (expectedDir) {
    if (!isStorageDir(expectedDir)) {
      throw new Error("Direktori penyimpanan tidak dikenal");
    }
    const expectedBase = path.join(realRoot, expectedDir);
    const storageBase = path.join(root, expectedDir);
    realBase = await fs.realpath(storageBase);
    if (realBase !== expectedBase) {
      throw new Error("Direktori penyimpanan tidak aman");
    }
  }

  const realTarget = await fs.realpath(targetPath);
  const isInside = (base: string, candidate: string) =>
    candidate === base || candidate.startsWith(`${base}${path.sep}`);

  if (!isInside(realRoot, realBase)) {
    throw new Error("Direktori penyimpanan keluar dari STORAGE_ROOT");
  }
  if (!isInside(realBase, realTarget)) {
    throw new Error(
      expectedDir
        ? "Path penyimpanan berada di luar direktori yang diizinkan"
        : "Path penyimpanan keluar dari STORAGE_ROOT",
    );
  }
  return realTarget;
}

export async function ensureStorageDirectories() {
  const root = getStorageRoot();
  await Promise.all(
    STORAGE_DIRS.map((dir) =>
      fs.mkdir(path.join(/*turbopackIgnore: true*/ root, dir), {
        recursive: true,
      }),
    ),
  );
}

export async function writeStorageFile(
  relativePath: string,
  data: Buffer | Uint8Array | string,
) {
  const normalized = normalizeStoragePath(relativePath);
  const expectedDir = storageDirFromNormalizedPath(normalized);
  const absolutePath = resolveStoragePath(normalized);
  const parentDir = path.dirname(absolutePath);

  await assertNoSymlinkComponents(path.dirname(normalized));
  await fs.mkdir(parentDir, { recursive: true });
  await assertRealPathInsideRoot(parentDir, expectedDir);
  await assertNoSymlinkComponents(normalized);

  await fs.writeFile(absolutePath, data);
  return normalized;
}

export async function saveUploadedFile(
  dir: StorageDir,
  originalName: string,
  data: Buffer | Uint8Array,
  options?: { maxSizeBytes?: number },
) {
  const validation = validateFileUpload(
    dir,
    originalName,
    data.byteLength,
    data,
    options,
  );
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const relativePath = buildStoragePath(dir, originalName);
  return writeStorageFile(relativePath, data);
}

export async function readStorageFile(relativePath: string) {
  const normalized = normalizeStoragePath(relativePath);
  const expectedDir = storageDirFromNormalizedPath(normalized);
  const absolutePath = resolveStoragePath(normalized);
  await assertNoSymlinkComponents(normalized);
  const safePath = await assertRealPathInsideRoot(absolutePath, expectedDir);
  return fs.readFile(safePath);
}

export async function statStorageFile(relativePath: string) {
  try {
    const normalized = normalizeStoragePath(relativePath);
    const expectedDir = storageDirFromNormalizedPath(normalized);
    const absolutePath = resolveStoragePath(normalized);
    await assertNoSymlinkComponents(normalized);
    const safePath = await assertRealPathInsideRoot(absolutePath, expectedDir);
    const stats = await fs.stat(safePath);
    if (!stats.isFile()) {
      return null;
    }
    return { absolutePath: safePath, stats };
  } catch (error) {
    if (isStorageFileNotFoundError(error)) {
      return null;
    }
    console.error(
      `[storage] Gagal membaca metadata berkas ${relativePath}:`,
      error,
    );
    throw error;
  }
}

export async function deleteStorageFile(relativePath: string) {
  const normalized = normalizeStoragePath(relativePath);
  const expectedDir = storageDirFromNormalizedPath(normalized);
  const absolutePath = resolveStoragePath(normalized);
  await assertNoSymlinkComponents(normalized);

  let existing;
  try {
    existing = await fs.lstat(absolutePath);
  } catch (error) {
    if (isStorageFileNotFoundError(error)) {
      return;
    }
    throw error;
  }

  if (existing.isSymbolicLink()) {
    throw new Error("Path penyimpanan tidak boleh berupa symlink");
  }
  if (!existing.isFile()) {
    throw new Error("Path penyimpanan bukan berkas");
  }

  await assertRealPathInsideRoot(absolutePath, expectedDir);
  await fs.rm(absolutePath, { force: true });
}
