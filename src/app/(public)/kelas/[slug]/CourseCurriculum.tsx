"use client";

import { useState } from "react";
import {
  FileText,
  ListChecks,
  Lock,
  PlayCircle,
  Presentation,
} from "lucide-react";
import { Button } from "@/components/ui";
import {
  type CurriculumChapterData,
  type PreviewMaterialData,
} from "../../_lib/course-detail";
import {
  formatDurationLabel,
  getMaterialTypeLabel,
} from "../../_lib/theme";
import { MaterialPreviewModal } from "./MaterialPreviewModal";

function MaterialTypeIcon({
  type,
}: {
  type: PreviewMaterialData["type"];
}) {
  const Icon =
    type === "VIDEO"
      ? PlayCircle
      : type === "ARTICLE"
        ? FileText
        : type === "QUIZ"
          ? ListChecks
          : Presentation;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-ink/20 bg-surface text-ink">
      <Icon aria-hidden="true" className="h-4 w-4" />
    </span>
  );
}

export interface CourseCurriculumProps {
  chapters: CurriculumChapterData[];
}

export function CourseCurriculum({ chapters }: CourseCurriculumProps) {
  const [selectedMaterial, setSelectedMaterial] =
    useState<PreviewMaterialData | null>(null);

  if (chapters.length === 0) {
    return (
      <p className="mt-5 rounded-xl border border-dashed border-subtle bg-cream p-4 text-sm text-muted">
        Kurikulum untuk kelas ini belum ditambahkan admin.
      </p>
    );
  }

  return (
    <>
      <div className="mt-5 space-y-5">
        {chapters.map((chapter, chapterIndex) => (
          <section key={chapter.id}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-ink">
                {chapter.title || `Bab ${chapterIndex + 1}`}
              </h3>
              <span className="shrink-0 text-xs text-muted">
                {chapter.materials.length} materi
              </span>
            </div>

            {chapter.materials.length > 0 ? (
              <ul className="mt-2.5 space-y-2">
                {chapter.materials.map((material) => {
                  const duration = formatDurationLabel(
                    material.durationSeconds,
                  );
                  const metaParts = [getMaterialTypeLabel(material.type)];
                  if (duration) {
                    metaParts.push(duration);
                  }

                  return (
                    <li
                      key={material.id}
                      className="flex flex-col gap-3 rounded-xl border border-subtle bg-cream px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <MaterialTypeIcon type={material.type} />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-ink">
                              {material.title}
                            </p>
                            {material.isFreePreview ? (
                              <span className="rounded-full border border-ink bg-lime px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink">
                                Free Preview
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-muted">
                            {metaParts.join(" · ")}
                          </p>
                        </div>
                      </div>

                      {material.isFreePreview ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          className="self-start sm:self-auto"
                          onClick={() => setSelectedMaterial(material)}
                        >
                          Lihat preview
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 self-start text-xs text-muted sm:self-auto">
                          <Lock aria-hidden="true" className="h-3.5 w-3.5" />
                          Terkunci
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-muted">
                Belum ada materi pada bab ini.
              </p>
            )}
          </section>
        ))}
      </div>

      <MaterialPreviewModal
        material={selectedMaterial}
        onClose={() => setSelectedMaterial(null)}
      />
    </>
  );
}
