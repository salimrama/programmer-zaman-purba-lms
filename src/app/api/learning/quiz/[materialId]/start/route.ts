import { NextResponse } from "next/server";
import { requireApiSession } from "../../../_lib/auth";
import { ApiError, apiErrorResponse } from "../../../_lib/errors";
import { assertMaterialAccessible } from "../../../_lib/learning";
import {
  buildQuizSessionPayload,
  createQuizSession,
  expireQuizSession,
  findActiveQuizSession,
  isSessionPastGrace,
  loadQuizQuestions,
} from "../../../_lib/quiz-session";
import {
  getQuizDurationSeconds,
  QUIZ_SECONDS_PER_QUESTION,
} from "@/lib/quiz-config";

export async function POST(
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
    if (questions.length === 0) {
      throw new ApiError("Kuis ini belum memiliki soal", 400);
    }

    const now = new Date();
    const activeSession = await findActiveQuizSession(user.id, materialId);

    if (activeSession) {
      if (!isSessionPastGrace(activeSession.expiresAt, now)) {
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
      }

      await expireQuizSession(activeSession, questions);
    }

    const createdSession = await createQuizSession(
      user.id,
      materialId,
      questions,
    );
    const sessionPayload = buildQuizSessionPayload(
      createdSession,
      questions,
      new Date(),
    );

    return NextResponse.json({
      materialId,
      title: access.material.title,
      totalQuestions: sessionPayload.questions.length,
      durationSeconds: getQuizDurationSeconds(questions.length),
      secondsPerQuestion: QUIZ_SECONDS_PER_QUESTION,
      session: sessionPayload,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
