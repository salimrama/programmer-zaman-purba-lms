import { connection } from "next/server";
import Link from "next/link";
import {
  AdminEmpty,
  AdminPageHeader,
  KpiCard,
} from "@/components/admin";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";

export const instant = false;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function AdminForumPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const category = firstParam(params.category) || "all";

  const courses = await prisma.course.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      chapters: {
        select: {
          id: true,
          materials: {
            select: {
              id: true,
              forumThreads: { select: { isAnsweredByAdmin: true } },
            },
          },
        },
      },
    },
  });

  const categories = Array.from(
    new Set(courses.map((course) => course.category)),
  ).sort();

  const mappedCourses = courses.map((course) => {
    const materialCount = course.chapters.reduce(
      (sum, chapter) => sum + chapter.materials.length,
      0,
    );
    const threads = course.chapters.flatMap((chapter) =>
      chapter.materials.flatMap((material) => material.forumThreads),
    );
    const questionCount = threads.length;
    const pendingCount = threads.filter((thread) => !thread.isAnsweredByAdmin)
      .length;
    return {
      id: course.id,
      title: course.title,
      description: course.description,
      category: course.category,
      chapterCount: course.chapters.length,
      materialCount,
      questionCount,
      pendingCount,
    };
  });

  const totalCourses = mappedCourses.length;
  const totalQuestions = mappedCourses.reduce(
    (sum, course) => sum + course.questionCount,
    0,
  );
  const totalPending = mappedCourses.reduce(
    (sum, course) => sum + course.pendingCount,
    0,
  );

  const safeCategory =
    category === "all" || categories.includes(category) ? category : "all";

  const filteredCourses = mappedCourses.filter((course) => {
    if (
      q &&
      !course.title.toLowerCase().includes(q.toLowerCase()) &&
      !course.description.toLowerCase().includes(q.toLowerCase())
    ) {
      return false;
    }
    if (safeCategory !== "all" && course.category !== safeCategory) {
      return false;
    }
    return true;
  });

  return (
    <div>
      <AdminPageHeader
        eyebrow="Overview / Forum"
        title="Forum"
        description="Pilih kelas untuk melihat pertanyaan siswa berdasarkan bab dan materi."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total kelas"
          value={totalCourses.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Total pertanyaan"
          value={totalQuestions.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Menunggu jawaban"
          value={totalPending.toLocaleString("id-ID")}
        />
      </div>

      <form
        method="get"
        action="/admin/forum"
        className="mt-5 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-[1fr_220px_auto] sm:items-end"
      >
        <Input
          label="Cari kelas"
          name="q"
          defaultValue={q}
          placeholder="Cari nama kelas..."
        />
        <Select
          label="Kategori"
          name="category"
          defaultValue={safeCategory}
          options={[
            { value: "all", label: "Semua kategori" },
            ...categories.map((item) => ({ value: item, label: item })),
          ]}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href="/admin/forum"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="mt-6 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Pilih kelas
        </p>
        <p className="text-sm text-muted">
          {filteredCourses.length.toLocaleString("id-ID")} kelas tersedia
        </p>
      </div>

      <div className="mt-3">
        {filteredCourses.length === 0 ? (
          <AdminEmpty
            title="Tidak ada kelas yang cocok"
            description="Ubah kata kunci atau reset filter untuk melihat semua kelas."
            action={
              <Link
                href="/admin/forum"
                className={cn(buttonVariants({ variant: "coral", size: "sm" }))}
              >
                Reset filter
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredCourses.map((course) => (
              <article
                key={course.id}
                className="flex flex-col justify-between rounded-2xl border-[1.5px] border-ink bg-surface p-5"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg bg-sand px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      {course.category}
                    </span>
                    {course.pendingCount > 0 ? (
                      <span className="rounded-full bg-[#f5ecd7] px-2.5 py-1 text-xs font-semibold text-[#8a5a19]">
                        {course.pendingCount} menunggu
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#e3f1d8] px-2.5 py-1 text-xs font-semibold text-[#265c2b]">
                        Semua terjawab
                      </span>
                    )}
                  </div>
                  <h2 className="mt-3 font-serif text-xl font-semibold tracking-tight text-ink">
                    <Link
                      href={`/admin/forum/${course.id}`}
                      className="hover:underline hover:underline-offset-4"
                    >
                      {course.title}
                    </Link>
                  </h2>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">
                    {course.description}
                  </p>
                  <p className="mt-3 text-xs text-muted">
                    {course.chapterCount} bab · {course.materialCount} materi ·{" "}
                    {course.questionCount} pertanyaan
                  </p>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <p
                    className={cn(
                      "text-xs font-medium",
                      course.pendingCount > 0
                        ? "text-[#8a5a19]"
                        : "text-[#265c2b]",
                    )}
                  >
                    {course.pendingCount > 0
                      ? `${course.pendingCount} pertanyaan menunggu`
                      : "Semua sudah dijawab"}
                  </p>
                  <Link
                    href={`/admin/forum/${course.id}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border-[1.5px] border-ink bg-surface px-4 text-xs font-medium shadow-[2px_2px_0px_#182218] transition-all hover:bg-sand active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                  >
                    Lihat pertanyaan
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
