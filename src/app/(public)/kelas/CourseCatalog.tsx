"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { Button, Pagination, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { CourseCard, type CourseCardData } from "../_components/CourseCard";
import {
  CATALOG_FILTERS,
  CATALOG_PAGE_SIZE,
  type CatalogFilter,
} from "../_lib/catalog";

export interface CatalogCourse extends CourseCardData {
  id: string;
}

export interface CourseCatalogProps {
  courses: CatalogCourse[];
  initialQuery: string;
  initialCategory: CatalogFilter;
}

export function CourseCatalog({
  courses,
  initialQuery,
  initialCategory,
}: CourseCatalogProps) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<CatalogFilter>(initialCategory);
  const [page, setPage] = useState(1);

  const filteredCourses = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return courses.filter((course) => {
      const matchesCategory =
        category === "Semua" || course.category === category;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        course.title.toLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [category, courses, query]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredCourses.length / CATALOG_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const visibleCourses = filteredCourses.slice(
    (safePage - 1) * CATALOG_PAGE_SIZE,
    safePage * CATALOG_PAGE_SIZE,
  );

  const hasActiveFilter = category !== "Semua" || query.trim().length > 0;
  const isCatalogEmpty = courses.length === 0;

  function resetFilter() {
    setQuery("");
    setCategory("Semua");
    setPage(1);
  }

  return (
    <div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="w-full max-w-xs space-y-1.5">
          <label
            htmlFor="catalog-search"
            className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted"
          >
            Cari kelas
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            />
            <input
              id="catalog-search"
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Cari kelas..."
              className="min-h-11 w-full rounded-xl border border-subtle bg-surface py-2.5 pl-10 pr-12 text-sm text-ink placeholder:text-[#8e948c] focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
            {query.length > 0 ? (
              <button
                type="button"
                aria-label="Hapus pencarian"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted transition-colors hover:bg-sand hover:text-ink"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        <p
          aria-live="polite"
          className="text-sm text-muted lg:pb-2.5"
        >
          {filteredCourses.length} kelas
        </p>
      </div>

      <div
        role="group"
        aria-label="Filter kategori kelas"
        className="mt-4 flex flex-wrap gap-2"
      >
        {CATALOG_FILTERS.map((item) => {
          const active = category === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setCategory(item);
                setPage(1);
              }}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors",
                active
                  ? "border-ink bg-olive text-surface"
                  : "border-subtle bg-surface text-ink hover:border-ink",
              )}
            >
              {item}
            </button>
          );
        })}
      </div>

      <div className="mt-7">
        {visibleCourses.length > 0 ? (
          <>
            <h2 className="sr-only">Daftar kelas</h2>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {visibleCourses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
            <Pagination
              className="mt-8"
              page={safePage}
              totalPages={totalPages}
              onPageChange={(nextPage) =>
                setPage(Math.min(Math.max(nextPage, 1), totalPages))
              }
            />
          </>
        ) : (
          <div className="rounded-2xl border border-subtle bg-surface px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-subtle bg-cream">
              <Search aria-hidden="true" className="h-5 w-5 text-muted" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-ink">
              {isCatalogEmpty && !hasActiveFilter
                ? "Belum ada kelas yang diterbitkan"
                : "Tidak ada kelas yang cocok"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              {isCatalogEmpty && !hasActiveFilter
                ? "Admin belum menerbitkan kelas. Silakan kembali lagi nanti atau hubungi admin untuk informasi terbaru."
                : "Coba kata kunci lain atau hapus filter yang aktif."}
            </p>
            {hasActiveFilter ? (
              <Button
                type="button"
                variant="coral"
                size="md"
                className="mt-5"
                onClick={resetFilter}
              >
                Reset filter
              </Button>
            ) : (
              <Link
                href="/kontak"
                className={buttonVariants({
                  variant: "surface",
                  size: "md",
                  className: "mt-5",
                })}
              >
                Hubungi admin
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
