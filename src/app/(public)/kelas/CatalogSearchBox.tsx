"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { cn, formatRupiah } from "@/lib/utils";

interface SearchSuggestionCourse {
  id: string;
  slug: string;
  title: string;
  category: string;
  price: number;
  discountPrice: number | null;
  cardTheme: string;
  score: number;
  matchType: string;
  matchReason: string;
}

interface SearchSuggestionPackage {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  finalPrice: number;
  cardTheme: string;
  score: number;
  matchType: string;
  matchReason: string;
}

interface SearchSuggestionResponse {
  query: string;
  isFuzzyMatch: boolean;
  categories: string[];
  courses: SearchSuggestionCourse[];
  packages: SearchSuggestionPackage[];
  totalCourses: number;
}

type FlatSuggestionItem =
  | { kind: "category"; key: string; value: string }
  | { kind: "course"; key: string; href: string }
  | { kind: "package"; key: string; href: string }
  | { kind: "all"; key: string };

export interface CatalogSearchBoxProps {
  query: string;
  onQueryChange: (value: string) => void;
  onClear: () => void;
  onSubmit: (value: string) => void;
  onSelectCategory: (category: string) => void;
}

function finalCoursePrice(course: SearchSuggestionCourse) {
  const hasDiscount =
    course.discountPrice !== null &&
    course.discountPrice > 0 &&
    course.discountPrice < course.price;
  return hasDiscount ? (course.discountPrice as number) : course.price;
}

