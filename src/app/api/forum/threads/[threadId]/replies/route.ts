import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiSession } from "@/app/api/learning/_lib/auth";
import { requireSameOrigin } from "@/lib/security/http";
import {
  ApiError,
  apiErrorResponse,
  readJsonBody,
} from "@/app/api/learning/_lib/errors";
import {
  assertForumMaterialAccess,
  isAdminRole,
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

      if (isAdminReply) {
        await tx.forumThread.update({
          where: { id: threadId },
          data: { isAnsweredByAdmin: true },
        });

        if (thread.userId !== user.id) {
          await tx.notification.create({
            data: {
              userId: thread.userId,
              title: "Admin membalas pertanyaanmu",
              message: `Tim admin membalas pertanyaanmu di materi ${thread.material.title}.`,
              link: `/belajar/${material.courseSlug}?materi=${thread.materialId}`,
            },
          });
        }
      }

      return created;
    });

    return NextResponse.json(
      { reply: serializeReply(reply) },
      { status: 201 },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
