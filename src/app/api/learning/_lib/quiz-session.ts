import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { isQuizScorePassing } from "@/lib/learning-rules";
import {
  getQuizDurationSeconds,
  QUIZ_SUBMIT_GRACE_SECONDS,
} from "@/lib/quiz-config";
import type {
  QuizQuestionPayload,
  QuizReviewItem,
  QuizSessionPayload,
  QuizSubmitResult,
} from "@/components/player/types";
import { ApiError } from "./errors";
import { completeMaterial, shuffleArray } from "./learning";

export interface QuizQuestionRow {
  id: string;
  questionText: string;
  options: unknown;
  correctIndex: number;
  explanation: string | null;
  order: number;
}

interface StoredQuestionOrderItem {
  questionId: string;
  options: string[];
}

interface StoredQuizAnswer {
  questionId: string;
  questionText: string;
  selectedOption: string | null;
  correctOption: string;
  isCorrect: boolean;
}

interface QuizEvaluation {
  correctCount: number;
  totalQuestions: number;
  scorePercent: number;
  passed: boolean;
  review: QuizReviewItem[];
  storedAnswers: StoredQuizAnswer[];
}

export function parseQuizOptions(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

export async function loadQuizQuestions(
  materialId: string,
): Promise<QuizQuestionRow[]> {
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

export function shuffleQuizQuestionOrder(
  questions: QuizQuestionRow[],
): StoredQuestionOrderItem[] {
  return shuffleArray(questions).map((question) => ({
    questionId: question.id,
    options: shuffleArray(parseQuizOptions(question.options)),
  }));
}

function readStoredQuestionOrder(value: unknown): StoredQuestionOrderItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const items: StoredQuestionOrderItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    const questionId =
      typeof record.questionId === "string" ? record.questionId : null;
    if (!questionId) {
      continue;
    }
    const options = Array.isArray(record.options)
      ? record.options.filter((item): item is string => typeof item === "string")
      : [];
    items.push({ questionId, options });
  }
  return items;
}

export function hydrateSessionQuestions(
  questionOrder: unknown,
  questions: QuizQuestionRow[],
): QuizQuestionPayload[] {
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const storedOrder = readStoredQuestionOrder(questionOrder);
  const hydrated: QuizQuestionPayload[] = [];

  for (const item of storedOrder) {
    const question = questionById.get(item.questionId);
    if (!question) {
      continue;
    }
    const currentOptions = parseQuizOptions(question.options);
    const storedOptionsMatch =
      item.options.length > 0 &&
      item.options.length === currentOptions.length &&
      item.options.every((option) => currentOptions.includes(option));
    hydrated.push({
      id: question.id,
      questionText: question.questionText,
      options: storedOptionsMatch ? item.options : currentOptions,
    });
  }

  if (hydrated.length > 0) {
    return hydrated;
  }

  return questions.map((question) => ({
    id: question.id,
    questionText: question.questionText,
    options: parseQuizOptions(question.options),
  }));
}

export function buildQuizSessionPayload(
  session: {
    id: string;
    startedAt: Date;
    expiresAt: Date;
    questionOrder: unknown;
  },
  questions: QuizQuestionRow[],
  now: Date = new Date(),
): QuizSessionPayload {
  const remainingMs = session.expiresAt.getTime() - now.getTime();
  return {
    id: session.id,
    startedAt: session.startedAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    serverNow: now.toISOString(),
    remainingSeconds: Math.max(0, Math.ceil(remainingMs / 1000)),
    questions: hydrateSessionQuestions(session.questionOrder, questions),
  };
}

export function isSessionPastGrace(expiresAt: Date, now: Date = new Date()) {
  return (
    now.getTime() > expiresAt.getTime() + QUIZ_SUBMIT_GRACE_SECONDS * 1000
  );
}

export async function findActiveQuizSession(
  userId: string,
  materialId: string,
) {
  return prisma.quizSession.findFirst({
    where: { userId, materialId, status: "IN_PROGRESS" },
    orderBy: { startedAt: "desc" },
    select: {
      id: true,
      userId: true,
      materialId: true,
      startedAt: true,
      expiresAt: true,
      questionOrder: true,
      submittedAt: true,
      status: true,
    },
  });
}

export async function createQuizSession(
  userId: string,
  materialId: string,
  questions: QuizQuestionRow[],
) {
  const now = new Date();
  const durationSeconds = getQuizDurationSeconds(questions.length);
  const questionOrder = shuffleQuizQuestionOrder(questions);

  await prisma.quizSession.updateMany({
    where: { userId, materialId, status: "IN_PROGRESS" },
    data: { status: "EXPIRED", submittedAt: now },
  });

  return prisma.quizSession.create({
    data: {
      userId,
      materialId,
      startedAt: now,
      expiresAt: new Date(now.getTime() + durationSeconds * 1000),
      questionOrder: questionOrder as unknown as Prisma.InputJsonValue,
      status: "IN_PROGRESS",
    },
    select: {
      id: true,
      startedAt: true,
      expiresAt: true,
      questionOrder: true,
    },
  });
}

