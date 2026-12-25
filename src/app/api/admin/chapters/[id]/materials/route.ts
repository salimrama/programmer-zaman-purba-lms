import { NextResponse } from "next/server";
import { actionErrorResponse, AdminActionError } from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import {
  cleanupStorageFiles,
  prepareMaterialPayload,
} from "@/app/admin/_lib/material-service";
import {
  bindArticleMediaReferences,
} from "@/app/admin/_lib/article-media";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  readFormDataBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";
import { recalculateCourseEnrollments } from "@/app/api/learning/_lib/learning";

const MATERIAL_REQUEST_MAX_BYTES = 520 * 1024 * 1024;

export async function POST(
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
  const { id: chapterId } = await context.params;

  let prepared:
    | Awaited<ReturnType<typeof prepareMaterialPayload>>
    | null = null;

  try {
    const chapter = await prisma.chapter.findUnique({
      where: { id: chapterId },
      select: {
        id: true,
        title: true,
        course: { select: { id: true, title: true } },
      },
    });
    if (!chapter) {
      throw new AdminActionError("Bab tidak ditemukan", 404);
    }

    const bodyResult = await readFormDataBodyLimited(
      request,
      MATERIAL_REQUEST_MAX_BYTES,
    );
    if (!bodyResult.ok) {
      if (bodyResult.response.status === 413) {
        throw new AdminActionError("Ukuran unggahan terlalu besar", 413);
      }
      throw new AdminActionError("Format unggahan tidak valid", 400);
    }
    const formData = bodyResult.formData;
    const currentPrepared = await prepareMaterialPayload(formData);
    prepared = currentPrepared;

    const material = await prisma.$transaction(async (tx) => {
      const created = await tx.material.create({
        data: {
          chapterId,
          ...currentPrepared.payload,
        },
        select: { id: true, title: true },
      });

      if (currentPrepared.questions.length > 0) {
        await tx.quizQuestion.createMany({
          data: currentPrepared.questions.map((question) => ({
            materialId: created.id,
            questionText: question.questionText,
            options: question.options,
            correctIndex: question.correctIndex,
            explanation: question.explanation,
            order: question.order,
          })),
        });
      }

      if (currentPrepared.articleMediaReferences.length > 0) {
        await bindArticleMediaReferences(
          tx,
          created.id,
          currentPrepared.articleMediaReferences,
          admin.id,
        );
      }

      await recalculateCourseEnrollments(tx, chapter.course.id);

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah materi",
          target: chapter.course.title,
          detail: `Materi "${created.title}" ditambahkan ke ${chapter.title}`,
        },
        tx,
      );

      return created;
    });

    return NextResponse.json({
      id: material.id,
      message: `Materi "${material.title}" berhasil ditambahkan.`,
    });
  } catch (error) {
    if (prepared) {
      await cleanupStorageFiles(prepared.createdFiles);
    }
    return actionErrorResponse(
      error,
      "Gagal menambahkan materi. Coba lagi beberapa saat.",
    );
  }
}
