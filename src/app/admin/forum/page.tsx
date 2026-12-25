import { connection } from "next/server";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import {
  AdminEmpty,
  AdminPageHeader,
  KpiCard,
} from "@/components/admin";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";
import {
  AdminPagination,
  parseAdminPageParam,
  resolveAdminPagination,
} from "@/app/admin/_lib/pagination";

export const instant = false;

const PAGE_SIZE = 12;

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
  const rawCategory = firstParam(params.category) || "all";
  const requestedPage = parseAdminPageParam(params.page);

  const categoryGroups = await prisma.course.groupBy({
    by: ["category"],
    orderBy: { category: "asc" },
    _count: { _all: true },
  });
  const categories = categoryGroups.map((group) => group.category);
  const safeCategory =
    rawCategory === "all" || categories.includes(rawCategory)
      ? rawCategory
      : "all";

  const where: Prisma.CourseWhereInput = {};
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }
  if (safeCategory !== "all") {
    where.category = safeCategory;
  }

  const [totalCourses, totalQuestions, totalPending, filteredTotal] =
    await Promise.all([
      prisma.course.count(),
      prisma.forumThread.count(),
      prisma.forumThread.count({ where: { isAnsweredByAdmin: false } }),
      prisma.course.count({ where }),
    ]);

  const pagination = resolveAdminPagination(
    filteredTotal,
    PAGE_SIZE,
    requestedPage,
  );

  const pageCourses = await prisma.course.findMany({
    where,
    orderBy: { createdAt: "asc" },
    skip: pagination.skip,
    take: PAGE_SIZE,
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
    },
  });
  const courseIds = pageCourses.map((course) => course.id);

  const [chapters, threadGroups] = await Promise.all([
    prisma.chapter.findMany({
      where: { courseId: { in: courseIds } },
      select: {
        courseId: true,
        _count: { select: { materials: true } },
      },
    }),
    prisma.forumThread.groupBy({
      by: ["courseId", "isAnsweredByAdmin"],
      where: { courseId: { in: courseIds } },
      _count: { _all: true },
    }),
  ]);

  const chapterCountByCourse = new Map<string, number>();
  const materialCountByCourse = new Map<string, number>();
  for (const chapter of chapters) {
    chapterCountByCourse.set(
      chapter.courseId,
      (chapterCountByCourse.get(chapter.courseId) ?? 0) + 1,
    );
    materialCountByCourse.set(
      chapter.courseId,
      (materialCountByCourse.get(chapter.courseId) ?? 0) +
        chapter._count.materials,
    );
  }

  const questionCountByCourse = new Map<string, number>();
  const pendingCountByCourse = new Map<string, number>();
  for (const group of threadGroups) {
    questionCountByCourse.set(
      group.courseId,
      (questionCountByCourse.get(group.courseId) ?? 0) + group._count._all,
    );
    if (!group.isAnsweredByAdmin) {
      pendingCountByCourse.set(
        group.courseId,
        (pendingCountByCourse.get(group.courseId) ?? 0) + group._count._all,
      );
    }
  }

  const mappedCourses = pageCourses.map((course) => ({
    id: course.id,
    title: course.title,
    description: course.description,
    category: course.category,
    chapterCount: chapterCountByCourse.get(course.id) ?? 0,
    materialCount: materialCountByCourse.get(course.id) ?? 0,
    questionCount: questionCountByCourse.get(course.id) ?? 0,
    pendingCount: pendingCountByCourse.get(course.id) ?? 0,
  }));

  return (
    <div className="animate-page-enter">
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
          {filteredTotal.toLocaleString("id-ID")} kelas tersedia
        </p>
      </div>

      <div className="mt-3">
        {filteredTotal === 0 ? (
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
            {mappedCourses.map((course) => (
              <article
                key={course.id}
                className="card-3d flex flex-col justify-between rounded-2xl bg-surface p-5"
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
                    className={buttonVariants({
                      variant: "surfaceAdmin",
                      size: "sm",
                      className: "whitespace-nowrap",
                    })}
                  >
                    Lihat pertanyaan
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <AdminPagination
        page={pagination.page}
        pageSize={PAGE_SIZE}
        totalItems={filteredTotal}
        totalPages={pagination.totalPages}
        basePath="/admin/forum"
        filters={{
          q: q || undefined,
          category: safeCategory === "all" ? undefined : safeCategory,
        }}
        itemLabel="kelas"
      />
    </div>
  );
}