function evaluateQuiz(
  questions: QuizQuestionRow[],
  questionOrder: unknown,
  answerMap: Map<string, string>,
): QuizEvaluation {
  const questionById = new Map(questions.map((question) => [question.id, question]));
  const orderedQuestionIds: string[] = [];

  for (const item of readStoredQuestionOrder(questionOrder)) {
    if (
      questionById.has(item.questionId) &&
      !orderedQuestionIds.includes(item.questionId)
    ) {
      orderedQuestionIds.push(item.questionId);
    }
  }
  for (const question of questions) {
    if (!orderedQuestionIds.includes(question.id)) {
      orderedQuestionIds.push(question.id);
    }
  }

  let correctCount = 0;
  const review: QuizReviewItem[] = [];
  const storedAnswers: StoredQuizAnswer[] = [];

  for (const questionId of orderedQuestionIds) {
    const question = questionById.get(questionId);
    if (!question) {
      continue;
    }
    const options = parseQuizOptions(question.options);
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

    review.push({
      questionId: question.id,
      questionText: question.questionText,
      selectedOption,
      correctOption,
      isCorrect,
      explanation: question.explanation,
    });
    storedAnswers.push({
      questionId: question.id,
      questionText: question.questionText,
      selectedOption,
      correctOption,
      isCorrect,
    });
  }

  const totalQuestions = questions.length;
  const scorePercent =
    totalQuestions > 0
      ? Math.round((correctCount / totalQuestions) * 100)
      : 0;
  const passed = totalQuestions > 0 && isQuizScorePassing(scorePercent);

  return {
    correctCount,
    totalQuestions,
    scorePercent,
    passed,
    review,
    storedAnswers,
  };
}

async function buildSubmitResult(input: {
  attemptId: string;
  evaluation: QuizEvaluation;
  userId: string;
  materialId: string;
  isTimedOut: boolean;
}): Promise<QuizSubmitResult> {
  const completion = await completeMaterial(input.userId, input.materialId, {
    allowQuiz: true,
  });

  return {
    attemptId: input.attemptId,
    scorePercent: input.evaluation.scorePercent,
    passed: input.evaluation.passed,
    correctCount: input.evaluation.correctCount,
    totalQuestions: input.evaluation.totalQuestions,
    isTimedOut: input.isTimedOut,
    review: input.evaluation.passed ? input.evaluation.review : [],
    progressPercent: completion.progressPercent,
    completedMaterials: completion.completedMaterials,
    totalMaterials: completion.totalMaterials,
    certificate: completion.certificate,
    certificateWarning: completion.certificateWarning,
  };
}

export async function submitQuizSessionAttempt(input: {
  session: {
    id: string;
    userId: string;
    materialId: string;
    expiresAt: Date;
    questionOrder: unknown;
  };
  questions: QuizQuestionRow[];
  answerMap: Map<string, string>;
  now: Date;
  isTimedOut: boolean;
}): Promise<QuizSubmitResult> {
  const evaluation = evaluateQuiz(
    input.questions,
    input.session.questionOrder,
    input.answerMap,
  );
  const nextStatus = input.isTimedOut ? "EXPIRED" : "SUBMITTED";

  const attempt = await prisma.$transaction(async (tx) => {
    const updated = await tx.quizSession.updateMany({
      where: { id: input.session.id, status: "IN_PROGRESS" },
      data: { status: nextStatus, submittedAt: input.now },
    });
    if (updated.count === 0) {
      throw new ApiError(
        "Sesi kuis sudah berakhir. Mulai ulang kuis untuk mencoba lagi.",
        409,
      );
    }
    return tx.quizAttempt.create({
      data: {
        userId: input.session.userId,
        materialId: input.session.materialId,
        scorePercent: evaluation.scorePercent,
        passed: evaluation.passed,
        answers: evaluation.storedAnswers as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
  });

  return buildSubmitResult({
    attemptId: attempt.id,
    evaluation,
    userId: input.session.userId,
    materialId: input.session.materialId,
    isTimedOut: input.isTimedOut,
  });
}

export async function expireQuizSession(
  session: {
    id: string;
    userId: string;
    materialId: string;
    expiresAt: Date;
    questionOrder: unknown;
  },
  questions: QuizQuestionRow[],
): Promise<QuizSubmitResult | null> {
  const evaluation = evaluateQuiz(
    questions,
    session.questionOrder,
    new Map<string, string>(),
  );
  const now = new Date();

  const attempt = await prisma.$transaction(async (tx) => {
    const updated = await tx.quizSession.updateMany({
      where: { id: session.id, status: "IN_PROGRESS" },
      data: { status: "EXPIRED", submittedAt: now },
    });
    if (updated.count === 0) {
      return null;
    }
    return tx.quizAttempt.create({
      data: {
        userId: session.userId,
        materialId: session.materialId,
        scorePercent: evaluation.scorePercent,
        passed: evaluation.passed,
        answers: evaluation.storedAnswers as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
  });

  if (!attempt) {
    return null;
  }

  return buildSubmitResult({
    attemptId: attempt.id,
    evaluation,
    userId: session.userId,
    materialId: session.materialId,
    isTimedOut: true,
  });
}
