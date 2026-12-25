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
import { cn } from "@/lib/utils";
import { formatShortDateId } from "@/app/admin/_lib/format";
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

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const status = firstParam(params.status) || "all";
  const courseId = firstParam(params.courseId) || "all";
  const requestedPage = parseAdminPageParam(params.page);

  const where: Prisma.UserWhereInput = { role: "STUDENT" };
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { code: { contains: q, mode: "insensitive" } },
    ];
  }
  if (status === "ACTIVE" || status === "INACTIVE" || status === "SUSPENDED") {
    where.status = status;
  }
  if (courseId !== "all") {
    where.enrollments = { some: { courseId } };
  }

  const hasActiveFilter = Boolean(q) || status !== "all" || courseId !== "all";

  const now = new Date();
  const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    courses,
    filteredTotal,
    totalStudents,
    activeStudents,
    newStudents,
  ] = await Promise.all([
    prisma.course.findMany({
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
    prisma.user.count({ where }),
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.user.count({ where: { role: "STUDENT", status: "ACTIVE" } }),
    prisma.user.count({
      where: { role: "STUDENT", createdAt: { gte: last7Days } },
    }),
  ]);

  const pagination = resolveAdminPagination(
    filteredTotal,
    PAGE_SIZE,
    requestedPage,
  );

  const students = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: pagination.skip,
    take: PAGE_SIZE,
    select: {
      id: true,
      code: true,
      name: true,
      email: true,
      status: true,
      createdAt: true,
      enrollments: {
        where: { status: "ACTIVE" },
        select: { course: { select: { title: true } } },
      },
    },
  });

  const safeStatus = ["all", "ACTIVE", "INACTIVE", "SUSPENDED"].includes(status)
    ? status
    : "all";
  const safeCourseId =
    courseId === "all" || courses.some((course) => course.id === courseId)
      ? courseId
      : "all";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management"
        title="Siswa"
        description="Kelola data siswa, kelas, dan status akun."
        actions={
          <Link
            href="/admin/siswa/tambah"
            className={cn(buttonVariants({ variant: "coral", size: "md" }))}
          >
            Tambah siswa
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total siswa"
          value={totalStudents.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Siswa aktif"
          value={activeStudents.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Siswa baru (7 hari)"
          value={newStudents.toLocaleString("id-ID")}
        />
      </div>

      <form
        method="get"
        action="/admin/siswa"
        className="mt-5 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_180px_220px_auto] lg:items-end"
      >
        <Input
          label="Cari nama atau email siswa"
          name="q"
          defaultValue={q}
          placeholder="Cari nama, email, atau kode siswa..."
        />
        <Select
          label="Status"
          name="status"
          defaultValue={safeStatus}
          options={[
            { value: "all", label: "Semua status" },
            { value: "ACTIVE", label: "Aktif" },
            { value: "INACTIVE", label: "Nonaktif" },
            { value: "SUSPENDED", label: "Ditangguhkan" },
          ]}
        />
        <Select
          label="Kelas"
          name="courseId"
          defaultValue={safeCourseId}
          options={[
            { value: "all", label: "Semua kelas" },
            ...courses.map((course) => ({
              value: course.id,
              label: course.title,
            })),
          ]}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href="/admin/siswa"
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
              title="Tidak ada siswa yang cocok"
              description="Ubah kata kunci atau reset filter untuk melihat semua siswa."
              action={
                <Link
                  href="/admin/siswa"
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
              title="Belum ada siswa"
              description="Siswa yang mendaftar atau ditambahkan manual akan tampil di sini."
              action={
                <Link
                  href="/admin/siswa/tambah"
                  className={cn(buttonVariants({ variant: "coral", size: "md" }))}
                >
                  Tambah siswa
                </Link>
              }
            />
          )
        ) : (
          <AdminTable
            headers={[
              "Nama",
              "Email",
              "Kelas aktif",
              "Terdaftar",
              "Status",
              "Aksi",
            ]}
          >
            {students.map((student) => {
              const activeCourses =
                student.enrollments
                  .map((enrollment) => enrollment.course.title)
                  .join(", ") || "-";
              return (
                <AdminTr key={student.id}>
                  <AdminTd>
                    <p className="font-medium">{student.name}</p>
                    <p className="text-xs text-muted">{student.code}</p>
                  </AdminTd>
                  <AdminTd className="text-muted">{student.email}</AdminTd>
                  <AdminTd className="max-w-[220px] truncate">
                    {activeCourses}
                  </AdminTd>
                  <AdminTd className="whitespace-nowrap text-muted">
                    {formatShortDateId(student.createdAt)}
                  </AdminTd>
                  <AdminTd>
                    <StatusBadge value={student.status} />
                  </AdminTd>
                  <AdminTd>
                    <Link
                      href={`/admin/siswa/${student.id}`}
                      className={buttonVariants({
                        variant: "surfaceAdmin",
                        size: "sm",
                        className: "whitespace-nowrap",
                      })}
                    >
                      Detail
                    </Link>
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
        basePath="/admin/siswa"
        filters={{
          q: q || undefined,
          status: safeStatus === "all" ? undefined : safeStatus,
          courseId: safeCourseId === "all" ? undefined : safeCourseId,
        }}
        itemLabel="siswa"
      />
    </div>
  );
}
