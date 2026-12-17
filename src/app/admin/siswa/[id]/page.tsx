import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminConfirmButton,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
  StatusBadge,
} from "@/components/admin";
import { StudentSummaryCard } from "@/components/admin/StudentSummaryCard";
import { formatRupiah } from "@/lib/utils";
import {
  enrollmentDisplayStatus,
  getStudentOverview,
} from "@/app/admin/siswa/_lib/student-data";
import { formatDateTimeId, formatShortDateId } from "@/app/admin/_lib/format";

export const instant = false;

export default async function AdminStudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const overview = await getStudentOverview(id);
  if (!overview) {
    notFound();
  }
  const { student, enrollments, orders, stats, timeline } = overview;
  const isActive = student.status === "ACTIVE";
  const nextStatus = isActive ? "INACTIVE" : "ACTIVE";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Siswa / Detail siswa"
        title="Detail siswa"
        description={`${student.name} · ${student.email} · Bergabung ${formatShortDateId(student.createdAt)}`}
        actions={
          <AdminConfirmButton
            label={isActive ? "Nonaktifkan" : "Aktifkan"}
            confirmTitle={
              isActive ? "Nonaktifkan akun siswa?" : "Aktifkan akun siswa?"
            }
            confirmDescription={
              isActive
                ? "Siswa tidak akan bisa masuk sampai akun diaktifkan kembali."
                : "Siswa akan bisa kembali masuk dan mengakses kelasnya."
            }
            confirmLabel={isActive ? "Nonaktifkan" : "Aktifkan"}
            endpoint={`/api/admin/students/${student.id}`}
            method="PATCH"
            body={{
              name: student.name,
              phone: student.phone ?? "",
              city: student.city ?? "",
              status: nextStatus,
            }}
            successMessage={
              isActive
                ? "Akun siswa dinonaktifkan"
                : "Akun siswa diaktifkan"
            }
            variant={isActive ? "secondary" : "admin"}
            confirmVariant={isActive ? "danger" : "admin"}
            size="md"
            className={
              isActive
                ? "border-[#a6261e] text-[#a6261e] hover:border-[#a6261e]"
                : undefined
            }
          />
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

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Kelas yang diikuti
            </h2>
            <Link
              href={`/admin/siswa/${student.id}/kelas`}
              className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
            >
              Lihat semua
            </Link>
          </div>
          <AdminTable
            headers={["Kelas", "Status", "Terdaftar", "Progres"]}
            minWidthClass="min-w-[560px]"
          >
            {enrollments.length === 0 ? (
              <AdminTr>
                <AdminTd colSpan={4} className="py-8 text-center text-muted">
                  Siswa belum terdaftar di kelas mana pun.
                </AdminTd>
              </AdminTr>
            ) : (
              enrollments.slice(0, 5).map((enrollment) => (
                <AdminTr key={enrollment.id}>
                  <AdminTd className="font-medium">
                    {enrollment.courseTitle}
                  </AdminTd>
                  <AdminTd>
                    <StatusBadge
                      value={enrollmentDisplayStatus(enrollment)}
                    />
                  </AdminTd>
                  <AdminTd className="whitespace-nowrap text-muted">
                    {formatShortDateId(enrollment.createdAt)}
                  </AdminTd>
                  <AdminTd>
                    <div className="flex min-w-[160px] items-center gap-2">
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
                        {enrollment.completedMaterials}/
                        {enrollment.totalMaterials}
                      </span>
                    </div>
                  </AdminTd>
                </AdminTr>
              ))
            )}
          </AdminTable>
        </section>

        <section className="rounded-2xl border border-subtle bg-surface p-5">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Aktivitas terakhir
          </h2>
          {timeline.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Belum ada aktivitas.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {timeline.map((event, index) => (
                <li key={`${event.label}-${index}`} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-olive"
                  />
                  <div className="min-w-0">
                    <p className="text-sm text-ink">{event.label}</p>
                    <p className="text-xs text-muted">
                      {formatDateTimeId(event.date)}
                    </p>
                    {event.detail && (
                      <p className="text-xs text-muted">{event.detail}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="mt-7">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Riwayat pesanan
          </h2>
          <Link
            href={`/admin/siswa/${student.id}/pesanan`}
            className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
          >
            Lihat semua pesanan
          </Link>
        </div>
        <AdminTable
          headers={[
            "Invoice",
            "Produk",
            "Status",
            "Total",
            "Tanggal",
            "Aksi",
          ]}
        >
          {orders.length === 0 ? (
            <AdminTr>
              <AdminTd colSpan={6} className="py-8 text-center text-muted">
                Belum ada pesanan dari siswa ini.
              </AdminTd>
            </AdminTr>
          ) : (
            orders.slice(0, 5).map((order) => (
              <AdminTr key={order.id}>
                <AdminTd className="font-semibold">
                  {order.invoiceNumber}
                </AdminTd>
                <AdminTd>{order.productTitle}</AdminTd>
                <AdminTd>
                  <StatusBadge value={order.status} />
                </AdminTd>
                <AdminTd className="whitespace-nowrap font-medium">
                  {formatRupiah(order.totalAmount)}
                </AdminTd>
                <AdminTd className="whitespace-nowrap text-muted">
                  {formatShortDateId(order.createdAt)}
                </AdminTd>
                <AdminTd>
                  <Link
                    href={`/admin/pesanan/${encodeURIComponent(order.invoiceNumber)}`}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
                  >
                    Lihat detail
                  </Link>
                </AdminTd>
              </AdminTr>
            ))
          )}
        </AdminTable>
      </section>
    </div>
  );
}
