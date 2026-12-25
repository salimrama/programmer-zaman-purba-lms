import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/components/student/server-session";
import { requireApiSession } from "@/app/api/learning/_lib/auth";
import { requireSameOrigin } from "@/lib/security/http";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import {
  ApiError,
  apiErrorResponse,
  readJsonBody,
} from "@/app/api/learning/_lib/errors";
import {
  assertForumMaterialAccess,
  serializeThread,
} from "../_lib/forum";

const createThreadSchema = z.object({
  materialId: z.string().min(1, "Materi wajib dipilih"),
  content: z
    .string()
    .trim()
    .min(3, "Pertanyaan minimal 3 karakter")
    .max(2000, "Pertanyaan maksimal 2000 karakter"),
});

export async function GET(request: Request) {
  try {
    const rate = checkRateLimit({
      key: `forum-threads-get:${getClientIp(request)}`,
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const url = new URL(request.url);
    const materialId = url.searchParams.get("materialId");
    if (!materialId) {
      throw new ApiError("Parameter materi wajib diisi", 400);
    }

    const sessionUser = await getSessionUser();
    if (sessionUser && sessionUser.status !== "ACTIVE") {
      throw new ApiError("Akun kamu tidak aktif", 403);
    }
    const user = sessionUser
      ? { id: sessionUser.id, role: sessionUser.role }
      : null;

    await assertForumMaterialAccess(user, materialId);

    const threads = await prisma.forumThread.findMany({
      where: { materialId },
      orderBy: { createdAt: "asc" },
      include: {
        user: { select: { id: true, name: true } },
        replies: {
          orderBy: { createdAt: "asc" },
          include: {
            user: { select: { id: true, name: true } },
          },
        },
        ...(user
          ? {
              likes: {
                where: { userId: user.id },
                select: { userId: true },
              },
            }
          : {}),
      },
    });

    return NextResponse.json({
      threads: threads.map(serializeThread),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  try {
    const user = await requireApiSession();
    const rate = checkRateLimit({
      key: `forum-thread-create:${user.id}:${getClientIp(request)}`,
      limit: 30,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const body = await readJsonBody(request);
    const parsed = createThreadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Data pertanyaan tidak valid",
        },
        { status: 400 },
      );
    }

    const material = await assertForumMaterialAccess(
      { id: user.id, role: user.role },
      parsed.data.materialId,
    );

    const thread = await prisma.forumThread.create({
      data: {
        courseId: material.courseId,
        materialId: material.id,
        userId: user.id,
        content: parsed.data.content,
      },
      include: {
        user: { select: { id: true, name: true } },
        replies: {
          include: {
            user: { select: { id: true, name: true } },
          },
        },
        likes: {
          where: { userId: user.id },
          select: { userId: true },
        },
      },
    });

    return NextResponse.json(
      { thread: serializeThread(thread) },
      { status: 201 },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
