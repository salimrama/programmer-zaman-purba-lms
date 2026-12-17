import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
  StatusBadge,
} from "@/components/admin";
import { StudentSummaryCard } from "@/components/admin/StudentSummaryCard";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { cn, formatRupiah } from "@/lib/utils";
import {
  enrollmentDisplayStatus,
  getStudentOverview,
} from "@/app/admin/siswa/_lib/student-data";
import { formatShortDateId } from "@/app/admin/_lib/format";

export const instant = false;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function AdminStudentClassesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const overview = await getStudentOverview(id);
  if (!overview) {
    notFound();
  }
  const { student, enrollments, stats } = overview;
  const q = firstParam(query.q).trim();
  const statusFilter = firstParam(query.status) || "all";
  const categoryFilter = firstParam(query.category) || "all";

  const categories = Array.from(
    new Set(enrollments.map((enrollment) => enrollment.courseCategory)),
  ).sort();

  const filtered = enrollments.filter((enrollment) => {
    if (
      q &&
      !enrollment.courseTitle.toLowerCase().includes(q.toLowerCase()) &&
      !enrollment.courseCategory.toLowerCase().includes(q.toLowerCase())
    ) {
      return false;
    }
    if (
      statusFilter !== "all" &&
      enrollmentDisplayStatus(enrollment).toLowerCase() !==
        statusFilter.toLowerCase()
    ) {
      return false;
    }
    if (categoryFilter !== "all" && enrollment.courseCategory !== categoryFilter) {
      return false;
    }
    return true;
  });

  const safeStatus = ["all", "active", "completed", "revoked"].includes(
    statusFilter,
  )
    ? statusFilter
    : "all";
  const safeCategory =
    categoryFilter === "all" || categories.includes(categoryFilter)
      ? categoryFilter
      : "all";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Siswa / Detail siswa / Kelas"
        title="Kelas siswa"
        description={`${student.name} · ${student.email} · ${enrollments.length} kelas terdaftar`}
        actions={
          <Link
            href={`/admin/siswa/${student.id}`}
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke detail
          </Link>
        }
      />

      <StudentSummaryCard student={student} />

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Kelas aktif"
          value={stats.activeClasses.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Kelas selesai"
          value={stats.completedClasses.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Total pesanan"
          value={stats.totalOrders.toLocaleString("id-ID")}
        />
        <KpiCard label="Total belanja" value={formatRupiah(stats.totalSpent)} />
      </div>

      <form
        method="get"
        action={`/admin/siswa/${student.id}/kelas`}
        className="mt-5 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_180px_200px_auto] lg:items-end"
      >
        <Input
          label="Cari kelas"
          name="q"
          defaultValue={q}
          placeholder="Cari nama atau kategori kelas..."
        />
        <Select
          label="Status"
          name="status"
          defaultValue={safeStatus}
          options={[
            { value: "all", label: "Semua status" },
            { value: "active", label: "Aktif" },
            { value: "completed", label: "Selesai" },
            { value: "revoked", label: "Dicabut" },
          ]}
        />
        <Select
          label="Kategori"
          name="category"
          defaultValue={safeCategory}
          options={[
            { value: "all", label: "Semua kategori" },
            ...categories.map((category) => ({
              value: category,
              label: category,
            })),
          ]}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href={`/admin/siswa/${student.id}/kelas`}
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="mt-5">
        {filtered.length === 0 ? (
          <AdminEmpty
            title="Tidak ada kelas yang cocok"
            description="Ubah kata kunci atau reset filter untuk melihat seluruh kelas siswa."
            action={
              <Link
                href={`/admin/siswa/${student.id}/kelas`}
                className={cn(buttonVariants({ variant: "coral", size: "sm" }))}
              >
                Reset filter
              </Link>
            }
          />
        ) : (
          <AdminTable
            headers={[
              "Kelas",
              "Kategori",
              "Status",
              "Progres",
              "Terdaftar",
            ]}
          >
            {filtered.map((enrollment) => (
              <AdminTr key={enrollment.id}>
                <AdminTd className="font-medium">
                  {enrollment.courseTitle}
                </AdminTd>
                <AdminTd className="text-muted">
                  {enrollment.courseCategory}
                </AdminTd>
                <AdminTd>
                  <StatusBadge value={enrollmentDisplayStatus(enrollment)} />
                </AdminTd>
                <AdminTd>
                  <div className="flex min-w-[180px] items-center gap-2">
                    <div
                      className="h-2 w-24 overflow-hidden rounded-full bg-sand"
                      role="progressbar"
                      aria-label={`Progres ${enrollment.courseTitle}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={enrollment.progressPercent}
                    >
                      <div
                        className="h-full rounded-full bg-[#265c2b]"
                        style={{
                          width: `${Math.min(Math.max(enrollment.progressPercent, 0), 100)}%`,
                        }}
                      />
                    </div>
                    <span className="text-xs text-muted">
                      {enrollment.completedMaterials}/{enrollment.totalMaterials}
                    </span>
                  </div>
                </AdminTd>
                <AdminTd className="whitespace-nowrap text-muted">
                  {formatShortDateId(enrollment.createdAt)}
                </AdminTd>
              </AdminTr>
            ))}
          </AdminTable>
        )}
      </div>
    </div>
  );
}
