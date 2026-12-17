import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { PublicLoading } from "../_components/PublicLoading";
import { StackedCards } from "../_components/StackedCards";
import { isCatalogCategory, type CatalogFilter } from "../_lib/catalog";
import { CourseCatalog, type CatalogCourse } from "./CourseCatalog";

export const metadata = {
  title: "Semua kelas",
};

interface KelasPageProps {
  searchParams: Promise<{
    q?: string | string[];
    kategori?: string | string[];
  }>;
}

async function KelasContent({ searchParams }: KelasPageProps) {
  await connection();
  const params = await searchParams;
  const queryValue = Array.isArray(params.q) ? params.q[0] : params.q;
  const categoryValue = Array.isArray(params.kategori)
    ? params.kategori[0]
    : params.kategori;

  const initialQuery =
    typeof queryValue === "string" ? queryValue.trim().slice(0, 100) : "";
  const initialCategory: CatalogFilter =
    typeof categoryValue === "string" && isCatalogCategory(categoryValue)
      ? categoryValue
      : "Semua";

  const courses = await prisma.course.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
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

  const catalogCourses: CatalogCourse[] = courses.map((course) => ({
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
    <div className="mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-12">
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

      <div className="mt-10 sm:mt-14">
        <CourseCatalog
          courses={catalogCourses}
          initialQuery={initialQuery}
          initialCategory={initialCategory}
        />
      </div>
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
