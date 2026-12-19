export type MaterialTypeValue = "VIDEO" | "ARTICLE" | "QUIZ" | "SLIDE";

export type CourseCardTheme = "CORAL" | "LIME" | "PURPLE";

export interface KelasSayaCardItem {
  enrollmentId: string;
  courseId: string;
  slug: string;
  title: string;
  category: string;
  level: string;
  theme: CourseCardTheme;
  totalMaterials: number;
  completedMaterials: number;
  progressPercent: number;
  isCompleted: boolean;
  lastActivityLabel: string;
  actionHref: string;
  actionLabel: string;
}

export interface OutlineMaterial {
  id: string;
  title: string;
  type: string;
  durationSeconds: number | null;
  quizQuestionCount: number;
  slidePageCount: number | null;
  isCompleted: boolean;
  isLocked: boolean;
}

export interface OutlineChapter {
  id: string;
  title: string;
  order: number;
  materials: OutlineMaterial[];
}

export interface ForumReplyItem {
  id: string;
  content: string;
  isAdminReply: boolean;
  createdAt: string;
  user: {
    id: string;
    name: string;
  };
}

export interface ForumThreadItem {
  id: string;
  content: string;
  likesCount: number;
  likedByMe: boolean;
  isAnsweredByAdmin: boolean;
  createdAt: string;
  user: {
    id: string;
    name: string;
  };
  replies: ForumReplyItem[];
}

export interface QuizQuestionPayload {
  id: string;
  questionText: string;
  options: string[];
}

export interface QuizSessionPayload {
  id: string;
  startedAt: string;
  expiresAt: string;
  serverNow: string;
  remainingSeconds: number;
  questions: QuizQuestionPayload[];
}

export interface QuizStateResponse {
  materialId: string;
  title: string;
  totalQuestions: number;
  durationSeconds: number;
  secondsPerQuestion: number;
  session: QuizSessionPayload | null;
  result?: QuizSubmitResult | null;
}

export interface QuizReviewItem {
  questionId: string;
  questionText: string;
  selectedOption: string | null;
  correctOption: string;
  isCorrect: boolean;
  explanation: string | null;
}

export interface QuizSubmitResult {
  attemptId: string;
  scorePercent: number;
  passed: boolean;
  correctCount: number;
  totalQuestions: number;
  isTimedOut: boolean;
  review: QuizReviewItem[];
  progressPercent: number;
  completedMaterials: number;
  totalMaterials: number;
  certificate: {
    certificateCode: string;
    pdfPath: string;
  } | null;
  certificateWarning: string | null;
}
