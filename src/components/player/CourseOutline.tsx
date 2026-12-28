"use client";

import Link from "next/link";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { Check, ChevronDown, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatClock,
  formatDurationText,
} from "@/components/student/utils";
import { getQuizDurationMinutes } from "@/lib/quiz-config";
import { getChapterDisplayTitle } from "./outline-utils";
import type { OutlineChapter, OutlineMaterial } from "./types";

export interface CourseOutlineProps {
  courseSlug: string;
  chapters: OutlineChapter[];
  activeMaterialId?: string | null;
  defaultOpenChapterIds?: string[];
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
  const activeChapterId = activeMaterialId
    ? (chapters.find((chapter) =>
        chapter.materials.some((material) => material.id === activeMaterialId),
      )?.id ?? null)
    : null;

  const initialOpenIds: string[] = (() => {
    if (defaultOpenChapterIds !== undefined) {
      return defaultOpenChapterIds;
    }
    if (activeChapterId) {
      return [activeChapterId];
    }
    return chapters.length > 0 ? [chapters[0].id] : [];
  })();

  const accordionKey =
    defaultOpenChapterIds !== undefined
      ? `default-open:${defaultOpenChapterIds.join("|")}`
      : (activeMaterialId ?? activeChapterId ?? "outline");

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
        <p className="shrink-0 whitespace-nowrap text-xs text-muted">
          {chapters.length} bab · {totalMaterials} materi
        </p>
      </div>

      {chapters.length === 0 ? (
        <p className="mt-4 break-words rounded-xl bg-cream px-3.5 py-4 text-sm text-muted">
          Kelas ini belum memiliki bab dan materi.
        </p>
      ) : (
        <div className="mt-2 overflow-x-hidden px-1 py-1">
          <AccordionPrimitive.Root
            key={accordionKey}
            type="multiple"
            defaultValue={initialOpenIds}
            className="min-w-0"
          >
            {chapters.map((chapter, chapterIndex) => {
              const displayTitle = getChapterDisplayTitle(chapter.title);

              return (
                <AccordionPrimitive.Item
                  key={chapter.id}
                  value={chapter.id}
                  className="min-w-0 border-b border-subtle last:border-b-0"
                >
                  <AccordionPrimitive.Header className="flex min-w-0">
                    <AccordionPrimitive.Trigger
                      className="group flex min-h-11 w-full min-w-0 flex-1 flex-col gap-1.5 py-3 text-left text-xs text-ink transition-colors hover:text-olive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      <span className="flex w-full min-w-0 items-center justify-between gap-2">
                        <span className="shrink-0 whitespace-nowrap rounded-md bg-sand px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink">
                          BAB {chapterIndex + 1}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                          <span className="shrink-0 whitespace-nowrap text-[11px] font-normal text-muted">
                            {chapter.materials.length} materi
                          </span>
                          <ChevronDown
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180 motion-reduce:transition-none"
                          />
                        </span>
                      </span>
                      <span
                        title={displayTitle}
                        className="line-clamp-2 w-full min-w-0 break-words text-sm font-semibold leading-snug text-ink"
                      >
                        {displayTitle}
                      </span>
                    </AccordionPrimitive.Trigger>
                  </AccordionPrimitive.Header>
                  <AccordionPrimitive.Content className="min-w-0 pb-3">
                    {chapter.materials.length === 0 ? (
                      <p className="break-words px-2 text-xs text-muted">
                        Belum ada materi pada bab ini.
                      </p>
                    ) : (
                      <ul className="min-w-0 space-y-1">
                        {chapter.materials.map((material) => {
                          const isActive = material.id === activeMaterialId;
                          const meta = getMaterialMeta(material);

                          const content = (
                            <>
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                                {material.isLocked ? (
                                  <Lock
                                    aria-hidden="true"
                                    className="h-4 w-4 shrink-0 text-muted"
                                  />
                                ) : material.isCompleted ? (
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-ink bg-lime text-ink">
                                    <Check
                                      aria-hidden="true"
                                      className="h-3 w-3 shrink-0"
                                    />
                                  </span>
                                ) : isActive ? (
                                  <span className="h-5 w-5 shrink-0 rounded-full border-[1.5px] border-ink bg-ink" />
                                ) : (
                                  <span className="h-5 w-5 shrink-0 rounded-full border border-subtle bg-surface" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1 break-words">
                                <span
                                  className={cn(
                                    "block break-words text-sm leading-snug",
                                    material.isLocked
                                      ? "text-muted"
                                      : isActive
                                        ? "font-semibold text-ink"
                                        : "text-ink",
                                  )}
                                >
                                  {material.title}
                                </span>
                                <span
                                  className={cn(
                                    "mt-0.5 block break-words text-[11px] leading-snug",
                                    isActive && !material.isLocked
                                      ? "text-ink/70"
                                      : "text-muted",
                                  )}
                                >
                                  {meta}
                                </span>
                              </span>
                            </>
                          );

                          if (material.isLocked) {
                            return (
                              <li key={material.id} className="min-w-0">
                                <div
                                  aria-disabled="true"
                                  title="Selesaikan materi sebelumnya untuk membuka materi ini"
                                  className="flex min-h-11 min-w-0 cursor-not-allowed items-center gap-2.5 rounded-xl px-2.5 py-2 text-muted"
                                >
                                  {content}
                                </div>
                              </li>
                            );
                          }

                          return (
                            <li key={material.id} className="min-w-0">
                              <Link
                                href={`/belajar/${courseSlug}?materi=${material.id}`}
                                aria-current={isActive ? "page" : undefined}
                                className={cn(
                                  "flex min-h-11 min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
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
                  </AccordionPrimitive.Content>
                </AccordionPrimitive.Item>
              );
            })}
          </AccordionPrimitive.Root>
        </div>
      )}
    </section>
  );
}
