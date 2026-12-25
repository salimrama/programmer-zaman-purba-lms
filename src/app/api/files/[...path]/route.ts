import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  normalizeStoragePath,
  statStorageFile,
  type StorageDir,
} from "@/lib/storage";
import { collectArticleMediaPaths } from "@/lib/article-media/document";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const FILE_REQUEST_LIMIT_PER_MINUTE = 300;

const MIME_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

interface SessionUser {
  id: string;
  role?: string;
  status?: string;
  banned: boolean;
}

interface ByteRange {
  start: number;
  end: number;
}

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function isNextPrerenderInterrupt(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: unknown }).digest === "HANGING_PROMISE_REJECTION"
  );
}

function isInvalidSessionError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error as { status?: unknown; statusCode?: unknown };
  const statusCode =
    typeof candidate.statusCode === "number"
      ? candidate.statusCode
      : typeof candidate.status === "number"
        ? candidate.status
        : null;
  return statusCode !== null && statusCode >= 400 && statusCode < 500;
}

async function getSessionUser(request: Request): Promise<SessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: new Headers(request.headers),
    });
    if (!session?.user?.id) {
      return null;
    }
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, role: true, status: true, banned: true },
    });
    if (!user) {
      return null;
    }
    return {
      id: user.id,
      role: user.role,
      status: user.status,
      banned: user.banned,
    };
  } catch (error) {
    if (isInvalidSessionError(error)) {
      return null;
    }
    if (isNextPrerenderInterrupt(error)) {
      throw error;
    }
    console.error("Gagal memeriksa sesi pengguna untuk akses berkas:", error);
    throw error;
  }
}

function isActiveUser(user: SessionUser | null): user is SessionUser {
  return Boolean(user && user.status === "ACTIVE" && !user.banned);
}

function isActiveAdmin(user: SessionUser | null) {
  if (!isActiveUser(user)) {
    return false;
  }
  return user.role === "ADMIN" || user.role === "SUPER_ADMIN";
}

async function hasActiveEnrollment(userId: string, courseIds: string[]) {
  if (courseIds.length === 0) {
    return false;
  }
  const enrollment = await prisma.enrollment.findFirst({
    where: {
      userId,
      courseId: { in: courseIds },
      status: "ACTIVE",
    },
    select: { id: true },
  });
  return Boolean(enrollment);
}

function pathCandidates(relativePath: string) {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return Array.from(
    new Set([
      normalized,
      `/${normalized}`,
      `/api/files/${normalized}`,
      `api/files/${normalized}`,
    ]),
  );
}

function slidePathCandidates(relativePath: string) {
  const candidates = pathCandidates(relativePath);
  const fileName = path.posix.basename(relativePath);
  if (fileName && fileName !== relativePath) {
    candidates.push(fileName);
  }
  return candidates;
}

interface FileAccessResult {
  allowed: boolean;
  isPublic: boolean;
}

const materialAccessSelect = {
  isFreePreview: true,
  chapter: {
    select: {
      courseId: true,
      course: { select: { status: true } },
    },
  },
} as const;

interface MaterialAccessRow {
  isFreePreview: boolean;
  chapter: {
    courseId: string;
    course: { status: string };
  };
}

function isPublishedFreePreview(material: MaterialAccessRow | null) {
  return Boolean(
    material &&
      material.isFreePreview &&
      material.chapter.course.status === "PUBLISHED",
  );
}

function publishedCourseIds(
  materials: Array<MaterialAccessRow | null>,
  includeUnpublished: boolean,
) {
  return Array.from(
    new Set(
      materials
        .filter(
          (material): material is MaterialAccessRow =>
            Boolean(material) &&
            (includeUnpublished ||
              material!.chapter.course.status === "PUBLISHED"),
        )
        .map((material) => material.chapter.courseId),
    ),
  );
}

