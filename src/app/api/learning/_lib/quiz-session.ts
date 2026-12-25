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
import { ApiError, isUniqueConstraintError } from "./errors";
import {
  completeMaterialProgressInTransaction,
  REQUIRED_MATERIAL_WHERE,
  resolveCompletionCertificate,
  shuffleArray,
  type MaterialCompletionProgress,
} from "./learning";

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

export interface QuizQuestionSnapshotItem {
  questionId: string;
  questionText: string;
  options: string[];
  correctOption: string;
  explanation: string | null;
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

const QUIZ_SESSION_SELECT = {
  id: true,
  userId: true,
  materialId: true,
  startedAt: true,
  expiresAt: true,
  quizVersion: true,
  questionOrder: true,
  questionSnapshot: true,
  activeKey: true,
  submittedAt: true,
  status: true,
} satisfies Prisma.QuizSessionSelect;

export type QuizSessionRecord = Prisma.QuizSessionGetPayload<{
  select: typeof QUIZ_SESSION_SELECT;
}>;

const QUIZ_TX_OPTIONS = {
  timeout: 15_000,
  maxWait: 5_000,
} as const;

function buildQuizActiveKey(userId: string, materialId: string) {
  return `${userId}:${materialId}`;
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

function readQuestionSnapshot(value: unknown): QuizQuestionSnapshotItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const items: QuizQuestionSnapshotItem[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    if (
      typeof record.questionId !== "string" ||
      !record.questionId ||
      typeof record.questionText !== "string" ||
      !Array.isArray(record.options) ||
      typeof record.correctOption !== "string"
    ) {
      continue;
    }
    const options = record.options.filter(
      (item): item is string => typeof item === "string",
    );
    if (options.length === 0) {
      continue;
    }
    items.push({
      questionId: record.questionId,
      questionText: record.questionText,
      options,
      correctOption: record.correctOption,
      explanation:
        typeof record.explanation === "string" ? record.explanation : null,
    });
  }
  return items;
}

function buildQuestionSnapshot(
  questions: QuizQuestionRow[],
  questionOrder: StoredQuestionOrderItem[],
): QuizQuestionSnapshotItem[] {
  const questionById = new Map(
    questions.map((question) => [question.id, question]),
  );
  const snapshot: QuizQuestionSnapshotItem[] = [];
  const usedQuestionIds = new Set<string>();

  for (const item of questionOrder) {
    if (usedQuestionIds.has(item.questionId)) {
      continue;
    }
    const question = questionById.get(item.questionId);
    if (!question) {
      continue;
    }
    usedQuestionIds.add(question.id);
    const currentOptions = parseQuizOptions(question.options);
    const storedOptionsMatch =
      item.options.length === currentOptions.length &&
      item.options.every((option) => currentOptions.includes(option));
    const options = storedOptionsMatch
      ? [...item.options]
      : currentOptions;
    const correctOption =
      question.correctIndex >= 0 &&
      question.correctIndex < currentOptions.length
        ? currentOptions[question.correctIndex]
        : "";
    snapshot.push({
      questionId: question.id,
      questionText: question.questionText,
      options,
      correctOption,
      explanation: question.explanation,
    });
  }

  for (const question of questions) {
    if (usedQuestionIds.has(question.id)) {
      continue;
    }
    const options = parseQuizOptions(question.options);
    snapshot.push({
      questionId: question.id,
      questionText: question.questionText,
      options,
      correctOption:
        question.correctIndex >= 0 && question.correctIndex < options.length
          ? options[question.correctIndex]
          : "",
      explanation: question.explanation,
    });
  }

  return snapshot;
}

export function hydrateSessionQuestions(
  questionOrder: unknown,
  questions: QuizQuestionRow[],
  questionSnapshot?: unknown,
): QuizQuestionPayload[] {
  const snapshot = readQuestionSnapshot(questionSnapshot);
  if (snapshot.length > 0) {
    return snapshot.map((item) => ({
      id: item.questionId,
      questionText: item.questionText,
      options: [...item.options],
    }));
  }

  const questionById = new Map(
    questions.map((question) => [question.id, question]),
  );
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
    questionSnapshot?: unknown;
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
    questions: hydrateSessionQuestions(
      session.questionOrder,
      questions,
      session.questionSnapshot,
    ),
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
): Promise<QuizSessionRecord | null> {
  return prisma.quizSession.findFirst({
    where: { userId, materialId, status: "IN_PROGRESS" },
    orderBy: { startedAt: "desc" },
    select: QUIZ_SESSION_SELECT,
  });
}

export async function findQuizSessionById(
  sessionId: string,
): Promise<QuizSessionRecord | null> {
  return prisma.quizSession.findUnique({
    where: { id: sessionId },
    select: QUIZ_SESSION_SELECT,
  });
}

export async function invalidateQuizSession(sessionId: string) {
  await prisma.quizSession.updateMany({
    where: { id: sessionId, status: "IN_PROGRESS" },
    data: {
      status: "EXPIRED",
      submittedAt: new Date(),
      activeKey: null,
    },
  });
}

export async function createQuizSession(
  userId: string,
  materialId: string,
): Promise<QuizSessionRecord> {
  const now = new Date();
  const activeKey = buildQuizActiveKey(userId, materialId);

  try {
    return await prisma.$transaction(
      async (tx) => {
        const lockedMaterials = await tx.$queryRaw<
          Array<{ id: string; quizVersion: number }>
        >`
          SELECT id, "quizVersion" FROM "material"
          WHERE id = ${materialId} FOR UPDATE
        `;
        const material = lockedMaterials[0];
        if (!material) {
          throw new ApiError("Materi tidak ditemukan", 404);
        }

        const questions = await tx.quizQuestion.findMany({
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
        if (questions.length === 0) {
          throw new ApiError("Kuis ini belum memiliki soal", 400);
        }

        const durationSeconds = getQuizDurationSeconds(questions.length);
        const questionOrder = shuffleQuizQuestionOrder(questions);
        const questionSnapshot = buildQuestionSnapshot(questions, questionOrder);

        await tx.quizSession.updateMany({
          where: {
            activeKey,
            status: { not: "IN_PROGRESS" },
          },
          data: { activeKey: null },
        });
        await tx.quizSession.updateMany({
          where: { userId, materialId, status: "IN_PROGRESS" },
          data: {
            status: "EXPIRED",
            submittedAt: now,
            activeKey: null,
          },
        });

        return tx.quizSession.create({
          data: {
            userId,
            materialId,
            startedAt: now,
            expiresAt: new Date(now.getTime() + durationSeconds * 1000),
            quizVersion: material.quizVersion,
            questionOrder: questionOrder as unknown as Prisma.InputJsonValue,
            questionSnapshot:
              questionSnapshot as unknown as Prisma.InputJsonValue,
            activeKey,
            status: "IN_PROGRESS",
          },
          select: QUIZ_SESSION_SELECT,
        });
      },
      QUIZ_TX_OPTIONS,
    );
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const existing = await prisma.quizSession.findUnique({
        where: { activeKey },
        select: QUIZ_SESSION_SELECT,
      });
      if (
        existing &&
        existing.userId === userId &&
        existing.materialId === materialId &&
        existing.status === "IN_PROGRESS"
      ) {
        return existing;
      }
    }
    throw error;
  }
}
function evaluateSnapshot(
  snapshot: QuizQuestionSnapshotItem[],
  answerMap: Map<string, string>,
): QuizEvaluation {
  let correctCount = 0;
  const review: QuizReviewItem[] = [];
  const storedAnswers: StoredQuizAnswer[] = [];

  for (const question of snapshot) {
    const rawSelected = answerMap.get(question.questionId);
    const selectedOption =
      typeof rawSelected === "string" && rawSelected.length > 0
        ? rawSelected
        : null;
    const isCorrect =
      selectedOption !== null &&
      question.correctOption.length > 0 &&
      selectedOption === question.correctOption;

    if (isCorrect) {
      correctCount += 1;
    }

    review.push({
      questionId: question.questionId,
      questionText: question.questionText,
      selectedOption,
      correctOption: question.correctOption,
      isCorrect,
      explanation: question.explanation,
    });
    storedAnswers.push({
      questionId: question.questionId,
      questionText: question.questionText,
      selectedOption,
      correctOption: question.correctOption,
      isCorrect,
    });
  }

  const totalQuestions = snapshot.length;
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

function evaluateLegacyQuestions(
  questions: QuizQuestionRow[],
  questionOrder: unknown,
  answerMap: Map<string, string>,
): QuizEvaluation {
  const questionById = new Map(
    questions.map((question) => [question.id, question]),
  );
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

function evaluateQuiz(
  questions: QuizQuestionRow[],
  questionOrder: unknown,
  questionSnapshot: unknown,
  answerMap: Map<string, string>,
): QuizEvaluation {
  const snapshot = readQuestionSnapshot(questionSnapshot);
  if (snapshot.length > 0) {
    return evaluateSnapshot(snapshot, answerMap);
  }
  return evaluateLegacyQuestions(questions, questionOrder, answerMap);
}

interface PersistedAttemptOutcome {
  kind: "created";
  attemptId: string;
  courseId: string;
  enrollmentId: string;
  progress: MaterialCompletionProgress;
}

type PersistAttemptResult =
  | PersistedAttemptOutcome
  | { kind: "conflict" };

async function persistAttemptAndCompletion(input: {
  session: {
    id: string;
    userId: string;
    materialId: string;
    quizVersion: number;
  };
  evaluation: QuizEvaluation;
  nextStatus: "SUBMITTED" | "EXPIRED";
  submittedAt: Date;
}): Promise<PersistAttemptResult> {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.quizSession.updateMany({
      where: { id: input.session.id, status: "IN_PROGRESS" },
      data: {
        status: input.nextStatus,
        submittedAt: input.submittedAt,
        activeKey: null,
      },
    });
    if (updated.count === 0) {
      return { kind: "conflict" as const };
    }

    const attempt = await tx.quizAttempt.create({
      data: {
        userId: input.session.userId,
        materialId: input.session.materialId,
        quizVersion: input.session.quizVersion,
        scorePercent: input.evaluation.scorePercent,
        passed: input.evaluation.passed,
        answers: input.evaluation
          .storedAnswers as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    const material = await tx.material.findUnique({
      where: { id: input.session.materialId },
      select: {
        chapter: {
          select: {
            courseId: true,
          },
        },
      },
    });
    if (!material) {
      throw new ApiError("Materi tidak ditemukan", 404);
    }
    const courseId = material.chapter.courseId;
    const enrollment = await tx.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: input.session.userId,
          courseId,
        },
      },
      select: { id: true, status: true },
    });
    if (!enrollment || enrollment.status !== "ACTIVE") {
      throw new ApiError(
        "Kamu tidak memiliki akses aktif ke kelas ini",
        403,
      );
    }

    const progress = await completeMaterialProgressInTransaction(
      tx,
      enrollment.id,
      input.session.materialId,
    );

    return {
      kind: "created" as const,
      attemptId: attempt.id,
      courseId,
      enrollmentId: enrollment.id,
      progress,
    };
  }, QUIZ_TX_OPTIONS);
}

function buildSubmitResult(input: {
  attemptId: string;
  evaluation: QuizEvaluation;
  isTimedOut: boolean;
  progress: MaterialCompletionProgress;
  certificate: QuizSubmitResult["certificate"];
  certificateWarning: string | null;
}): QuizSubmitResult {
  return {
    attemptId: input.attemptId,
    scorePercent: input.evaluation.scorePercent,
    passed: input.evaluation.passed,
    correctCount: input.evaluation.correctCount,
    totalQuestions: input.evaluation.totalQuestions,
    isTimedOut: input.isTimedOut,
    review: input.evaluation.passed ? input.evaluation.review : [],
    progressPercent: input.progress.progressPercent,
    completedMaterials: input.progress.completedMaterials,
    totalMaterials: input.progress.totalMaterials,
    certificate: input.certificate,
    certificateWarning: input.certificateWarning,
  };
}

function readStoredAnswers(value: unknown): StoredQuizAnswer[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const answers: StoredQuizAnswer[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    if (
      typeof record.questionId !== "string" ||
      typeof record.questionText !== "string" ||
      typeof record.correctOption !== "string" ||
      typeof record.isCorrect !== "boolean"
    ) {
      continue;
    }
    answers.push({
      questionId: record.questionId,
      questionText: record.questionText,
      selectedOption:
        typeof record.selectedOption === "string"
          ? record.selectedOption
          : null,
      correctOption: record.correctOption,
      isCorrect: record.isCorrect,
    });
  }
  return answers;
}

export async function recoverQuizSessionResult(
  session: QuizSessionRecord,
): Promise<QuizSubmitResult | null> {
  if (session.status === "IN_PROGRESS") {
    return null;
  }

  const createdAtFilter: Prisma.DateTimeFilter = {
    gte: session.startedAt,
  };
  if (session.submittedAt) {
    createdAtFilter.lte = new Date(session.submittedAt.getTime() + 5_000);
  }

  const attempt = await prisma.quizAttempt.findFirst({
    where: {
      userId: session.userId,
      materialId: session.materialId,
      quizVersion: session.quizVersion,
      createdAt: createdAtFilter,
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      scorePercent: true,
      passed: true,
      answers: true,
    },
  });
  if (!attempt) {
    return null;
  }

  const material = await prisma.material.findUnique({
    where: { id: session.materialId },
    select: {
      chapter: {
        select: {
          courseId: true,
        },
      },
    },
  });
  if (!material) {
    return null;
  }
  const courseId = material.chapter.courseId;

  const storedAnswers = readStoredAnswers(attempt.answers);
  const snapshotById = new Map(
    readQuestionSnapshot(session.questionSnapshot).map((item) => [
      item.questionId,
      item,
    ]),
  );
  const review: QuizReviewItem[] = attempt.passed
    ? storedAnswers.map((answer) => ({
        questionId: answer.questionId,
        questionText: answer.questionText,
        selectedOption: answer.selectedOption,
        correctOption: answer.correctOption,
        isCorrect: answer.isCorrect,
        explanation:
          snapshotById.get(answer.questionId)?.explanation ?? null,
      }))
    : [];

  const totalMaterials = await prisma.material.count({
    where: {
      chapter: {
        courseId,
      },
      ...REQUIRED_MATERIAL_WHERE,
    },
  });
  const enrollment = await prisma.enrollment.findUnique({
    where: {
      userId_courseId: {
        userId: session.userId,
        courseId,
      },
    },
    select: { id: true },
  });
  const completedMaterials = enrollment
    ? await prisma.materialProgress.count({
        where: {
          enrollmentId: enrollment.id,
          isCompleted: true,
          material: {
            chapter: {
              courseId,
            },
            ...REQUIRED_MATERIAL_WHERE,
          },
        },
      })
    : 0;
  const progressPercent =
    totalMaterials > 0
      ? Math.min(
          100,
          Math.round((completedMaterials / totalMaterials) * 100),
        )
      : 0;
  const certificate = await prisma.certificate.findFirst({
    where: {
      userId: session.userId,
      courseId,
      revokedAt: null,
    },
    orderBy: { issuedAt: "desc" },
    select: {
      certificateCode: true,
      pdfPath: true,
    },
  });

  return {
    attemptId: attempt.id,
    scorePercent: attempt.scorePercent,
    passed: attempt.passed,
    correctCount: storedAnswers.filter((answer) => answer.isCorrect).length,
    totalQuestions: storedAnswers.length,
    isTimedOut: session.status === "EXPIRED",
    review,
    progressPercent,
    completedMaterials,
    totalMaterials,
    certificate: certificate
      ? {
          certificateCode: certificate.certificateCode,
          pdfPath: certificate.pdfPath,
        }
      : null,
    certificateWarning: null,
  };
}

export async function submitQuizSessionAttempt(input: {
  session: {
    id: string;
    userId: string;
    materialId: string;
    quizVersion: number;
    expiresAt: Date;
    questionOrder: unknown;
    questionSnapshot?: unknown;
  };
  questions: QuizQuestionRow[];
  answerMap: Map<string, string>;
  now: Date;
  isTimedOut: boolean;
}): Promise<QuizSubmitResult> {
  const evaluation = evaluateQuiz(
    input.questions,
    input.session.questionOrder,
    input.session.questionSnapshot,
    input.answerMap,
  );
  const nextStatus = input.isTimedOut ? "EXPIRED" : "SUBMITTED";

  const outcome = await persistAttemptAndCompletion({
    session: input.session,
    evaluation,
    nextStatus,
    submittedAt: input.now,
  });

  if (outcome.kind === "conflict") {
    const current = await findQuizSessionById(input.session.id);
    if (current && current.status !== "IN_PROGRESS") {
      const recovered = await recoverQuizSessionResult(current);
      if (recovered) {
        return recovered;
      }
    }
    throw new ApiError(
      "Sesi kuis sudah berakhir. Mulai ulang kuis untuk mencoba lagi.",
      409,
    );
  }

  const certificateOutcome = await resolveCompletionCertificate({
    userId: input.session.userId,
    courseId: outcome.courseId,
    enrollmentId: outcome.enrollmentId,
    progressPercent: outcome.progress.progressPercent,
  });

  return buildSubmitResult({
    attemptId: outcome.attemptId,
    evaluation,
    isTimedOut: input.isTimedOut,
    progress: outcome.progress,
    certificate: certificateOutcome.certificate,
    certificateWarning: certificateOutcome.certificateWarning,
  });
}

export async function expireQuizSession(
  session: {
    id: string;
    userId: string;
    materialId: string;
    quizVersion: number;
    expiresAt: Date;
    questionOrder: unknown;
    questionSnapshot?: unknown;
  },
  questions: QuizQuestionRow[],
): Promise<QuizSubmitResult | null> {
  const evaluation = evaluateQuiz(
    questions,
    session.questionOrder,
    session.questionSnapshot,
    new Map<string, string>(),
  );

  const outcome = await persistAttemptAndCompletion({
    session,
    evaluation,
    nextStatus: "EXPIRED",
    submittedAt: new Date(),
  });

  if (outcome.kind === "conflict") {
    return null;
  }

  const certificateOutcome = await resolveCompletionCertificate({
    userId: session.userId,
    courseId: outcome.courseId,
    enrollmentId: outcome.enrollmentId,
    progressPercent: outcome.progress.progressPercent,
  });

  return buildSubmitResult({
    attemptId: outcome.attemptId,
    evaluation,
    isTimedOut: true,
    progress: outcome.progress,
    certificate: certificateOutcome.certificate,
    certificateWarning: certificateOutcome.certificateWarning,
  });
}
