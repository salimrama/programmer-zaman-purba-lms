"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { QUIZ_PASSING_GRADE_PERCENT } from "@/lib/learning-rules";
import { cn } from "@/lib/utils";
import type {
  QuizQuestionPayload,
  QuizSubmitResult,
} from "./types";

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

export interface QuizPlayerProps {
  materialId: string;
  courseSlug: string;
  alreadyCompleted: boolean;
}

export function QuizPlayer({
  materialId,
  courseSlug,
  alreadyCompleted,
}: QuizPlayerProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizQuestionPayload[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<QuizSubmitResult | null>(null);

  const fetchQuizQuestions = useCallback(async () => {
    const response = await fetch(`/api/learning/quiz/${materialId}`, {
      method: "GET",
      cache: "no-store",
      credentials: "include",
    });
    const payload = (await response.json().catch(() => null)) as
      | {
          questions?: QuizQuestionPayload[];
          error?: string;
        }
      | null;

    if (!response.ok) {
      throw new Error(
        payload?.error ?? "Gagal memuat soal kuis. Coba lagi.",
      );
    }

    return Array.isArray(payload?.questions) ? payload.questions : [];
  }, [materialId]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const fetchedQuestions = await fetchQuizQuestions();
        if (!active) {
          return;
        }
        setQuestions(fetchedQuestions);
        setCurrentIndex(0);
        setAnswers({});
        setResult(null);
        setLoadError(null);
        setSubmitError(null);
      } catch (error) {
        if (!active) {
          return;
        }
        setQuestions([]);
        setLoadError(
          error instanceof Error
            ? error.message
            : "Gagal memuat soal kuis. Coba lagi.",
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void initialize();
    return () => {
      active = false;
    };
  }, [fetchQuizQuestions]);

  async function reloadQuiz() {
    setLoading(true);
    setLoadError(null);
    setSubmitError(null);
    try {
      const fetchedQuestions = await fetchQuizQuestions();
      setQuestions(fetchedQuestions);
      setCurrentIndex(0);
      setAnswers({});
      setResult(null);
    } catch (error) {
      setQuestions([]);
      setLoadError(
        error instanceof Error
          ? error.message
          : "Gagal memuat soal kuis. Coba lagi.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit() {
    if (submitting || questions.length === 0) {
      return;
    }

    const firstUnansweredIndex = questions.findIndex(
      (question) => !answers[question.id],
    );
    if (firstUnansweredIndex >= 0) {
      setCurrentIndex(firstUnansweredIndex);
      setSubmitError("Jawab semua soal terlebih dahulu sebelum mengirim.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch(`/api/learning/quiz/${materialId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          answers: questions.map((question) => ({
            questionId: question.id,
            selectedOption: answers[question.id] ?? "",
          })),
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | (QuizSubmitResult & { error?: string })
        | null;

      if (!response.ok || !payload) {
        throw new Error(payload?.error ?? "Gagal mengirim jawaban kuis");
      }

      setResult(payload);
      router.refresh();

      if (payload.passed) {
        toast.success("Kuis lulus", {
          description: `Skor kamu ${payload.scorePercent}%. Materi ditandai selesai.`,
        });
        if (payload.certificateWarning) {
          toast.warning("Sertifikat belum dapat dibuat", {
            description: payload.certificateWarning,
          });
        }
      } else {
        toast.warning("Skor kuis belum mencapai target", {
          description: `Skormu ${payload.scorePercent}%. Kamu tetap bisa lanjut ke materi berikutnya, tetapi untuk klaim sertifikat kelulusan dibutuhkan skor minimal ${QUIZ_PASSING_GRADE_PERCENT}%.`,
        });
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal mengirim jawaban kuis";
      setSubmitError(message);
      toast.error("Gagal mengirim jawaban", { description: message });
    } finally {
      setSubmitting(false);
    }
  }

  function handleRetry() {
    setResult(null);
    setAnswers({});
    setCurrentIndex(0);
    void reloadQuiz();
  }

  if (loading) {
    return (
      <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-2xl border-[1.5px] border-ink bg-surface p-8 text-center shadow-hard">
        <Loader2
          aria-hidden="true"
          className="h-6 w-6 animate-spin text-ink"
        />
        <p className="text-sm text-muted">Memuat soal kuis...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard">
        <p className="font-serif text-xl font-semibold text-ink">
          Kuis belum dapat dibuka
        </p>
        <p className="mt-2 text-sm text-muted">{loadError}</p>
        <Button className="mt-4" onClick={() => void reloadQuiz()}>
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Coba lagi
        </Button>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard">
        <p className="font-serif text-xl font-semibold text-ink">
          Kuis belum memiliki soal
        </p>
        <p className="mt-2 text-sm text-muted">
          Admin belum menambahkan soal untuk kuis ini. Silakan kembali lagi
          nanti atau lanjutkan materi lain yang tersedia.
        </p>
      </div>
    );
  }

  if (result) {
    const passed = result.passed;
    const courseCompleted = result.progressPercent >= 100;
    return (
      <div className="space-y-5">
        <div
          className={cn(
            "rounded-2xl border-[1.5px] border-ink p-6 shadow-hard",
            passed ? "bg-lime" : "bg-surface",
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                HASIL KUIS
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                <span className="font-serif text-4xl font-semibold tracking-tight text-ink">
                  {result.scorePercent}%
                </span>
                {passed ? (
                  <Badge variant="dark" className="gap-1.5 px-3 py-1.5">
                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                    Lulus
                  </Badge>
                ) : (
                  <Badge variant="danger" className="gap-1.5 px-3 py-1.5">
                    <XCircle aria-hidden="true" className="h-3.5 w-3.5" />
                    Belum lulus
                  </Badge>
                )}
              </div>
              <p className="mt-2 text-sm text-ink/80">
                {result.correctCount} dari {result.totalQuestions} jawaban
                benar. Skor minimal kelulusan {QUIZ_PASSING_GRADE_PERCENT}%.
              </p>
              {!passed && (
                <>
                  <p className="mt-1 text-sm text-ink/80">
                    Skormu {result.scorePercent}%. Kamu tetap bisa lanjut ke
                    materi berikutnya, tetapi untuk klaim sertifikat kelulusan
                    dibutuhkan skor minimal {QUIZ_PASSING_GRADE_PERCENT}%.
                  </p>
                  <p className="mt-1 text-sm text-ink/80">
                    Saat mengulang, urutan soal dan pilihan jawaban akan diacak
                    ulang.
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="secondary" onClick={handleRetry}>
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                Ulangi kuis
              </Button>
              {courseCompleted && (
                <Link
                  href={`/belajar/${courseSlug}/selesai`}
                  className={buttonVariants({ variant: "dark", size: "md" })}
                >
                  Lihat kelulusan
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>

          {passed && result.certificateWarning && (
            <p className="mt-4 rounded-xl border border-[#a6261e] bg-[#f7dcd8] px-4 py-3 text-sm text-[#a6261e]">
              {result.certificateWarning}
            </p>
          )}

        </div>

        {passed ? (
        <div className="space-y-4">
          <h3 className="font-serif text-2xl font-semibold tracking-tight text-ink">
            Review jawaban
          </h3>

          <ol className="space-y-4">
            {result.review.map((item, index) => (
              <li
                key={item.questionId}
                className="rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Soal {index + 1}
                  </p>
                  {item.isCorrect ? (
                    <Badge variant="success" className="gap-1.5">
                      <CheckCircle2
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                      />
                      Benar
                    </Badge>
                  ) : (
                    <Badge variant="danger" className="gap-1.5">
                      <XCircle aria-hidden="true" className="h-3.5 w-3.5" />
                      Salah
                    </Badge>
                  )}
                </div>

                <p className="mt-2 font-serif text-xl font-semibold tracking-tight text-ink">
                  {item.questionText}
                </p>

                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <div
                    className={cn(
                      "rounded-xl border px-4 py-3 text-sm",
                      item.isCorrect
                        ? "border-[#265c2b] bg-[#e3f1d8] text-[#265c2b]"
                        : "border-subtle bg-cream text-ink",
                    )}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em]">
                      Jawabanmu
                    </p>
                    <p className="mt-1 font-medium">
                      {item.selectedOption ?? "Tidak dijawab"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#265c2b] bg-[#e3f1d8] px-4 py-3 text-sm text-[#265c2b]">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em]">
                      Jawaban benar
                    </p>
                    <p className="mt-1 font-medium">{item.correctOption}</p>
                  </div>
                </div>

                <div className="mt-4 rounded-xl border border-subtle bg-cream p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                    PEMBAHASAN
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink">
                    {item.explanation?.trim()
                      ? item.explanation
                      : "Belum ada pembahasan untuk soal ini."}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        ) : (
          <p className="rounded-xl border border-subtle bg-cream px-4 py-3 text-sm text-muted">
            Review jawaban dan pembahasan akan tersedia setelah kamu mencapai
            skor minimal {QUIZ_PASSING_GRADE_PERCENT}%.
          </p>
        )}
      </div>
    );
  }

  const question = questions[currentIndex];
  const selectedOption = question ? answers[question.id] : undefined;
  const progressPercent = Math.round(
    ((currentIndex + 1) / questions.length) * 100,
  );
  const isLastQuestion = currentIndex === questions.length - 1;

  return (
    <div className="space-y-4">
      {alreadyCompleted && (
        <p className="rounded-xl border border-subtle bg-surface px-4 py-3 text-xs text-muted">
          Materi kuis ini sudah selesai. Kamu tetap bisa mengulang untuk
          memperbaiki nilai, dan soal akan diacak ulang setiap kali dimuat.
        </p>
      )}
      <div>
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
            SOAL {currentIndex + 1} DARI {questions.length}
          </p>
          <p className="text-xs font-medium text-muted">{progressPercent}%</p>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-label={`Kemajuan kuis soal ${currentIndex + 1} dari ${questions.length}`}
          className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sand"
        >
          <div
            className="h-full rounded-full bg-olive transition-[width]"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {question && (
        <>
          <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard">
            <h3 className="font-serif text-2xl font-semibold leading-snug tracking-tight text-ink sm:text-3xl">
              {question.questionText}
            </h3>
            <p className="mt-2 text-sm text-muted">
              Pilih satu jawaban di bawah ini.
            </p>
          </div>

          <div
            role="group"
            aria-label={`Pilihan jawaban soal ${currentIndex + 1}`}
            className="space-y-3"
          >
            {question.options.map((option, optionIndex) => {
              const isSelected = selectedOption === option;
              return (
                <button
                  key={`${question.id}-${optionIndex}`}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    setAnswers((current) => ({
                      ...current,
                      [question.id]: option,
                    }))
                  }
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-xl border-[1.5px] px-4 py-3 text-left text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                    isSelected
                      ? "border-ink bg-lime text-ink shadow-hard-sm"
                      : "border-subtle bg-surface text-ink hover:border-ink",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                      isSelected
                        ? "border-ink bg-ink text-surface"
                        : "border-subtle bg-cream text-ink",
                    )}
                  >
                    {OPTION_LETTERS[optionIndex] ?? optionIndex + 1}
                  </span>
                  <span className="min-w-0 flex-1">{option}</span>
                </button>
              );
            })}
          </div>

          {submitError && (
            <p
              role="alert"
              className="rounded-xl border border-[#a6261e] bg-[#f7dcd8] px-4 py-3 text-sm text-[#a6261e]"
            >
              {submitError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() =>
                setCurrentIndex((index) => Math.max(0, index - 1))
              }
              className={buttonVariants({
                variant: "secondary",
                size: "md",
              })}
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              Sebelumnya
            </button>

            {isLastQuestion ? (
              <Button
                variant="dark"
                onClick={() => void handleSubmit()}
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                    Mengirim...
                  </>
                ) : (
                  <>
                    Kirim jawaban
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </>
                )}
              </Button>
            ) : (
              <Button
                variant="dark"
                onClick={() =>
                  setCurrentIndex((index) =>
                    Math.min(questions.length - 1, index + 1),
                  )
                }
              >
                Selanjutnya
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
