"use client";

import { useMemo, useState } from "react";
import { Lock, Search } from "lucide-react";
import { Badge, Input } from "@/components/ui";
import {
  getCourseTemplateSelectionPolicy,
  type CertificateCourseStatus,
} from "@/lib/certificate-template";
import { cn } from "@/lib/utils";
import type { CertificateEditorCourse } from "./types";

type SelectionFilter = "all" | "selected" | "available" | "locked";

const FILTER_LABELS: Array<{ value: SelectionFilter; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "selected", label: "Terpilih" },
  { value: "available", label: "Tersedia" },
  { value: "locked", label: "Terkunci" },
];

function statusLabel(status: CertificateCourseStatus) {
  return status === "PUBLISHED" ? "Terbit" : "Draft";
}

export interface CertificateClassMultiSelectProps {
  courses: CertificateEditorCourse[];
  templateId: string | null;
  selectedIds: string[];
  onSelectionChange: (nextIds: string[]) => void;
}

export function CertificateClassMultiSelect({
  courses,
  templateId,
  selectedIds,
  onSelectionChange,
}: CertificateClassMultiSelectProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<SelectionFilter>("all");
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const rows = useMemo(
    () =>
      courses.map((course) => {
        const policy = getCourseTemplateSelectionPolicy(course, templateId);
        const checked =
          policy.isLocked && policy.attachedToCurrent
            ? true
            : selectedSet.has(course.id);
        const searchable = `${course.title} ${course.code}`.toLowerCase();
        return {
          course,
          policy,
          checked,
          searchable,
        };
      }),
    [courses, selectedSet, templateId],
  );

  const selectedRows = rows.filter((row) => row.checked);
  const transferCount = selectedRows.filter(
    (row) =>
      !row.policy.isLocked &&
      row.policy.statusKey === "other-draft" &&
      row.checked,
  ).length;

  const normalizedSearch = search.trim().toLowerCase();
  const visibleRows = rows.filter((row) => {
    if (normalizedSearch && !row.searchable.includes(normalizedSearch)) {
      return false;
    }
    if (filter === "selected") {
      return row.checked;
    }
    if (filter === "available") {
      return !row.policy.isLocked && !row.checked;
    }
    if (filter === "locked") {
      return row.policy.isLocked;
    }
    return true;
  });

  const filterCounts: Record<SelectionFilter, number> = {
    all: rows.length,
    selected: rows.filter((row) => row.checked).length,
    available: rows.filter((row) => !row.policy.isLocked && !row.checked).length,
    locked: rows.filter((row) => row.policy.isLocked).length,
  };

  function toggleCourse(courseId: string, checked: boolean) {
    if (checked) {
      onSelectionChange(
        selectedIds.includes(courseId)
          ? selectedIds
          : [...selectedIds, courseId],
      );
    } else {
      onSelectionChange(selectedIds.filter((id) => id !== courseId));
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">
          {selectedRows.length} kelas dipilih
        </p>
        {transferCount > 0 && (
          <Badge variant="warning">
            {transferCount} akan dipindahkan
          </Badge>
        )}
      </div>

      <Input
        label="Cari kelas"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Cari nama atau kode kelas..."
        containerClassName="[&_label]:sr-only"
      />

      <div
        role="group"
        aria-label="Filter kelas template"
        className="flex flex-wrap gap-1.5"
      >
        {FILTER_LABELS.map((item) => {
          const active = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.value)}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                active
                  ? "border-ink bg-olive text-surface"
                  : "border-subtle bg-surface text-ink hover:border-ink",
              )}
            >
              {item.label}
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  active ? "bg-surface/15 text-surface" : "bg-sand text-muted",
                )}
              >
                {filterCounts[item.value]}
              </span>
            </button>
          );
        })}
      </div>

      {visibleRows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-subtle bg-cream p-4 text-center text-xs text-muted">
          {rows.length === 0
            ? "Belum ada kelas yang dapat dipilih."
            : "Tidak ada kelas yang cocok dengan pencarian atau filter ini."}
        </div>
      ) : (
        <ul className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-subtle bg-cream p-2">
          {visibleRows.map(({ course, policy, checked }) => {
            const inputId = `template-course-${course.id}`;
            const status = statusLabel(course.status);
            const disabled = policy.isLocked;
            return (
              <li
                key={course.id}
                className={cn(
                  "rounded-xl border px-3 py-2.5 transition-colors",
                  checked
                    ? "border-[1.5px] border-ink bg-lime/70"
                    : "border-subtle bg-surface",
                  disabled && !checked && "bg-sand/60",
                )}
              >
                <label
                  htmlFor={inputId}
                  title={policy.lockedReason ?? undefined}
                  className={cn(
                    "flex items-start gap-2.5",
                    disabled ? "cursor-not-allowed" : "cursor-pointer",
                  )}
                >
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={(event) =>
                      toggleCourse(course.id, event.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#182218] disabled:cursor-not-allowed disabled:opacity-60"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-sm font-medium text-ink">
                        {course.title}
                      </span>
                      <span className="text-[11px] font-medium text-muted">
                        {course.code}
                      </span>
                    </span>

                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {policy.attachedToCurrent ? (
                        <Badge
                          variant={course.status === "PUBLISHED" ? "success" : "lime"}
                          className="gap-1"
                        >
                          {policy.isLocked && (
                            <Lock aria-hidden="true" className="h-3 w-3" />
                          )}
                          Terpasang di template ini
                        </Badge>
                      ) : course.certificateTemplateId === null ? (
                        <Badge variant="neutral">Belum ada sertifikat</Badge>
                      ) : policy.statusKey === "other-published" ? (
                        <Badge variant="danger" className="gap-1">
                          <Lock aria-hidden="true" className="h-3 w-3" />
                          Terbit · {policy.sourceTemplateName}
                        </Badge>
                      ) : (
                        <Badge variant="warning">
                          Draft · Saat ini: {policy.sourceTemplateName}
                        </Badge>
                      )}
                      {(policy.attachedToCurrent ||
                        course.certificateTemplateId === null) && (
                        <Badge
                          variant={
                            course.status === "PUBLISHED"
                              ? policy.attachedToCurrent
                                ? "dark"
                                : "success"
                              : "neutral"
                          }
                        >
                          {status}
                        </Badge>
                      )}
                    </span>

                    {checked &&
                      !policy.isLocked &&
                      policy.statusKey === "other-draft" && (
                        <span className="mt-1.5 block text-xs font-medium text-[#8a5a19]">
                          Akan dipindahkan dari {policy.sourceTemplateName} saat
                          disimpan
                        </span>
                      )}

                    {policy.lockedReason && (
                      <span className="mt-1.5 block text-xs leading-relaxed text-muted">
                        {policy.lockedReason}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-start gap-1.5 text-xs text-muted">
        <Search aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Kelas Draft dari template lain dapat dipindahkan di sini. Kelas Terbit
        hanya bisa diganti dari Edit kelas atau setelah diubah menjadi Draft.
      </p>
    </div>
  );
}
