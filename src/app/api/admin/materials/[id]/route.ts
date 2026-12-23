import { NextResponse } from "next/server";
import { actionErrorResponse, AdminActionError } from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import {
  cleanupStorageFiles,
  prepareMaterialPayload,
} from "@/app/admin/_lib/material-service";
import {
  cleanupUnreferencedFiles,
  syncArticleMediaReferences,
} from "@/app/admin/_lib/article-media";
import { collectArticleMediaPaths } from "@/lib/article-media/document";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";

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

  let prepared:
    | Awaited<ReturnType<typeof prepareMaterialPayload>>
    | null = null;

  try {
    const existing = await prisma.material.findUnique({
      where: { id },
      include: {
        chapter: {
          select: {
            title: true,
            course: { select: { id: true, title: true } },
          },
        },
        articleMedia: { select: { path: true } },
      },
    });
    if (!existing) {
      throw new AdminActionError("Materi tidak ditemukan", 404);
    }

    const formData = await request.formData();
    prepared = await prepareMaterialPayload(formData, {
      id: existing.id,
      type: existing.type,
      videoSource: existing.videoSource,
      videoPathOrUrl: existing.videoPathOrUrl,
      articleContent: existing.articleContent,
      articleImagePath: existing.articleImagePath,
      articleMediaPaths: existing.articleMedia.map((media) => media.path),
      slideOriginalPath: existing.slideOriginalPath,
      slidePdfPath: existing.slidePdfPath,
      slidePageCount: existing.slidePageCount,
      slideFileSizeBytes: existing.slideFileSizeBytes,
    });

    const staleMediaPaths = await prisma.$transaction(async (tx) => {
      await tx.material.update({
        where: { id },
        data: prepared!.payload,
      });
      await tx.quizQuestion.deleteMany({ where: { materialId: id } });
      if (prepared!.questions.length > 0) {
        await tx.quizQuestion.createMany({
          data: prepared!.questions.map((question) => ({
            materialId: id,
            questionText: question.questionText,
            options: question.options,
            correctIndex: question.correctIndex,
            explanation: question.explanation,
            order: question.order,
          })),
        });
      }
      const stalePaths = await syncArticleMediaReferences(
        tx,
        id,
        prepared!.articleMediaReferences,
        admin.id,
      );
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Memperbarui materi",
          target: existing.chapter.course.title,
          detail: `Materi "${prepared!.payload.title}" di ${existing.chapter.title} diperbarui`,
        },
        tx,
      );
      return stalePaths;
    });

    await cleanupUnreferencedFiles(
      [...prepared.oldFilesToDelete, ...staleMediaPaths],
      id,
    );
    return NextResponse.json({
      message: `Materi "${prepared.payload.title}" berhasil diperbarui.`,
    });
  } catch (error) {
    if (prepared) {
      await cleanupStorageFiles(prepared.createdFiles);
    }
    return actionErrorResponse(
      error,
      "Gagal memperbarui materi. Coba lagi beberapa saat.",
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  try {
    const files = await prisma.$transaction(async (tx) => {
      const material = await tx.material.findUnique({
        where: { id },
        include: {
          chapter: {
            select: {
              title: true,
              course: { select: { title: true } },
            },
          },
          articleMedia: { select: { path: true } },
        },
      });
      if (!material) {
        throw new AdminActionError("Materi tidak ditemukan", 404);
      }
      const filePaths: string[] = [];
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

      await tx.material.delete({ where: { id } });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menghapus materi",
          target: material.chapter.course.title,
          detail: `Materi "${material.title}" di ${material.chapter.title} dihapus`,
        },
        tx,
      );
      return filePaths;
    });

    await cleanupUnreferencedFiles(files);
    return NextResponse.json({
      message: "Materi berhasil dihapus.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menghapus materi.");
  }
}
