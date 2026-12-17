import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { forumReplySchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notify";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  const parsed = await parseJsonBody(request, forumReplySchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  try {
    const thread = await prisma.$transaction(async (tx) => {
      const current = await tx.forumThread.findUnique({
        where: { id },
        select: {
          id: true,
          userId: true,
          course: { select: { title: true, slug: true } },
          material: { select: { id: true, title: true } },
          user: { select: { name: true } },
        },
      });
      if (!current) {
        throw new AdminActionError("Pertanyaan tidak ditemukan", 404);
      }

      await tx.forumReply.create({
        data: {
          threadId: current.id,
          userId: admin.id,
          isAdminReply: true,
          content: parsed.data.content,
        },
      });

      await tx.forumThread.update({
        where: { id: current.id },
        data: { isAnsweredByAdmin: true },
      });

      await createNotification(
        {
          userId: current.userId,
          title: "Admin membalas pertanyaan kamu",
          message: `Pertanyaan kamu di materi ${current.material.title} sudah dibalas admin.`,
          link: `/belajar/${current.course.slug}?materi=${current.material.id}`,
        },
        tx,
      );

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Membalas pertanyaan forum",
          target: `${current.course.title} - ${current.material.title}`,
          detail: `Balasan admin untuk pertanyaan ${current.user.name}`,
        },
        tx,
      );

      return current;
    });

    return NextResponse.json({
      message: `Balasan terkirim dan ${thread.user.name} sudah diberi notifikasi.`,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal mengirim balasan admin.");
  }
}
