import { connection } from "next/server";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
  StatusBadge,
} from "@/components/admin";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn, formatRupiah } from "@/lib/utils";
import { COURSE_CATEGORY_OPTIONS } from "@/app/admin/_lib/constants";
import { effectiveCoursePrice } from "@/app/admin/_lib/format";
import {
  AdminPagination,
  parseAdminPageParam,
  resolveAdminPagination,
} from "@/app/admin/_lib/pagination";

export const instant = false;

const PAGE_SIZE = 20;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function AdminCoursesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const category = firstParam(params.category) || "all";
  const status = firstParam(params.status) || "all";
  const requestedPage = parseAdminPageParam(params.page);

  const where: Prisma.CourseWhereInput = {};
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { code: { contains: q, mode: "insensitive" } },
    ];
  }
  if (
    category !== "all" &&
    (COURSE_CATEGORY_OPTIONS as readonly string[]).includes(category)
  ) {
    where.category = category;
  }
  if (status === "DRAFT" || status === "PUBLISHED") {
    where.status = status;
  }

  const hasActiveFilter = Boolean(q) || category !== "all" || status !== "all";

  const [filteredTotal, totalCourses, activeCourses, totalStudents] =
    await Promise.all([
      prisma.course.count({ where }),
      prisma.course.count(),
      prisma.course.count({ where: { status: "PUBLISHED" } }),
      prisma.user.count({ where: { role: "STUDENT" } }),
    ]);

  const pagination = resolveAdminPagination(
    filteredTotal,
    PAGE_SIZE,
    requestedPage,
  );

  const courses = await prisma.course.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: pagination.skip,
    take: PAGE_SIZE,
    select: {
      id: true,
      code: true,
      slug: true,
      title: true,
      category: true,
      price: true,
      discountPrice: true,
      status: true,
      chapters: {
        select: {
          _count: { select: { materials: true } },
        },
      },
      _count: {
        select: {
          enrollments: { where: { status: "ACTIVE" } },
        },
      },
    },
  });

  const safeCategory = [
    "all",
    ...COURSE_CATEGORY_OPTIONS,
  ].includes(category)
    ? category
    : "all";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview"
        title="Kelas"
        description="Kelola kelas, materi, dan harga."
        actions={
          <Link
            href="/admin/kelas/tambah"
            className={cn(buttonVariants({ variant: "coral", size: "md" }))}
          >
            Tambah kelas
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total kelas"
          value={totalCourses.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Kelas aktif"
          value={activeCourses.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Total siswa"
          value={totalStudents.toLocaleString("id-ID")}
        />
      </div>

      <form
        method="get"
        action="/admin/kelas"
        className="mt-5 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_200px_180px_auto] lg:items-end"
      >
        <Input
          label="Cari kelas"
          name="q"
          defaultValue={q}
          placeholder="Cari nama atau kode kelas..."
        />
        <Select
          label="Kategori"
          name="category"
          defaultValue={safeCategory}
          options={[
            { value: "all", label: "Semua kategori" },
            ...COURSE_CATEGORY_OPTIONS.map((item) => ({
              value: item,
              label: item,
            })),
          ]}
        />
        <Select
          label="Status"
          name="status"
          defaultValue={
            status === "DRAFT" || status === "PUBLISHED" ? status : "all"
          }
          options={[
            { value: "all", label: "Semua status" },
            { value: "PUBLISHED", label: "Terbit" },
            { value: "DRAFT", label: "Draft" },
          ]}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href="/admin/kelas"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="mt-5">
        {filteredTotal === 0 ? (
          hasActiveFilter ? (
            <AdminEmpty
              title="Tidak ada kelas yang cocok"
              description="Ubah kata kunci atau reset filter untuk melihat semua kelas."
              action={
                <Link
                  href="/admin/kelas"
                  className={cn(
                    buttonVariants({ variant: "secondary", size: "sm" }),
                  )}
                >
                  Reset filter
                </Link>
              }
            />
          ) : (
            <AdminEmpty
              title="Belum ada kelas"
              description="Mulai susun katalog dengan menambahkan kelas pertama beserta bab dan materinya."
              action={
                <Link
                  href="/admin/kelas/tambah"
                  className={cn(buttonVariants({ variant: "coral", size: "md" }))}
                >
                  Tambah kelas
                </Link>
              }
            />
          )
        ) : (
          <AdminTable
            headers={[
              "Nama kelas",
              "Kategori",
              "Harga",
              "Siswa",
              "Bab",
              "Materi",
              "Status",
              "Aksi",
            ]}
          >
            {courses.map((course) => {
              const materialsCount = course.chapters.reduce(
                (sum, chapter) => sum + chapter._count.materials,
                0,
              );
              const effectivePrice = effectiveCoursePrice(course);
              return (
                <AdminTr key={course.id}>
                  <AdminTd>
                    <p className="font-medium">{course.title}</p>
                    <p className="text-xs text-muted">{course.code}</p>
                  </AdminTd>
                  <AdminTd className="text-muted">{course.category}</AdminTd>
                  <AdminTd className="whitespace-nowrap">
                    {formatRupiah(effectivePrice)}
                    {course.discountPrice !== null && (
                      <span className="block text-xs text-muted line-through">
                        {formatRupiah(course.price)}
                      </span>
                    )}
                  </AdminTd>
                  <AdminTd>
                    {course._count.enrollments.toLocaleString("id-ID")}
                  </AdminTd>
                  <AdminTd>{course.chapters.length}</AdminTd>
                  <AdminTd>{materialsCount}</AdminTd>
                  <AdminTd>
                    <StatusBadge value={course.status} />
                  </AdminTd>
                  <AdminTd>
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/admin/kelas/${course.id}/edit`}
                        className={buttonVariants({
                          variant: "surfaceAdmin",
                          size: "sm",
                          className: "whitespace-nowrap",
                        })}
                      >
                        Edit kelas
                      </Link>
                      <Link
                        href={`/kelas/${course.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
                      >
                        Lihat
                      </Link>
                    </div>
                  </AdminTd>
                </AdminTr>
              );
            })}
          </AdminTable>
        )}
      </div>

      <AdminPagination
        page={pagination.page}
        pageSize={PAGE_SIZE}
        totalItems={filteredTotal}
        totalPages={pagination.totalPages}
        basePath="/admin/kelas"
        filters={{
          q: q || undefined,
          category: safeCategory === "all" ? undefined : safeCategory,
          status:
            status === "DRAFT" || status === "PUBLISHED" ? status : undefined,
        }}
        itemLabel="kelas"
      />
    </div>
  );
}
