import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { chapterSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id: courseId } = await context.params;

  const parsed = await parseJsonBody(request, chapterSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  try {
    const chapter = await prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({
        where: { id: courseId },
        select: { id: true, title: true },
      });
      if (!course) {
        throw new AdminActionError("Kelas tidak ditemukan", 404);
      }
      const lastChapter = await tx.chapter.findFirst({
        where: { courseId },
        orderBy: { order: "desc" },
        select: { order: true },
      });
      const created = await tx.chapter.create({
        data: {
          courseId,
          title: parsed.data.title,
          order: (lastChapter?.order ?? 0) + 1,
        },
        select: { id: true, title: true, order: true },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah bab",
          target: course.title,
          detail: `Bab "${created.title}" ditambahkan ke kelas`,
        },
        tx,
      );
      return created;
    });

    return NextResponse.json({
      id: chapter.id,
      message: `Bab "${chapter.title}" berhasil ditambahkan.`,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menambahkan bab.");
  }
}
