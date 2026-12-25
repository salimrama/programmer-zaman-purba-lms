import { NextResponse } from "next/server";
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
} from "@/app/api/learning/_lib/errors";
import { assertForumMaterialAccess } from "../../../_lib/forum";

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
      key: `forum-like:${user.id}:${getClientIp(request)}`,
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const { threadId } = await context.params;

    if (!threadId) {
      throw new ApiError("Pertanyaan tidak ditemukan", 404);
    }

    const thread = await prisma.forumThread.findUnique({
      where: { id: threadId },
      select: {
        id: true,
        materialId: true,
      },
    });

    if (!thread) {
      throw new ApiError("Pertanyaan tidak ditemukan", 404);
    }

    await assertForumMaterialAccess(
      { id: user.id, role: user.role },
      thread.materialId,
    );

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.forumLike.findUnique({
        where: {
          threadId_userId: {
            threadId,
            userId: user.id,
          },
        },
        select: { threadId: true },
      });

      if (existing) {
        await tx.forumLike.delete({
          where: {
            threadId_userId: {
              threadId,
              userId: user.id,
            },
          },
        });
        const updated = await tx.forumThread.update({
          where: { id: threadId },
          data: { likesCount: { decrement: 1 } },
          select: { likesCount: true },
        });
        return {
          liked: false,
          likesCount: Math.max(0, updated.likesCount),
        };
      }

      await tx.forumLike.create({
        data: {
          threadId,
          userId: user.id,
        },
      });
      const updated = await tx.forumThread.update({
        where: { id: threadId },
        data: { likesCount: { increment: 1 } },
        select: { likesCount: true },
      });
      return {
        liked: true,
        likesCount: updated.likesCount,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