async function authorizeFile(
  relativePath: string,
  dir: StorageDir,
  user: SessionUser | null,
): Promise<FileAccessResult> {
  if (dir === "avatars") {
    return { allowed: true, isPublic: true };
  }

  const admin = isActiveAdmin(user);
  const activeSession = isActiveUser(user) ? user : null;

  if (dir === "articles") {
    if (admin) {
      return { allowed: true, isPublic: false };
    }
    const candidates = pathCandidates(relativePath);
    const encodedRelativePath = relativePath
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    const [mediaRows, legacyMaterials, contentCandidateRows] =
      await Promise.all([
        prisma.articleMedia.findMany({
          where: { path: { in: candidates } },
          select: { material: { select: materialAccessSelect } },
        }),
        prisma.material.findMany({
          where: { articleImagePath: { in: candidates } },
          select: materialAccessSelect,
        }),
        prisma.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "material"
          WHERE "articleContent" IS NOT NULL
            AND (
              position(${relativePath}::text in "articleContent"::text) > 0
              OR position(${encodedRelativePath}::text in "articleContent"::text) > 0
            )
        `,
      ]);
    const contentCandidateIds = Array.from(
      new Set(contentCandidateRows.map((row) => row.id)),
    );
    const articleContentMaterials =
      contentCandidateIds.length > 0
        ? await prisma.material.findMany({
            where: { id: { in: contentCandidateIds } },
            select: { ...materialAccessSelect, articleContent: true },
          })
        : [];
    const contentMaterials = articleContentMaterials.filter((material) =>
      collectArticleMediaPaths(material.articleContent).includes(relativePath),
    );
    const materials: Array<MaterialAccessRow | null> = [
      ...legacyMaterials,
      ...mediaRows.map((row) => row.material),
      ...contentMaterials,
    ];
    if (materials.length === 0) {
      return { allowed: false, isPublic: false };
    }
    if (materials.some((material) => isPublishedFreePreview(material))) {
      return { allowed: true, isPublic: false };
    }
    if (!activeSession) {
      return { allowed: false, isPublic: false };
    }
    const courseIds = publishedCourseIds(materials, true);
    const allowed = await hasActiveEnrollment(activeSession.id, courseIds);
    return { allowed, isPublic: false };
  }

  if (admin) {
    return { allowed: true, isPublic: false };
  }

  if (dir === "videos") {
    const candidates = pathCandidates(relativePath);
    const [legacyMaterials, mediaRows] = await Promise.all([
      prisma.material.findMany({
        where: {
          videoPathOrUrl: { in: candidates },
        },
        select: materialAccessSelect,
      }),
      prisma.articleMedia.findMany({
        where: {
          path: { in: candidates },
          kind: "VIDEO",
        },
        select: { material: { select: materialAccessSelect } },
      }),
    ]);
    const materials: Array<MaterialAccessRow | null> = [
      ...legacyMaterials,
      ...mediaRows.map((row) => row.material),
    ];

    if (materials.some((material) => isPublishedFreePreview(material))) {
      return { allowed: true, isPublic: false };
    }

    if (!activeSession || materials.length === 0) {
      return { allowed: false, isPublic: false };
    }

    const courseIds = publishedCourseIds(materials, true);
    const allowed = await hasActiveEnrollment(activeSession.id, courseIds);
    return { allowed, isPublic: false };
  }

  if (!activeSession) {
    return { allowed: false, isPublic: false };
  }

  if (dir === "templates") {
    return { allowed: false, isPublic: false };
  }

  if (dir === "certificates") {
    const candidates = pathCandidates(relativePath);
    const certificate = await prisma.certificate.findFirst({
      where: {
        OR: [
          { pdfPath: { in: candidates } },
          { imagePath: { in: candidates } },
        ],
      },
      select: { userId: true, courseId: true, revokedAt: true },
    });

    if (
      !certificate ||
      certificate.userId !== activeSession.id ||
      certificate.revokedAt !== null
    ) {
      return { allowed: false, isPublic: false };
    }

    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: activeSession.id,
          courseId: certificate.courseId,
        },
      },
      select: { status: true },
    });

    return {
      allowed: enrollment?.status === "ACTIVE",
      isPublic: false,
    };
  }

  if (dir === "proofs") {
    const order = await prisma.order.findFirst({
      where: {
        paymentProofPath: { in: pathCandidates(relativePath) },
      },
      select: { userId: true },
    });
    return {
      allowed: order?.userId === activeSession.id,
      isPublic: false,
    };
  }

  if (dir === "slides") {
    const candidates = slidePathCandidates(relativePath);
    const [legacyMaterials, mediaRows] = await Promise.all([
      prisma.material.findMany({
        where: {
          OR: [
            { slidePdfPath: { in: candidates } },
            { slideOriginalPath: { in: candidates } },
          ],
        },
        select: materialAccessSelect,
      }),
      prisma.articleMedia.findMany({
        where: {
          path: { in: candidates },
          kind: "SLIDE",
        },
        select: { material: { select: materialAccessSelect } },
      }),
    ]);
    const materials: Array<MaterialAccessRow | null> = [
      ...legacyMaterials,
      ...mediaRows.map((row) => row.material),
    ];

    if (materials.length === 0) {
      return { allowed: false, isPublic: false };
    }

    if (materials.some((material) => isPublishedFreePreview(material))) {
      return { allowed: true, isPublic: false };
    }

    const courseIds = publishedCourseIds(materials, true);
    const allowed = await hasActiveEnrollment(activeSession.id, courseIds);
    return { allowed, isPublic: false };
  }

  return { allowed: false, isPublic: false };
}

function parseRangeHeader(
  headerValue: string,
  fileSize: number,
): ByteRange | "invalid" | null {
  if (!headerValue.startsWith("bytes=")) {
    return "invalid";
  }

  const rangeValue = headerValue.slice("bytes=".length).trim();
  if (!rangeValue || rangeValue.includes(",")) {
    return "invalid";
  }

  const [startPart, endPart] = rangeValue.split("-");
  if (startPart === undefined || endPart === undefined) {
    return "invalid";
  }

  if (startPart === "") {
    const suffixLength = Number(endPart);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) {
      return "invalid";
    }
    const start = Math.max(fileSize - suffixLength, 0);
    return { start, end: fileSize - 1 };
  }

  const start = Number(startPart);
  if (!Number.isInteger(start) || start < 0 || start >= fileSize) {
    return "invalid";
  }

  if (endPart === "") {
    return { start, end: fileSize - 1 };
  }

  const requestedEnd = Number(endPart);
  if (!Number.isInteger(requestedEnd) || requestedEnd < start) {
    return "invalid";
  }

  return {
    start,
    end: Math.min(requestedEnd, fileSize - 1),
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const rate = checkRateLimit({
    key: `files:${getClientIp(request)}`,
    limit: FILE_REQUEST_LIMIT_PER_MINUTE,
    windowMs: 60 * 1000,
  });
  if (!rate.allowed) {
    const limited = rateLimitResponse(rate.retryAfterSeconds);
    limited.headers.set("Cache-Control", "no-store");
    return limited;
  }

  const { path: rawSegments } = await context.params;
  const joinedPath = rawSegments.join("/");

  let relativePath: string;
  try {
    relativePath = normalizeStoragePath(joinedPath);
  } catch {
    return jsonError("Path berkas tidak valid", 400);
  }

  const dir = relativePath.split("/")[0] as StorageDir;
  let user: SessionUser | null;
  try {
    user = await getSessionUser(request);
  } catch (error) {
    console.error(
      "Gagal memverifikasi sesi untuk akses berkas:",
      error,
    );
    return jsonError(
      "Gagal memeriksa sesi pengguna. Coba lagi beberapa saat.",
      500,
    );
  }

  const access = await authorizeFile(relativePath, dir, user);
  if (!access.allowed) {
    if (!user) {
      return jsonError("Silakan masuk terlebih dahulu", 401);
    }
    return jsonError("Kamu tidak memiliki akses ke berkas ini", 403);
  }

  let fileInfo;
  try {
    fileInfo = await statStorageFile(relativePath);
  } catch (error) {
    console.error(
      `Gagal membaca metadata berkas ${relativePath}:`,
      error,
    );
    return jsonError("Gagal membaca berkas. Coba lagi beberapa saat.", 500);
  }
  if (!fileInfo) {
    return jsonError("Berkas tidak ditemukan", 404);
  }

  const { absolutePath, stats } = fileInfo;
  const fileSize = stats.size;
  const extension = path.extname(absolutePath).slice(1).toLowerCase();
  const contentType = MIME_TYPES[extension] ?? "application/octet-stream";
  const fileName = path.basename(absolutePath);
  const asciiFileName = fileName.replace(/[^\x20-\x7E]/g, "_").replaceAll('"', "");
  const encodedFileName = encodeURIComponent(fileName);
  const isPublicFile = access.isPublic;

  const baseHeaders = new Headers({
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "Content-Disposition": `inline; filename="${asciiFileName}"; filename*=UTF-8''${encodedFileName}`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": isPublicFile
      ? "public, max-age=3600"
      : "private, no-store, max-age=0, must-revalidate",
  });

  const rangeHeader = request.headers.get("range");
  if (!rangeHeader) {
    baseHeaders.set("Content-Length", String(fileSize));
    if (fileSize === 0) {
      return new Response(new Uint8Array(), { status: 200, headers: baseHeaders });
    }
    const stream = createReadStream(absolutePath);
    return new Response(Readable.toWeb(stream) as unknown as BodyInit, {
      status: 200,
      headers: baseHeaders,
    });
  }

  const range = parseRangeHeader(rangeHeader, fileSize);
  if (range === "invalid" || range === null) {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${fileSize}`,
        "Accept-Ranges": "bytes",
      },
    });
  }

  const chunkSize = range.end - range.start + 1;
  baseHeaders.set("Content-Length", String(chunkSize));
  baseHeaders.set(
    "Content-Range",
    `bytes ${range.start}-${range.end}/${fileSize}`,
  );

  const stream = createReadStream(absolutePath, {
    start: range.start,
    end: range.end,
  });

  return new Response(Readable.toWeb(stream) as unknown as BodyInit, {
    status: 206,
    headers: baseHeaders,
  });
}
