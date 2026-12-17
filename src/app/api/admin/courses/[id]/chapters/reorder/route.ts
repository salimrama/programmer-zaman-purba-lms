import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { chapterReorderSchema } from "@/app/admin/_lib/validation";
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

  const parsed = await parseJsonBody(request, chapterReorderSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  try {
    await prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({
        where: { id: courseId },
        select: {
          id: true,
          title: true,
          chapters: { select: { id: true } },
        },
      });
      if (!course) {
        throw new AdminActionError("Kelas tidak ditemukan", 404);
      }
      const existingIds = new Set(course.chapters.map((chapter) => chapter.id));
      const orderedIds = parsed.data.orderedIds;
      if (
        orderedIds.length !== existingIds.size ||
        orderedIds.some((id) => !existingIds.has(id)) ||
        new Set(orderedIds).size !== orderedIds.length
      ) {
        throw new AdminActionError("Urutan bab tidak sesuai dengan data kelas", 400);
      }

      for (let index = 0; index < orderedIds.length; index += 1) {
        await tx.chapter.update({
          where: { id: orderedIds[index] },
          data: { order: index + 1 },
        });
      }

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Mengurutkan bab",
          target: course.title,
          detail: "Urutan bab kelas diperbarui",
        },
        tx,
      );
    });

    return NextResponse.json({ message: "Urutan bab berhasil diperbarui." });
  } catch (error) {
    return actionErrorResponse(error, "Gagal mengurutkan bab.");
  }
}
