import { NextResponse } from "next/server";
import { requireApiSession } from "../../../_lib/auth";
import { ApiError, apiErrorResponse } from "../../../_lib/errors";
import { assertMaterialAccessible } from "../../../_lib/learning";
import {
  buildQuizSessionPayload,
  createQuizSession,
  expireQuizSession,
  findActiveQuizSession,
  invalidateQuizSession,
  isSessionPastGrace,
  loadQuizQuestions,
} from "../../../_lib/quiz-session";
import { QUIZ_SECONDS_PER_QUESTION } from "@/lib/quiz-config";
import { requireSameOrigin } from "@/lib/security/http";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ materialId: string }> },
) {
  try {
    const originError = requireSameOrigin(request);
    if (originError) {
      return originError;
    }

    const user = await requireApiSession();
    const rate = checkRateLimit({
      key: `learning-quiz-start:${user.id}:${getClientIp(request)}`,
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

    const access = await assertMaterialAccessible(user.id, materialId);
    if (access.material.type !== "QUIZ") {
      throw new ApiError("Materi ini bukan kuis", 400);
    }

    const questions = await loadQuizQuestions(materialId);
    if (questions.length === 0) {
      throw new ApiError("Kuis ini belum memiliki soal", 400);
    }

    const now = new Date();
    const activeSession = await findActiveQuizSession(user.id, materialId);

    if (activeSession) {
      if (activeSession.quizVersion !== access.material.quizVersion) {
        await invalidateQuizSession(activeSession.id);
      } else if (!isSessionPastGrace(activeSession.expiresAt, now)) {
        const sessionPayload = buildQuizSessionPayload(
          activeSession,
          questions,
          now,
        );
        return NextResponse.json({
          materialId,
          title: access.material.title,
          totalQuestions: sessionPayload.questions.length,
          durationSeconds: Math.round(
            (activeSession.expiresAt.getTime() -
              activeSession.startedAt.getTime()) /
              1000,
          ),
          secondsPerQuestion: QUIZ_SECONDS_PER_QUESTION,
          session: sessionPayload,
        });
      } else {
        await expireQuizSession(activeSession, questions);
      }
    }

    const createdSession = await createQuizSession(user.id, materialId);
    const sessionPayload = buildQuizSessionPayload(
      createdSession,
      questions,
      new Date(),
    );

    return NextResponse.json({
      materialId,
      title: access.material.title,
      totalQuestions: sessionPayload.questions.length,
      durationSeconds: Math.round(
        (createdSession.expiresAt.getTime() -
          createdSession.startedAt.getTime()) /
          1000,
      ),
      secondsPerQuestion: QUIZ_SECONDS_PER_QUESTION,
      session: sessionPayload,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
