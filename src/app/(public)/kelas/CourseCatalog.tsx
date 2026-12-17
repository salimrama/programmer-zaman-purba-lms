"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button, Pagination, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { CourseCard, type CourseCardData } from "../_components/CourseCard";
import { PackageCard } from "../_components/PackageCard";
import {
  CATALOG_FILTERS,
  isCatalogCategory,
  type CatalogFilter,
} from "../_lib/catalog";
import type { PackageView } from "../_lib/packages";
import { CatalogSearchBox } from "./CatalogSearchBox";

export interface CatalogCourse extends CourseCardData {
  id: string;
}

export interface CourseCatalogProps {
  courses: CatalogCourse[];
  totalCourses: number;
  totalPublished: number;
  initialQuery: string;
  initialCategory: CatalogFilter;
  page: number;
  totalPages: number;
  isFuzzyMatch: boolean;
  suggestedCategories: string[];
  relatedPackages: PackageView[];
}

export function CourseCatalog({
  courses,
  totalCourses,
  totalPublished,
  initialQuery,
  initialCategory,
  page,
  totalPages,
  isFuzzyMatch,
  suggestedCategories,
  relatedPackages,
}: CourseCatalogProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [isPending, startTransition] = useTransition();
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousInitialQueryRef = useRef(initialQuery);

  useEffect(() => {
    if (previousInitialQueryRef.current !== initialQuery) {
      previousInitialQueryRef.current = initialQuery;
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  function navigateTo(
    nextQuery: string,
    nextCategory: CatalogFilter,
    nextPage: number,
  ) {
    const params = new URLSearchParams();
    const trimmedQuery = nextQuery.trim();
    if (trimmedQuery) {
      params.set("q", trimmedQuery);
    }
    if (nextCategory !== "Semua") {
      params.set("kategori", nextCategory);
    }
    if (nextPage > 1) {
      params.set("page", String(nextPage));
    }
    const queryString = params.toString();
    startTransition(() => {
      router.replace(queryString ? `/kelas?${queryString}` : "/kelas", {
        scroll: false,
      });
    });
  }

  function clearSearchTimer() {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    clearSearchTimer();
    searchTimerRef.current = setTimeout(() => {
      navigateTo(value, initialCategory, 1);
    }, 250);
  }

  function handleSearchSubmit(value: string) {
    clearSearchTimer();
    const trimmed = value.trim();
    setQuery(trimmed);
    navigateTo(trimmed, initialCategory, 1);
  }

  function handleClearQuery() {
    clearSearchTimer();
    setQuery("");
    navigateTo("", initialCategory, 1);
  }

  function handleCategoryChange(nextCategory: CatalogFilter) {
    clearSearchTimer();
    navigateTo(query, nextCategory, 1);
  }

  function handleSelectSuggestedCategory(category: string) {
    if (!isCatalogCategory(category)) {
      return;
    }
    handleCategoryChange(category);
  }

  function resetFilter() {
    clearSearchTimer();
    setQuery("");
    navigateTo("", "Semua", 1);
  }

  const hasActiveFilter =
    initialCategory !== "Semua" || initialQuery.trim().length > 0;
  const isCatalogEmpty = totalPublished === 0;
  const showFuzzyNotice = initialQuery.trim().length > 0 && isFuzzyMatch;

  return (
    <>
      <div className="mt-10 flex flex-col gap-4 sm:mt-14 lg:flex-row lg:items-end lg:justify-between">
        <div className="w-full max-w-md space-y-1.5">
          <label
            htmlFor="catalog-search"
            className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted"
          >
            Cari kelas
          </label>
          <CatalogSearchBox
            query={query}
            onQueryChange={handleQueryChange}
            onClear={handleClearQuery}
            onSubmit={handleSearchSubmit}
            onSelectCategory={handleSelectSuggestedCategory}
          />
        </div>

        <p aria-live="polite" className="text-sm text-muted lg:pb-2.5">
          {totalCourses} kelas
        </p>
      </div>

      <div
        role="group"
        aria-label="Filter kategori kelas"
        className="mt-4 flex flex-wrap gap-2"
      >
        {CATALOG_FILTERS.map((item) => {
          const active = initialCategory === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={active}
              onClick={() => handleCategoryChange(item)}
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

      {showFuzzyNotice ? (
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border-[1.5px] border-ink bg-sand px-4 py-2.5 text-xs text-ink sm:text-sm">
          <span>
            Menampilkan hasil yang mirip dengan{" "}
            <strong className="font-semibold">
              &quot;{initialQuery}&quot;
            </strong>
          </span>
          {suggestedCategories.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1.5">
              {suggestedCategories.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => handleSelectSuggestedCategory(category)}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-ink bg-lime px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-lime"
                >
                  {category}
                  <span aria-hidden="true">→</span>
                </button>
              ))}
            </span>
          ) : null}
          <button
            type="button"
            onClick={resetFilter}
            className="ml-auto text-xs font-semibold underline decoration-ink underline-offset-4 transition-colors hover:text-coral"
          >
            Reset filter
          </button>
        </div>
      ) : null}

      <div className="mt-7">
        {courses.length > 0 ? (
          <>
            <h2 className="sr-only">Daftar kelas</h2>
            <div
              className={cn(
                "grid grid-cols-1 gap-5 transition-opacity duration-150 md:grid-cols-2 lg:grid-cols-3",
                isPending && "opacity-60",
              )}
            >
              {courses.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
            <Pagination
              className="mt-8"
              page={page}
              totalPages={totalPages}
              onPageChange={(nextPage) =>
                navigateTo(query, initialCategory, nextPage)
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
            {suggestedCategories.length > 0 ? (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                <span className="text-xs text-muted">Coba kategori:</span>
                {suggestedCategories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleSelectSuggestedCategory(category)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-full border border-ink bg-lime px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-lime"
                  >
                    {category}
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </div>
            ) : null}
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

      {initialQuery.trim().length > 0 && relatedPackages.length > 0 ? (
        <section className="mt-10" aria-labelledby="related-packages-heading">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Paket belajar
          </p>
          <h2
            id="related-packages-heading"
            className="mt-1 font-serif text-2xl font-semibold tracking-tight text-ink"
          >
            Paket yang juga memuat materi terkait
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {relatedPackages.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
