import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import {
  cleanupUnreferencedFiles,
} from "@/app/admin/_lib/article-media";
import { collectArticleMediaPaths } from "@/lib/article-media/document";
import { chapterUpdateSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { requireSameOrigin } from "@/lib/security/http";
import { prisma } from "@/lib/db";
import { recalculateCourseEnrollments } from "@/app/api/learning/_lib/learning";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  const parsed = await parseJsonBody(request, chapterUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  if (
    parsed.data.title === undefined &&
    parsed.data.order === undefined
  ) {
    return NextResponse.json(
      { error: "Tidak ada perubahan bab yang dikirim" },
      { status: 400 },
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      const chapter = await tx.chapter.findUnique({
        where: { id },
        include: { course: { select: { title: true } } },
      });
      if (!chapter) {
        throw new AdminActionError("Bab tidak ditemukan", 404);
      }
      await tx.chapter.update({
        where: { id },
        data: {
          ...(parsed.data.title !== undefined
            ? { title: parsed.data.title }
            : {}),
          ...(parsed.data.order !== undefined
            ? { order: parsed.data.order }
            : {}),
        },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Memperbarui bab",
          target: chapter.course.title,
          detail: `Bab "${chapter.title}" diperbarui`,
        },
        tx,
      );
    });

    return NextResponse.json({ message: "Bab berhasil diperbarui." });
  } catch (error) {
    return actionErrorResponse(error, "Gagal memperbarui bab.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  try {
    const files = await prisma.$transaction(async (tx) => {
      const chapter = await tx.chapter.findUnique({
        where: { id },
        include: {
          course: { select: { id: true, title: true } },
          materials: {
            select: {
              videoPathOrUrl: true,
              articleContent: true,
              articleImagePath: true,
              slideOriginalPath: true,
              slidePdfPath: true,
              articleMedia: { select: { path: true } },
            },
          },
        },
      });
      if (!chapter) {
        throw new AdminActionError("Bab tidak ditemukan", 404);
      }

      const filePaths: string[] = [];
      for (const material of chapter.materials) {
        if (material.videoPathOrUrl?.startsWith("videos/")) {
          filePaths.push(material.videoPathOrUrl);
        }
        if (material.articleImagePath) {
          filePaths.push(material.articleImagePath);
        }
        for (const mediaPath of collectArticleMediaPaths(
          material.articleContent,
        )) {
          filePaths.push(mediaPath);
        }
        for (const media of material.articleMedia) {
          filePaths.push(media.path);
        }
        if (material.slideOriginalPath) {
          filePaths.push(material.slideOriginalPath);
        }
        if (material.slidePdfPath) {
          filePaths.push(material.slidePdfPath);
        }
      }

      await tx.chapter.delete({ where: { id } });
      await recalculateCourseEnrollments(tx, chapter.course.id);
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menghapus bab",
          target: chapter.course.title,
          detail: `Bab "${chapter.title}" beserta materinya dihapus`,
        },
        tx,
      );
      return filePaths;
    }, {
      timeout: 20_000,
      maxWait: 5_000,
    });

    await cleanupUnreferencedFiles(files);
    return NextResponse.json({
      message: "Bab beserta materinya berhasil dihapus.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menghapus bab.");
  }
}
