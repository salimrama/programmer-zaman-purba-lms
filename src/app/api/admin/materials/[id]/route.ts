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
import { recalculateCourseEnrollments } from "@/app/api/learning/_lib/learning";
import {
  readFormDataBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";

function readSubmittedQuestionIds(formData: FormData): Array<string | null> {
  const raw = formData.get("quizQuestions");
  if (typeof raw !== "string" || !raw.trim()) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        return null;
      }
      const id = (entry as Record<string, unknown>).id;
      return typeof id === "string" && id.trim() ? id.trim() : null;
    });
  } catch {
    return [];
  }
}

function normalizeQuestionOptions(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

function sameQuestionOptions(left: unknown, right: string[]) {
  const normalized = normalizeQuestionOptions(left);
  return (
    normalized.length === right.length &&
    normalized.every((option, index) => option === right[index])
  );
}

export async function PATCH(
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

    const formDataResult = await readFormDataBodyLimited(
      request,
      520 * 1024 * 1024,
    );
    if (!formDataResult.ok) {
      return formDataResult.response;
    }
    const formData = formDataResult.formData;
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
      await tx.$queryRaw`
        SELECT id FROM "material" WHERE id = ${id} FOR UPDATE
      `;

      const existingQuestions = await tx.quizQuestion.findMany({
        where: { materialId: id },
        select: {
          id: true,
          questionText: true,
          options: true,
          correctIndex: true,
          explanation: true,
          order: true,
        },
      });
      const existingById = new Map(
        existingQuestions.map((question) => [question.id, question]),
      );
      const submittedQuestionIds = readSubmittedQuestionIds(formData);
      const claimedIds = new Set<string>();
      const desiredQuestions = prepared!.questions.map((question, index) => {
        const candidateId = submittedQuestionIds[index];
        const validId =
          candidateId &&
          existingById.has(candidateId) &&
          !claimedIds.has(candidateId)
            ? candidateId
            : null;
        if (validId) {
          claimedIds.add(validId);
        }
        return {
          id: validId,
          questionText: question.questionText,
          options: question.options,
          correctIndex: question.correctIndex,
          explanation: question.explanation,
          order: index + 1,
        };
      });

      const removedQuestionIds = existingQuestions
        .filter((question) => !claimedIds.has(question.id))
        .map((question) => question.id);
      let questionsChanged =
        removedQuestionIds.length > 0 ||
        existingQuestions.length !== desiredQuestions.length;
      const questionsToUpdate: typeof desiredQuestions = [];
      const questionsToCreate: typeof desiredQuestions = [];

      for (const desired of desiredQuestions) {
        const current = desired.id
          ? existingById.get(desired.id)
          : undefined;
        if (!current) {
          questionsChanged = true;
          questionsToCreate.push(desired);
          continue;
        }
        const changed =
          current.questionText !== desired.questionText ||
          current.correctIndex !== desired.correctIndex ||
          current.order !== desired.order ||
          !sameQuestionOptions(current.options, desired.options) ||
          (current.explanation ?? null) !== (desired.explanation ?? null);
        if (changed) {
          questionsChanged = true;
          questionsToUpdate.push(desired);
        }
      }

      await tx.material.update({
        where: { id },
        data: {
          ...prepared!.payload,
          ...(questionsChanged ? { quizVersion: { increment: 1 } } : {}),
        },
      });

      if (removedQuestionIds.length > 0) {
        await tx.quizQuestion.deleteMany({
          where: { id: { in: removedQuestionIds } },
        });
      }
      for (const question of questionsToUpdate) {
        if (!question.id) {
          continue;
        }
        await tx.quizQuestion.update({
          where: { id: question.id },
          data: {
            questionText: question.questionText,
            options: question.options,
            correctIndex: question.correctIndex,
            explanation: question.explanation,
            order: question.order,
          },
        });
      }
      if (questionsToCreate.length > 0) {
        await tx.quizQuestion.createMany({
          data: questionsToCreate.map((question) => ({
            materialId: id,
            questionText: question.questionText,
            options: question.options,
            correctIndex: question.correctIndex,
            explanation: question.explanation,
            order: question.order,
          })),
        });
      }

      if (questionsChanged) {
        const now = new Date();
        await tx.quizSession.updateMany({
          where: { materialId: id, status: "IN_PROGRESS" },
          data: {
            status: "EXPIRED",
            submittedAt: now,
            activeKey: null,
          },
        });
        await tx.quizSession.updateMany({
          where: {
            materialId: id,
            status: { not: "IN_PROGRESS" },
            activeKey: { not: null },
          },
          data: { activeKey: null },
        });
      }

      const stalePaths = await syncArticleMediaReferences(
        tx,
        id,
        prepared!.articleMediaReferences,
        admin.id,
      );
      await recalculateCourseEnrollments(tx, existing.chapter.course.id);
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
    }, {
      timeout: 20_000,
      maxWait: 5_000,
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
      const material = await tx.material.findUnique({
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
      await recalculateCourseEnrollments(tx, material.chapter.course.id);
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
    }, {
      timeout: 20_000,
      maxWait: 5_000,
    });

    await cleanupUnreferencedFiles(files);
    return NextResponse.json({
      message: "Materi berhasil dihapus.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menghapus materi.");
  }
}