export function CatalogSearchBox({
  query,
  onQueryChange,
  onClear,
  onSubmit,
  onSelectCategory,
}: CatalogSearchBoxProps) {
  const router = useRouter();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{
    query: string;
    data: SearchSuggestionResponse | null;
    error: boolean;
  } | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const trimmedQuery = query.trim();

  useEffect(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    const requestId = ++requestIdRef.current;

    if (!trimmedQuery) {
      return;
    }

    const timer = setTimeout(async () => {
      const controller = new AbortController();
      controllerRef.current = controller;
      try {
        const response = await fetch(
          `/api/search?q=${encodeURIComponent(trimmedQuery)}`,
          {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          },
        );
        if (!response.ok) {
          throw new Error("Gagal memuat saran pencarian");
        }
        const data = (await response.json()) as SearchSuggestionResponse;
        if (requestId !== requestIdRef.current || controller.signal.aborted) {
          return;
        }
        setResult({ query: trimmedQuery, data, error: false });
        setActiveIndex(-1);
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === "AbortError") {
          return;
        }
        if (requestId !== requestIdRef.current) {
          return;
        }
        setResult({ query: trimmedQuery, data: null, error: true });
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [trimmedQuery]);

  const currentResult =
    result && result.query === trimmedQuery ? result : null;
  const suggestions = currentResult?.data ?? null;
  const loading = trimmedQuery.length > 0 && currentResult === null;
  const error = currentResult?.error ?? false;

  useEffect(() => {
    return () => controllerRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Node &&
        wrapperRef.current &&
        !wrapperRef.current.contains(target)
      ) {
        setOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const categories = useMemo(
    () => suggestions?.categories ?? [],
    [suggestions],
  );
  const courses = useMemo(() => suggestions?.courses ?? [], [suggestions]);
  const packages = useMemo(() => suggestions?.packages ?? [], [suggestions]);
  const courseOffset = categories.length;
  const packageOffset = courseOffset + courses.length;
  const allIndex = packageOffset + packages.length;

  const flatItems = useMemo<FlatSuggestionItem[]>(() => {
    const items: FlatSuggestionItem[] = [];
    for (const category of categories) {
      items.push({
        kind: "category",
        key: `category-${category}`,
        value: category,
      });
    }
    for (const course of courses) {
      items.push({
        kind: "course",
        key: `course-${course.id}`,
        href: `/kelas/${course.slug}`,
      });
    }
    for (const pkg of packages) {
      items.push({
        kind: "package",
        key: `package-${pkg.id}`,
        href: `/paket/${pkg.slug}`,
      });
    }
    items.push({ kind: "all", key: "all" });
    return items;
  }, [categories, courses, packages]);

  function closeDropdown() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function selectItem(item: FlatSuggestionItem | undefined) {
    if (!item) {
      return;
    }
    closeDropdown();
    if (item.kind === "category") {
      onSelectCategory(item.value);
      return;
    }
    if (item.kind === "all") {
      inputRef.current?.blur();
      onSubmit(trimmedQuery);
      return;
    }
    router.push(item.href);
  }

  function handleInputChange(value: string) {
    onQueryChange(value);
    setOpen(value.trim().length > 0);
    setActiveIndex(-1);
  }

  function handleClear() {
    controllerRef.current?.abort();
    requestIdRef.current += 1;
    closeDropdown();
    setResult(null);
    onClear();
    inputRef.current?.focus();
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      }
      setActiveIndex((previous) =>
        flatItems.length > 0 ? (previous + 1) % flatItems.length : -1,
      );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      }
      setActiveIndex((previous) =>
        flatItems.length > 0
          ? previous <= 0
            ? flatItems.length - 1
            : previous - 1
          : -1,
      );
      return;
    }
    if (event.key === "Enter") {
      if (open && activeIndex >= 0 && flatItems[activeIndex]) {
        event.preventDefault();
        selectItem(flatItems[activeIndex]);
        return;
      }
      event.preventDefault();
      closeDropdown();
      if (trimmedQuery) {
        inputRef.current?.blur();
        onSubmit(trimmedQuery);
      }
      return;
    }
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        closeDropdown();
      }
      return;
    }
  }

  const showDropdown = open && trimmedQuery.length > 0;
  const hasSuggestions =
    categories.length > 0 || courses.length > 0 || packages.length > 0;

  return (
    <div
      ref={wrapperRef}
      className="relative w-full max-w-md"
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget as Node | null)
        ) {
          closeDropdown();
        }
      }}
    >
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted"
      />
      <input
        ref={inputRef}
        id="catalog-search"
        type="search"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls="catalog-search-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={
          showDropdown && activeIndex >= 0 && flatItems[activeIndex]
            ? `catalog-suggestion-${activeIndex}`
            : undefined
        }
        autoComplete="off"
        value={query}
        onChange={(event) => handleInputChange(event.target.value)}
        onFocus={() => {
          if (trimmedQuery) {
            setOpen(true);
          }
        }}
        onKeyDown={handleKeyDown}
        placeholder="Cari kelas..."
        className="min-h-11 w-full rounded-xl border-[1.5px] border-ink bg-surface py-2.5 pl-10 pr-12 text-sm text-ink shadow-[3px_3px_0_#182218] placeholder:text-[#8e948c] focus:border-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-search-cancel-button]:appearance-none"
      />
      {query.length > 0 ? (
        <button
          type="button"
          aria-label="Hapus pencarian"
          onMouseDown={(event) => event.preventDefault()}
          onClick={handleClear}
          className="absolute right-1 top-0 flex h-11 w-10 items-center justify-center rounded-xl text-muted transition-colors hover:bg-sand hover:text-ink"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      ) : null}

      {showDropdown ? (
        <div
          id="catalog-search-suggestions"
          role="listbox"
          aria-label="Saran pencarian"
          className="absolute left-0 top-full z-50 mt-2 w-[min(calc(100vw-2rem),28rem)] overflow-hidden rounded-2xl border-2 border-ink bg-surface shadow-[5px_5px_0_#182218]"
        >
          {loading ? (
            <div className="px-4 py-4 text-sm text-muted">
              Mencari kelas yang cocok...
            </div>
          ) : error ? (
            <div className="px-4 py-4 text-sm text-muted">
              Gagal memuat saran. Tekan Enter untuk mencari.
            </div>
          ) : (
            <>
              {categories.length > 0 ? (
                <div className="border-b border-ink/10 bg-cream/70 px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Kategori terkait
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {categories.map((category, index) => {
                      const isActive = activeIndex === index;
                      return (
                        <button
                          key={category}
                          id={`catalog-suggestion-${index}`}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          tabIndex={-1}
                          onMouseDown={(event) => event.preventDefault()}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => selectItem(flatItems[index])}
                          className={cn(
                            "inline-flex min-h-8 items-center gap-1 rounded-full border border-ink px-3 text-xs font-semibold transition-colors",
                            isActive
                              ? "bg-ink text-lime"
                              : "bg-lime text-ink hover:bg-ink hover:text-lime",
                          )}
                        >
                          {category}
                          <span aria-hidden="true">→</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {courses.length > 0 ? (
                <div className="border-b border-ink/10 px-2 py-2">
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Kelas
                  </p>
                  <ul>
                    {courses.map((course, index) => {
                      const optionIndex = courseOffset + index;
                      const isActive = activeIndex === optionIndex;
                      return (
                        <li key={course.id}>
                          <Link
                            id={`catalog-suggestion-${optionIndex}`}
                            href={`/kelas/${course.slug}`}
                            role="option"
                            aria-selected={isActive}
                            tabIndex={-1}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setActiveIndex(optionIndex)}
                            onClick={closeDropdown}
                            className={cn(
                              "flex items-start justify-between gap-3 rounded-xl border px-2.5 py-2.5 transition-colors",
                              isActive
                                ? "border-ink bg-cream"
                                : "border-transparent hover:bg-cream",
                            )}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-ink">
                                {course.title}
                              </span>
                              <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                                <span className="rounded-full border border-subtle bg-surface px-2 py-0.5 font-medium text-ink">
                                  {course.category}
                                </span>
                                {course.matchReason !== "Judul cocok" ? (
                                  <span>{course.matchReason}</span>
                                ) : null}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-ink">
                              {formatRupiah(finalCoursePrice(course))}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}

              {packages.length > 0 ? (
                <div className="border-b border-ink/10 px-2 py-2">
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Paket
                  </p>
                  <ul>
                    {packages.map((pkg, index) => {
                      const optionIndex = packageOffset + index;
                      const isActive = activeIndex === optionIndex;
                      return (
                        <li key={pkg.id}>
                          <Link
                            id={`catalog-suggestion-${optionIndex}`}
                            href={`/paket/${pkg.slug}`}
                            role="option"
                            aria-selected={isActive}
                            tabIndex={-1}
                            onMouseDown={(event) => event.preventDefault()}
                            onMouseEnter={() => setActiveIndex(optionIndex)}
                            onClick={closeDropdown}
                            className={cn(
                              "flex items-start justify-between gap-3 rounded-xl border px-2.5 py-2.5 transition-colors",
                              isActive
                                ? "border-ink bg-purple/25"
                                : "border-transparent hover:bg-purple/20",
                            )}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-ink">
                                {pkg.title}
                              </span>
                              <span className="mt-1 block truncate text-[11px] text-muted">
                                {pkg.matchReason !== "Judul cocok"
                                  ? pkg.matchReason
                                  : pkg.tagline}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-ink">
                              {formatRupiah(pkg.finalPrice)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}

              {!hasSuggestions ? (
                <div className="px-4 py-4 text-sm text-muted">
                  Tidak ada saran yang cocok. Tekan Enter untuk melihat hasil.
                </div>
              ) : null}
            </>
          )}

          <button
            id={`catalog-suggestion-${allIndex}`}
            type="button"
            role="option"
            aria-selected={activeIndex === allIndex}
            tabIndex={-1}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setActiveIndex(allIndex)}
            onClick={() => selectItem(flatItems[allIndex])}
            className={cn(
              "flex min-h-11 w-full items-center justify-between gap-3 border-t-2 border-ink px-4 py-2.5 text-left text-xs font-semibold text-ink transition-colors",
              activeIndex === allIndex
                ? "bg-ink text-lime"
                : "bg-cream hover:bg-lime",
            )}
          >
            <span className="truncate">
              Lihat semua hasil untuk &quot;{trimmedQuery}&quot;
            </span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
