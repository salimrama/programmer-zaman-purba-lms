import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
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
  isAdminRole,
  notifyForumReply,
  serializeReply,
} from "../../../_lib/forum";

const createReplySchema = z.object({
  content: z
    .string()
    .trim()
    .min(2, "Balasan minimal 2 karakter")
    .max(2000, "Balasan maksimal 2000 karakter"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ threadId: string }> },
) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  try {
    const user = await requireApiSession();
    const rate = checkRateLimit({
      key: `forum-reply-create:${user.id}:${getClientIp(request)}`,
      limit: 30,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const { threadId } = await context.params;
    if (!threadId) {
      throw new ApiError("Pertanyaan tidak ditemukan", 404);
    }

    const body = await readJsonBody(request);
    const parsed = createReplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Balasan tidak valid",
        },
        { status: 400 },
      );
    }

    const thread = await prisma.forumThread.findUnique({
      where: { id: threadId },
      select: {
        id: true,
        userId: true,
        materialId: true,
        content: true,
        material: {
          select: {
            title: true,
          },
        },
      },
    });

    if (!thread) {
      throw new ApiError("Pertanyaan tidak ditemukan", 404);
    }

    const material = await assertForumMaterialAccess(
      { id: user.id, role: user.role },
      thread.materialId,
    );

    const isAdminReply = isAdminRole(user.role);

    const reply = await prisma.$transaction(async (tx) => {
      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "forum_thread" WHERE id = ${threadId} FOR UPDATE
      `;
      if (lockedRows.length === 0) {
        throw new ApiError("Pertanyaan tidak ditemukan", 404);
      }

      const created = await tx.forumReply.create({
        data: {
          threadId,
          userId: user.id,
          isAdminReply,
          content: parsed.data.content,
        },
        include: {
          user: { select: { id: true, name: true } },
        },
      });

      await tx.forumThread.update({
        where: { id: threadId },
        data: { isAnsweredByAdmin: isAdminReply },
      });

      await notifyForumReply(tx, {
        threadOwnerId: thread.userId,
        actorId: user.id,
        actorName: user.name,
        isAdminReply,
        materialTitle: thread.material.title,
        materialId: thread.materialId,
        courseSlug: material.courseSlug,
      });

      return created;
    });

    return NextResponse.json(
      {
        reply: serializeReply(reply),
        isAnsweredByAdmin: isAdminReply,
      },
      { status: 201 },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
