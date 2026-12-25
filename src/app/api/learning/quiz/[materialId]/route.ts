import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "../../_lib/auth";
import { ApiError, apiErrorResponse, readJsonBody } from "../../_lib/errors";
import { assertMaterialAccessible } from "../../_lib/learning";
import {
  buildQuizSessionPayload,
  findActiveQuizSession,
  findQuizSessionById,
  invalidateQuizSession,
  isSessionPastGrace,
  loadQuizQuestions,
  recoverQuizSessionResult,
  submitQuizSessionAttempt,
} from "../../_lib/quiz-session";
import {
  getQuizDurationSeconds,
  QUIZ_SECONDS_PER_QUESTION,
} from "@/lib/quiz-config";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import type { QuizSessionPayload } from "@/components/player/types";

const submitSchema = z.object({
  sessionId: z.string().min(1, "Sesi kuis tidak valid").optional(),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1, "Soal tidak valid"),
        selectedOption: z.string().max(2000, "Jawaban terlalu panjang"),
      }),
    )
    .max(200, "Jumlah jawaban terlalu banyak"),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ materialId: string }> },
) {
  try {
    const user = await requireApiSession();
    const rate = checkRateLimit({
      key: `learning-quiz-get:${user.id}:${getClientIp(request)}`,
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const { materialId } = await context.params;
    if (!materialId) {
      throw new ApiError("Materi tidak ditemukan", 404);
    }

    const access = await assertMaterialAccessible(user.id, materialId);
    if (access.material.type !== "QUIZ") {
      throw new ApiError("Materi ini bukan kuis", 400);
    }

    const questions = await loadQuizQuestions(materialId);
    const now = new Date();
    const activeSession = await findActiveQuizSession(user.id, materialId);

    let sessionPayload: QuizSessionPayload | null = null;
    if (
      activeSession &&
      activeSession.quizVersion === access.material.quizVersion
    ) {
      sessionPayload = buildQuizSessionPayload(activeSession, questions, now);
    }

    const activeDurationSeconds =
      activeSession && sessionPayload
        ? Math.round(
            (activeSession.expiresAt.getTime() -
              activeSession.startedAt.getTime()) /
              1000,
          )
        : getQuizDurationSeconds(questions.length);
    const totalQuestions = sessionPayload
      ? sessionPayload.questions.length
      : questions.length;

    return NextResponse.json({
      materialId,
      title: access.material.title,
      totalQuestions,
      durationSeconds: activeDurationSeconds,
      secondsPerQuestion: QUIZ_SECONDS_PER_QUESTION,
      session: sessionPayload,
      result: null,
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
    const rate = checkRateLimit({
      key: `learning-quiz-submit:${user.id}:${getClientIp(request)}`,
      limit: 60,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const { materialId } = await context.params;
    if (!materialId) {
      throw new ApiError("Materi tidak ditemukan", 404);
    }

    const body = await readJsonBody(request);
    const parsed = submitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Jawaban tidak valid",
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

    const session = await findActiveQuizSession(user.id, materialId);
    if (!session) {
      if (parsed.data.sessionId) {
        const previousSession = await findQuizSessionById(
          parsed.data.sessionId,
        );
        if (
          previousSession &&
          previousSession.userId === user.id &&
          previousSession.materialId === materialId &&
          previousSession.status !== "IN_PROGRESS"
        ) {
          const recovered = await recoverQuizSessionResult(previousSession);
          if (recovered) {
            return NextResponse.json(recovered);
          }
        }
      }
      throw new ApiError(
        "Sesi kuis tidak aktif atau sudah berakhir. Mulai ulang kuis untuk mencoba lagi.",
        409,
      );
    }
    if (parsed.data.sessionId && parsed.data.sessionId !== session.id) {
      throw new ApiError(
        "Sesi kuis sudah tidak berlaku. Muat ulang halaman lalu coba lagi.",
        409,
      );
    }
    if (session.quizVersion !== access.material.quizVersion) {
      await invalidateQuizSession(session.id);
      throw new ApiError(
        "Soal kuis telah diperbarui. Mulai ulang kuis untuk mencoba lagi.",
        409,
      );
    }

    const now = new Date();
    const pastGrace = isSessionPastGrace(session.expiresAt, now);
    const answerMap = new Map<string, string>();

    if (!pastGrace) {
      const questionIds = new Set(questions.map((question) => question.id));
      for (const answer of parsed.data.answers) {
        if (!questionIds.has(answer.questionId) || answerMap.has(answer.questionId)) {
          continue;
        }
        answerMap.set(answer.questionId, answer.selectedOption);
      }
    }

    const isTimedOut = pastGrace || now.getTime() > session.expiresAt.getTime();
    const result = await submitQuizSessionAttempt({
      session,
      questions,
      answerMap: pastGrace ? new Map<string, string>() : answerMap,
      now,
      isTimedOut,
    });

    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}
