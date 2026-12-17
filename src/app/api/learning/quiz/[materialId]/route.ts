import type { Prisma } from "@/generated/prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiSession } from "../../_lib/auth";
import { ApiError, apiErrorResponse, readJsonBody } from "../../_lib/errors";
import {
  assertMaterialAccessible,
  completeMaterial,
  shuffleArray,
} from "../../_lib/learning";
import type { QuizReviewItem, QuizSubmitResult } from "@/components/player/types";

const submitSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1, "Soal tidak valid"),
        selectedOption: z.string().max(2000, "Jawaban terlalu panjang"),
      }),
    )
    .max(200, "Jumlah jawaban terlalu banyak"),
});

function parseOptions(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

async function loadQuizQuestions(materialId: string) {
  return prisma.quizQuestion.findMany({
    where: { materialId },
    orderBy: { order: "asc" },
    select: {
      id: true,
      questionText: true,
      options: true,
      correctIndex: true,
      explanation: true,
      order: true,
    },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ materialId: string }> },
) {
  try {
    const user = await requireApiSession();
    const { materialId } = await context.params;
    if (!materialId) {
      throw new ApiError("Materi tidak ditemukan", 404);
    }

    const access = await assertMaterialAccessible(user.id, materialId);
    if (access.material.type !== "QUIZ") {
      throw new ApiError("Materi ini bukan kuis", 400);
    }

    const questions = await loadQuizQuestions(materialId);
    const shuffledQuestions = shuffleArray(questions);

    const payloadQuestions = shuffledQuestions.map((question) => {
      const options = parseOptions(question.options);
      return {
        id: question.id,
        questionText: question.questionText,
        options: shuffleArray(options),
      };
    });

    return NextResponse.json({
      materialId,
      title: access.material.title,
      totalQuestions: payloadQuestions.length,
      questions: payloadQuestions,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ materialId: string }> },
) {
  try {
    const user = await requireApiSession();
    const { materialId } = await context.params;
    if (!materialId) {
      throw new ApiError("Materi tidak ditemukan", 404);
    }

    const body = await readJsonBody(request);
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Jawaban tidak valid",
        },
        { status: 400 },
      );
    }

    const access = await assertMaterialAccessible(user.id, materialId);
    if (access.material.type !== "QUIZ") {
      throw new ApiError("Materi ini bukan kuis", 400);
    }

    const questions = await loadQuizQuestions(materialId);
    if (questions.length === 0) {
      throw new ApiError("Kuis ini belum memiliki soal", 400);
    }

    const questionById = new Map(questions.map((question) => [question.id, question]));
    const answerMap = new Map<string, string>();
    const orderedQuestionIds: string[] = [];

    for (const answer of parsed.data.answers) {
      if (!questionById.has(answer.questionId)) {
        continue;
      }
      if (!answerMap.has(answer.questionId)) {
        answerMap.set(answer.questionId, answer.selectedOption);
        orderedQuestionIds.push(answer.questionId);
      }
    }
    for (const question of questions) {
      if (!orderedQuestionIds.includes(question.id)) {
        orderedQuestionIds.push(question.id);
      }
    }

    let correctCount = 0;
    const review: QuizReviewItem[] = [];
    const storedAnswers: Array<{
      questionId: string;
      questionText: string;
      selectedOption: string | null;
      correctOption: string;
      isCorrect: boolean;
    }> = [];

    for (const questionId of orderedQuestionIds) {
      const question = questionById.get(questionId);
      if (!question) {
        continue;
      }
      const options = parseOptions(question.options);
      const correctOption =
        question.correctIndex >= 0 && question.correctIndex < options.length
          ? options[question.correctIndex]
          : "";
      const rawSelected = answerMap.get(question.id);
      const selectedOption =
        typeof rawSelected === "string" && rawSelected.length > 0
          ? rawSelected
          : null;
      const isCorrect =
        selectedOption !== null &&
        correctOption.length > 0 &&
        selectedOption === correctOption;

      if (isCorrect) {
        correctCount += 1;
      }

      const reviewItem: QuizReviewItem = {
        questionId: question.id,
        questionText: question.questionText,
        selectedOption,
        correctOption,
        isCorrect,
        explanation: question.explanation,
      };
      review.push(reviewItem);
      storedAnswers.push({
        questionId: question.id,
        questionText: question.questionText,
        selectedOption,
        correctOption,
        isCorrect,
      });
    }

    const totalQuestions = questions.length;
    const scorePercent = Math.round((correctCount / totalQuestions) * 100);
    const passed = scorePercent >= 80;

    const attempt = await prisma.quizAttempt.create({
      data: {
        userId: user.id,
        materialId,
        scorePercent,
        passed,
        answers: storedAnswers as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    if (passed) {
      const completion = await completeMaterial(user.id, materialId, {
        allowQuiz: true,
      });

      const result: QuizSubmitResult = {
        attemptId: attempt.id,
        scorePercent,
        passed: true,
        correctCount,
        totalQuestions,
        review,
        progressPercent: completion.progressPercent,
        completedMaterials: completion.completedMaterials,
        totalMaterials: completion.totalMaterials,
        certificate: completion.certificate,
        certificateWarning: completion.certificateWarning,
      };
      return NextResponse.json(result);
    }

    const [totalMaterials, completedMaterials] = await Promise.all([
      prisma.material.count({
        where: {
          chapter: {
            courseId: access.material.courseId,
          },
        },
      }),
      prisma.materialProgress.count({
        where: {
          enrollmentId: access.enrollment.id,
          isCompleted: true,
          material: {
            chapter: {
              courseId: access.material.courseId,
            },
          },
        },
      }),
    ]);

    const result: QuizSubmitResult = {
      attemptId: attempt.id,
      scorePercent,
      passed: false,
      correctCount,
      totalQuestions,
      review: [],
      progressPercent:
        totalMaterials > 0
          ? Math.min(
              100,
              Math.round((completedMaterials / totalMaterials) * 100),
            )
          : 0,
      completedMaterials,
      totalMaterials,
      certificate: null,
      certificateWarning: null,
    };

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
