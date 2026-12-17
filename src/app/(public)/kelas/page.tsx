import { Suspense } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { PublicLoading } from "../_components/PublicLoading";
import { StackedCards } from "../_components/StackedCards";
import {
  searchCatalog,
  type CatalogSearchPackage,
} from "../_lib/catalog-search";
import {
  CATALOG_PAGE_SIZE,
  isCatalogCategory,
  type CatalogFilter,
} from "../_lib/catalog";
import { CourseCatalog, type CatalogCourse } from "./CourseCatalog";

export const metadata = {
  title: "Semua kelas",
};

interface KelasPageProps {
  searchParams: Promise<{
    q?: string | string[];
    kategori?: string | string[];
    page?: string | string[];
  }>;
}

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

async function KelasContent({ searchParams }: KelasPageProps) {
  await connection();
  const params = await searchParams;
  const initialQuery = firstParam(params.q).trim().slice(0, 100);
  const categoryValue = firstParam(params.kategori);
  const initialCategory: CatalogFilter = isCatalogCategory(categoryValue)
    ? categoryValue
    : "Semua";
  const rawPage = Number(firstParam(params.page));
  const requestedPage = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  let catalogCourses: CatalogCourse[] = [];
  let totalFiltered = 0;
  let totalPublished = 0;
  let isFuzzyMatch = false;
  let suggestedCategories: string[] = [];
  let relatedPackages: CatalogSearchPackage[] = [];

  if (initialQuery) {
    const [publishedCount, searchResult] = await Promise.all([
      prisma.course.count({ where: { status: "PUBLISHED" } }),
      searchCatalog({
        query: initialQuery,
        category: initialCategory === "Semua" ? null : initialCategory,
        courseLimit: null,
        packageLimit: 3,
      }),
    ]);
    totalPublished = publishedCount;
    totalFiltered = searchResult.totalCourses;
    isFuzzyMatch = searchResult.isFuzzyMatch;
    suggestedCategories = searchResult.categories;
    relatedPackages = searchResult.packages;

    const totalPagesForQuery = Math.max(
      1,
      Math.ceil(totalFiltered / CATALOG_PAGE_SIZE),
    );
    const pageForQuery = Math.min(requestedPage, totalPagesForQuery);
    const start = (pageForQuery - 1) * CATALOG_PAGE_SIZE;
    catalogCourses = searchResult.courses
      .slice(start, start + CATALOG_PAGE_SIZE)
      .map((course) => ({
        id: course.id,
        slug: course.slug,
        title: course.title,
        category: course.category,
        level: course.level,
        price: course.price,
        discountPrice: course.discountPrice,
        cardTheme: course.cardTheme,
      }));

    const totalPages = totalPagesForQuery;

    return (
      <CatalogView
        catalogCourses={catalogCourses}
        totalFiltered={totalFiltered}
        totalPublished={totalPublished}
        initialQuery={initialQuery}
        initialCategory={initialCategory}
        page={pageForQuery}
        totalPages={totalPages}
        isFuzzyMatch={isFuzzyMatch}
        suggestedCategories={suggestedCategories}
        relatedPackages={relatedPackages}
      />
    );
  }

  const where: Prisma.CourseWhereInput = {
    status: "PUBLISHED",
    ...(initialCategory !== "Semua" ? { category: initialCategory } : {}),
  };

  const [publishedCount, filteredCount] = await Promise.all([
    prisma.course.count({ where: { status: "PUBLISHED" } }),
    prisma.course.count({ where }),
  ]);
  totalPublished = publishedCount;
  totalFiltered = filteredCount;

  const totalPages = Math.max(
    1,
    Math.ceil(totalFiltered / CATALOG_PAGE_SIZE),
  );
  const page = Math.min(requestedPage, totalPages);

  const courses = await prisma.course.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * CATALOG_PAGE_SIZE,
    take: CATALOG_PAGE_SIZE,
    select: {
      id: true,
      slug: true,
      title: true,
      category: true,
      level: true,
      price: true,
      discountPrice: true,
      cardTheme: true,
    },
  });

  catalogCourses = courses.map((course) => ({
    id: course.id,
    slug: course.slug,
    title: course.title,
    category: course.category,
    level: course.level,
    price: course.price,
    discountPrice: course.discountPrice,
    cardTheme: course.cardTheme,
  }));

  return (
    <CatalogView
      catalogCourses={catalogCourses}
      totalFiltered={totalFiltered}
      totalPublished={totalPublished}
      initialQuery={initialQuery}
      initialCategory={initialCategory}
      page={page}
      totalPages={totalPages}
      isFuzzyMatch={isFuzzyMatch}
      suggestedCategories={suggestedCategories}
      relatedPackages={relatedPackages}
    />
  );
}

interface CatalogViewProps {
  catalogCourses: CatalogCourse[];
  totalFiltered: number;
  totalPublished: number;
  initialQuery: string;
  initialCategory: CatalogFilter;
  page: number;
  totalPages: number;
  isFuzzyMatch: boolean;
  suggestedCategories: string[];
  relatedPackages: CatalogSearchPackage[];
}

function CatalogView({
  catalogCourses,
  totalFiltered,
  totalPublished,
  initialQuery,
  initialCategory,
  page,
  totalPages,
  isFuzzyMatch,
  suggestedCategories,
  relatedPackages,
}: CatalogViewProps) {
  return (
    <div className="animate-page-enter mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-12">
      <header className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Katalog
          </p>
          <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
            Semua kelas
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            Belajar coding terstruktur: dari fundamental, lalu framework, sampai
            proyek nyata yang bisa kamu bangun sendiri.
          </p>
        </div>
        <StackedCards
          eyebrow="Kategori populer"
          title="AI Agent"
          ariaLabel="Ilustrasi kategori populer AI Agent"
        />
      </header>

      <CourseCatalog
        courses={catalogCourses}
        totalCourses={totalFiltered}
        totalPublished={totalPublished}
        initialQuery={initialQuery}
        initialCategory={initialCategory}
        page={page}
        totalPages={totalPages}
        isFuzzyMatch={isFuzzyMatch}
        suggestedCategories={suggestedCategories}
        relatedPackages={relatedPackages}
      />
    </div>
  );
}

export default function KelasPage({ searchParams }: KelasPageProps) {
  return (
    <Suspense fallback={<PublicLoading label="Memuat katalog kelas..." />}>
      <KelasContent searchParams={searchParams} />
    </Suspense>
  );
}
