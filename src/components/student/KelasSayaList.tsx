"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, buttonVariants, EmptyState } from "@/components/ui";
import { cn } from "@/lib/utils";
import type {
  CourseCardTheme,
  KelasSayaCardItem,
} from "@/components/player/types";

export interface KelasSayaListProps {
  items: KelasSayaCardItem[];
}

type FilterValue = "all" | "in_progress" | "completed";

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "in_progress", label: "Sedang dipelajari" },
  { value: "completed", label: "Selesai" },
];

const THEME_CLASSES: Record<CourseCardTheme, string> = {
  CORAL: "bg-coral",
  LIME: "bg-lime",
  PURPLE: "bg-purple",
};

export function KelasSayaList({ items }: KelasSayaListProps) {
  const [filter, setFilter] = useState<FilterValue>("all");

  const filteredItems = items.filter((item) => {
    if (filter === "completed") {
      return item.isCompleted;
    }
    if (filter === "in_progress") {
      return !item.isCompleted;
    }
    return true;
  });

  return (
    <section className="mt-10" aria-labelledby="semua-kelas-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            id="semua-kelas-heading"
            className="font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
          >
            Semua kelas
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {items.length} kelas aktif
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter kelas"
          className="flex flex-wrap items-center gap-2"
        >
          {FILTERS.map((option) => {
            const active = filter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(option.value)}
                className={cn(
                  "inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                  active
                    ? "border-ink bg-olive text-surface"
                    : "border-subtle bg-surface text-muted hover:border-ink hover:text-ink",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            title="Belum ada kelas"
            description="Kelas yang kamu beli akan muncul di sini, lengkap dengan progres belajarnya."
            action={
              <Link
                href="/kelas"
                className={buttonVariants({ variant: "coral", size: "md" })}
              >
                Jelajahi kelas
              </Link>
            }
          />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            title={
              filter === "completed"
                ? "Belum ada kelas selesai"
                : "Belum ada kelas yang sedang dipelajari"
            }
            description="Coba tampilkan semua kelas untuk melihat daftar lengkap kelasmu."
            action={
              <Button variant="secondary" onClick={() => setFilter("all")}>
                Tampilkan semua
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <article
              key={item.enrollmentId}
              className={cn(
                "flex min-h-72 flex-col rounded-2xl border-[1.5px] border-ink p-5 shadow-hard",
                THEME_CLASSES[item.theme] ?? THEME_CLASSES.CORAL,
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/80">
                  {item.category}
                </p>
                {item.isCompleted ? (
                  <span className="rounded-full bg-olive px-3 py-1 text-[11px] font-semibold text-surface">
                    Selesai
                  </span>
                ) : (
                  <span className="rounded-full bg-surface px-3 py-1 text-[11px] font-semibold text-ink">
                    Sedang dipelajari
                  </span>
                )}
              </div>

              <h3 className="mt-3 font-serif text-2xl font-semibold leading-tight tracking-tight text-ink">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs text-ink/75">
                {item.totalMaterials} materi · {item.completedMaterials} selesai
              </p>

              <div className="mt-auto pt-8">
                <p className="text-xs text-ink/75">{item.lastActivityLabel}</p>

                <div className="mt-2 flex items-center justify-between text-xs font-medium text-ink">
                  <span>Progres</span>
                  <span>{item.progressPercent}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`Progres kelas ${item.title}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.progressPercent}
                  className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface/70"
                >
                  <div
                    className="h-full rounded-full bg-olive"
                    style={{ width: `${item.progressPercent}%` }}
                  />
                </div>

                <Link
                  href={item.actionHref}
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-full border-[1.5px] border-ink bg-surface px-5 text-sm font-medium text-ink shadow-hard-sm transition-all hover:bg-cream active:translate-x-[1px] active:translate-y-[1px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  {item.actionLabel}
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
