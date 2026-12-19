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
  } catch {
    return null;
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

async function canAccessFile(
  relativePath: string,
  dir: StorageDir,
  user: SessionUser | null,
) {
  if (dir === "articles" || dir === "avatars") {
    return true;
  }

  if (isActiveAdmin(user)) {
    return true;
  }

  if (dir === "videos") {
    const materials = await prisma.material.findMany({
      where: {
        videoPathOrUrl: { in: pathCandidates(relativePath) },
      },
      select: {
        isFreePreview: true,
        chapter: {
          select: {
            courseId: true,
            course: { select: { status: true } },
          },
        },
      },
    });

    if (
      materials.some(
        (material) =>
          material.isFreePreview &&
          material.chapter.course.status === "PUBLISHED",
      )
    ) {
      return true;
    }

    if (!isActiveUser(user) || materials.length === 0) {
      return false;
    }

    const courseIds = Array.from(
      new Set(materials.map((material) => material.chapter.courseId)),
    );
    return hasActiveEnrollment(user.id, courseIds);
  }

  if (!isActiveUser(user)) {
    return false;
  }

  if (dir === "templates") {
    return false;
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
      select: { userId: true },
    });

    return certificate?.userId === user.id;
  }

  if (dir === "proofs") {
    const order = await prisma.order.findFirst({
      where: {
        paymentProofPath: { in: pathCandidates(relativePath) },
      },
      select: { userId: true },
    });
    return order?.userId === user.id;
  }

  if (dir === "slides") {
    const candidates = slidePathCandidates(relativePath);
    const materials = await prisma.material.findMany({
      where: {
        OR: [
          { slidePdfPath: { in: candidates } },
          { slideOriginalPath: { in: candidates } },
        ],
      },
      select: {
        chapter: { select: { courseId: true } },
      },
    });

    if (materials.length === 0) {
      return false;
    }

    const courseIds = Array.from(
      new Set(materials.map((material) => material.chapter.courseId)),
    );
    return hasActiveEnrollment(user.id, courseIds);
  }

  return false;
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
  const { path: rawSegments } = await context.params;
  const joinedPath = rawSegments.join("/");

  let relativePath: string;
  try {
    relativePath = normalizeStoragePath(joinedPath);
  } catch {
    return jsonError("Path berkas tidak valid", 400);
  }

  const dir = relativePath.split("/")[0] as StorageDir;
  const user = await getSessionUser(request);

  const allowed = await canAccessFile(relativePath, dir, user);
  if (!allowed) {
    if (!user) {
      return jsonError("Silakan masuk terlebih dahulu", 401);
    }
    return jsonError("Kamu tidak memiliki akses ke berkas ini", 403);
  }

  const fileInfo = await statStorageFile(relativePath);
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
  const isPublicFile = dir === "articles" || dir === "avatars";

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
