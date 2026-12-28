"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CertificateQuizItem {
  materialId: string;
  title: string;
  bestScore: number | null;
  passed: boolean;
  hasQuestions: boolean;
  chapterOrder: number;
  materialOrder: number;
}

export interface CertificateRequirementsProps {
  quizzes: CertificateQuizItem[];
  targetScore: number;
}

type QuizFilter = "pending" | "all";
type QuizStatusTone = "success" | "danger" | "neutral";

const STATUS_TONE_CLASS: Record<QuizStatusTone, string> = {
  success: "bg-[#E3F1D8] text-[#265C2B]",
  danger: "bg-[#F7DCD8] text-[#A6261E]",
  neutral: "bg-[#EAE7DF] text-muted",
};

function getQuizStatus(quiz: CertificateQuizItem): {
  label: string;
  tone: QuizStatusTone;
} {
  if (!quiz.hasQuestions) {
    return { label: "Belum ada soal", tone: "neutral" };
  }
  if (quiz.passed) {
    return { label: "Lulus", tone: "success" };
  }
  if (quiz.bestScore === null) {
    return { label: "Belum", tone: "neutral" };
  }
  return { label: `${quiz.bestScore}%`, tone: "danger" };
}

export function CertificateRequirements({
  quizzes,
  targetScore,
}: CertificateRequirementsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<QuizFilter>("pending");

  const sortedQuizzes = useMemo(
    () =>
      [...quizzes].sort(
        (a, b) =>
          a.chapterOrder - b.chapterOrder ||
          a.materialOrder - b.materialOrder,
      ),
    [quizzes],
  );

  const totalCount = sortedQuizzes.length;
  const passedCount = sortedQuizzes.filter((quiz) => quiz.passed).length;
  const summary =
    totalCount === 0
      ? `Belum ada kuis · target ≥ ${targetScore}%`
      : `${passedCount}/${totalCount} kuis lulus · target ≥ ${targetScore}%`;

  const visibleQuizzes =
    filter === "all"
      ? sortedQuizzes
      : sortedQuizzes.filter((quiz) => !quiz.passed);

  function handleToggle() {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (!nextOpen) {
      setFilter("pending");
    }
  }

  return (
    <section
      aria-labelledby="syarat-sertifikat-heading"
      className="rounded-2xl border-[1.5px] border-ink bg-surface shadow-hard"
    >
      <h2 id="syarat-sertifikat-heading" className="m-0">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls="syarat-sertifikat-panel"
          onClick={handleToggle}
          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-left transition-colors hover:bg-cream focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">
              Syarat sertifikat
            </span>
            <span className="mt-0.5 block break-words text-[11px] font-medium leading-snug text-muted">
              {summary}
            </span>
          </span>
          {isOpen ? (
            <ChevronUp
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-ink"
            />
          ) : (
            <ChevronDown
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-ink"
            />
          )}
        </button>
      </h2>

      <div
        id="syarat-sertifikat-panel"
        hidden={!isOpen}
        className="border-t border-subtle px-5 pb-5 pt-4"
      >
        {isOpen ? (
          <>
            <p className="text-xs leading-relaxed text-muted">
              Selesaikan semua materi dan capai skor terbaik setiap kuis
              minimal{" "}
              <strong className="font-semibold text-ink">
                {targetScore}%
              </strong>
              .
            </p>

            {totalCount === 0 ? (
              <p className="mt-3 rounded-xl bg-cream px-3 py-3 text-xs leading-relaxed text-muted">
                Kelas ini tidak memiliki kuis. Sertifikat tersedia setelah
                seluruh materi selesai.
              </p>
            ) : (
              <>
                <div
                  role="group"
                  aria-label="Filter daftar kuis"
                  className="mt-3 flex flex-wrap items-center gap-2"
                >
                  <button
                    type="button"
                    aria-pressed={filter === "pending"}
                    onClick={() => setFilter("pending")}
                    className={cn(
                      "inline-flex min-h-11 items-center justify-center rounded-xl border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                      filter === "pending"
                        ? "border-ink bg-lime text-ink"
                        : "border-subtle bg-surface text-muted hover:border-ink hover:text-ink",
                    )}
                  >
                    Belum lulus
                  </button>
                  <button
                    type="button"
                    aria-pressed={filter === "all"}
                    onClick={() => setFilter("all")}
                    className={cn(
                      "inline-flex min-h-11 items-center justify-center rounded-xl border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                      filter === "all"
                        ? "border-ink bg-lime text-ink"
                        : "border-subtle bg-surface text-muted hover:border-ink hover:text-ink",
                    )}
                  >
                    Semua
                  </button>
                </div>

                <div className="mt-3 max-h-72 overflow-y-auto pr-2">
                  {visibleQuizzes.length === 0 ? (
                    <p className="rounded-xl bg-cream px-3 py-3 text-xs text-muted">
                      Semua kuis sudah lulus.
                    </p>
                  ) : (
                    <ul className="divide-y divide-subtle border-y border-subtle">
                      {visibleQuizzes.map((quiz) => {
                        const status = getQuizStatus(quiz);

                        return (
                          <li
                            key={quiz.materialId}
                            className="flex items-start justify-between gap-3 py-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="break-words text-xs font-medium leading-snug text-ink">
                                {quiz.title}
                              </p>
                              {quiz.hasQuestions ? (
                                <p className="mt-0.5 text-[11px] leading-snug text-muted">
                                  Skor terbaik:{" "}
                                  <strong className="font-semibold text-ink">
                                    {quiz.bestScore === null
                                      ? "Belum dikerjakan"
                                      : `${quiz.bestScore}%`}
                                  </strong>
                                </p>
                              ) : (
                                <p className="mt-0.5 text-[11px] leading-snug text-muted">
                                  Kuis belum bisa dikerjakan.
                                </p>
                              )}
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold leading-none",
                                STATUS_TONE_CLASS[status.tone],
                              )}
                            >
                              {status.label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}
