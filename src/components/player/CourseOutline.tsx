"use client";

import Link from "next/link";
import { Check, Lock } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  formatClock,
  formatDurationText,
} from "@/components/student/utils";
import { getQuizDurationMinutes } from "@/lib/quiz-config";
import type { OutlineChapter, OutlineMaterial } from "./types";

export interface CourseOutlineProps {
  courseSlug: string;
  chapters: OutlineChapter[];
  activeMaterialId?: string | null;
  defaultOpenChapterIds?: string[];
}

function getChapterDisplayTitle(title: string) {
  const cleaned = title.replace(/^bab\s*\d+\s*[:.\-]\s*/i, "").trim();
  return cleaned || title;
}

function getMaterialMeta(material: OutlineMaterial) {
  switch (material.type) {
    case "VIDEO": {
      const duration = formatClock(material.durationSeconds);
      return material.durationSeconds
        ? `Video · ${duration}`
        : "Video";
    }
    case "ARTICLE": {
      const duration = formatDurationText(material.durationSeconds);
      return duration ? `Artikel · ${duration}` : "Artikel";
    }
    case "QUIZ":
      return material.quizQuestionCount > 0
        ? `Kuis · ${material.quizQuestionCount} soal · ${getQuizDurationMinutes(material.quizQuestionCount)} menit`
        : "Kuis";
    case "SLIDE":
      return material.slidePageCount
        ? `Slide · PDF · ${material.slidePageCount} slide`
        : "Slide · PDF";
    default:
      return "Materi";
  }
}

export function CourseOutline({
  courseSlug,
  chapters,
  activeMaterialId = null,
  defaultOpenChapterIds,
}: CourseOutlineProps) {
  const activeChapterId =
    chapters.find((chapter) =>
      chapter.materials.some((material) => material.id === activeMaterialId),
    )?.id ?? null;

  const initialOpenIds = (() => {
    if (defaultOpenChapterIds && defaultOpenChapterIds.length > 0) {
      return defaultOpenChapterIds;
    }
    if (activeChapterId) {
      return [activeChapterId];
    }
    return chapters.length > 0 ? [chapters[0].id] : [];
  })();

  const totalMaterials = chapters.reduce(
    (total, chapter) => total + chapter.materials.length,
    0,
  );

  return (
    <section
      aria-labelledby="bab-materi-heading"
      className="rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2
          id="bab-materi-heading"
          className="font-serif text-xl font-semibold tracking-tight text-ink"
        >
          BAB &amp; Materi
        </h2>
        <p className="text-xs text-muted">
          {chapters.length} bab · {totalMaterials} materi
        </p>
      </div>

      {chapters.length === 0 ? (
        <p className="mt-4 rounded-xl bg-cream px-3.5 py-4 text-sm text-muted">
          Kelas ini belum memiliki bab dan materi.
        </p>
      ) : (
        <Accordion
          key={activeChapterId ?? "outline"}
          type="multiple"
          defaultValue={initialOpenIds}
          className="mt-3"
        >
          {chapters.map((chapter, chapterIndex) => (
            <AccordionItem key={chapter.id} value={chapter.id}>
              <AccordionTrigger className="gap-2 py-3 text-xs">
                <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="shrink-0 rounded-md bg-sand px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink">
                      BAB {chapterIndex + 1}
                    </span>
                    <span className="truncate text-sm font-semibold text-ink">
                      {getChapterDisplayTitle(chapter.title)}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] font-normal text-muted">
                    {chapter.materials.length} materi
                  </span>
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-3">
                {chapter.materials.length === 0 ? (
                  <p className="px-2 text-xs text-muted">
                    Belum ada materi pada bab ini.
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {chapter.materials.map((material) => {
                      const isActive = material.id === activeMaterialId;
                      const meta = getMaterialMeta(material);

                      const content = (
                        <>
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                            {material.isLocked ? (
                              <Lock
                                aria-hidden="true"
                                className="h-4 w-4 text-muted"
                              />
                            ) : material.isCompleted ? (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-ink bg-lime text-ink">
                                <Check
                                  aria-hidden="true"
                                  className="h-3 w-3"
                                />
                              </span>
                            ) : isActive ? (
                              <span className="h-5 w-5 rounded-full border-[1.5px] border-ink bg-ink" />
                            ) : (
                              <span className="h-5 w-5 rounded-full border border-subtle bg-surface" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                "block truncate text-sm",
                                isActive
                                  ? "font-semibold text-ink"
                                  : material.isLocked
                                    ? "text-muted"
                                    : "text-ink",
                              )}
                            >
                              {material.title}
                            </span>
                            <span
                              className={cn(
                                "block text-[11px]",
                                isActive ? "text-ink/70" : "text-muted",
                              )}
                            >
                              {meta}
                            </span>
                          </span>
                        </>
                      );

                      if (material.isLocked) {
                        return (
                          <li key={material.id}>
                            <div
                              aria-disabled="true"
                              title="Selesaikan materi sebelumnya untuk membuka materi ini"
                              className="flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-2 opacity-70"
                            >
                              {content}
                            </div>
                          </li>
                        );
                      }

                      return (
                        <li key={material.id}>
                          <Link
                            href={`/belajar/${courseSlug}?materi=${material.id}`}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                              "flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                              isActive
                                ? "bg-lime text-ink"
                                : "text-ink hover:bg-sand",
                            )}
                          >
                            {content}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </section>
  );
}
