import { connection } from "next/server";
import Link from "next/link";
import {
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
  StatusBadge,
} from "@/components/admin";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { formatRupiah, cn } from "@/lib/utils";
import {
  formatDateTimeId,
  formatShortDateId,
} from "@/app/admin/_lib/format";

export const instant = false;

const REVENUE_STATUSES = [
  "APPROVED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUND_REJECTED",
] as const;

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function productName(order: {
  course: { title: string } | null;
  package: { title: string } | null;
}) {
  return order.course?.title ?? order.package?.title ?? "Produk tidak tersedia";
}

export default async function AdminDashboardPage() {
  await connection();
  const now = new Date();
  const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalStudents,
    studentsThisMonth,
    newStudentsLast7Days,
    ordersTotal,
    newOrdersLast7Days,
    pendingVerificationCount,
    revenueLast30Days,
    pendingEmailCount,
    sentEmailCount,
    failedEmailCount,
    emailLogs,
    recentOrders,
    recentAuditLogs,
    activeCourseCount,
    certificateCount,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT" } }),
    prisma.user.count({
      where: { role: "STUDENT", createdAt: { gte: startOfMonth(now) } },
    }),
    prisma.user.count({
      where: { role: "STUDENT", createdAt: { gte: last7Days } },
    }),
    prisma.order.count(),
    prisma.order.count({ where: { createdAt: { gte: last7Days } } }),
    prisma.order.count({ where: { status: "PENDING_VERIFICATION" } }),
    prisma.order.aggregate({
      _sum: { totalAmount: true },
      where: {
        status: { in: [...REVENUE_STATUSES] },
        verifiedAt: { gte: last30Days },
      },
    }),
    prisma.emailLog.count({ where: { status: "PENDING" } }),
    prisma.emailLog.count({ where: { status: "SENT" } }),
    prisma.emailLog.count({ where: { status: "FAILED" } }),
    prisma.emailLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        template: true,
        recipient: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        totalAmount: true,
        createdAt: true,
        course: { select: { title: true } },
        package: { select: { title: true } },
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        actor: { select: { name: true } },
      },
    }),
    prisma.course.count({ where: { status: "PUBLISHED" } }),
    prisma.certificate.count(),
  ]);

  const revenueAmount = revenueLast30Days._sum.totalAmount ?? 0;
  const totalEmails = pendingEmailCount + sentEmailCount + failedEmailCount;

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="Ringkasan operasional hari ini."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total siswa"
          value={totalStudents.toLocaleString("id-ID")}
          hint={`+${studentsThisMonth.toLocaleString("id-ID")} bulan ini`}
          highlight
        />
        <KpiCard
          label="Pesanan baru"
          value={newOrdersLast7Days.toLocaleString("id-ID")}
          hint={`${pendingVerificationCount.toLocaleString("id-ID")} menunggu verifikasi`}
        />
        <KpiCard
          label="Pendapatan 30 hari"
          value={formatRupiah(revenueAmount)}
          hint="30 hari terakhir"
        />
        <KpiCard
          label="Antrean email"
          value={pendingEmailCount.toLocaleString("id-ID")}
          hint={`${failedEmailCount.toLocaleString("id-ID")} gagal, perlu cek`}
        />
      </div>

      <section className="mt-6 rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
        <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
          <div>
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Antrean email
            </h2>
            <p className="mt-1 text-sm text-muted">Status pengiriman terbaru.</p>
            <div className="mt-4 space-y-3">
              <div className="rounded-xl border-[1.5px] border-ink bg-surface p-3.5">
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-coral"
                  />
                  Menunggu
                </p>
                <p className="mt-1 font-serif text-3xl font-semibold text-ink">
                  {pendingEmailCount.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-xl border-[1.5px] border-ink bg-surface p-3.5">
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-[#265c2b]"
                  />
                  Terkirim
                </p>
                <p className="mt-1 font-serif text-3xl font-semibold text-ink">
                  {sentEmailCount.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-xl border-[1.5px] border-ink bg-surface p-3.5">
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-[#a6261e]"
                  />
                  Gagal
                </p>
                <p className="mt-1 font-serif text-3xl font-semibold text-ink">
                  {failedEmailCount.toLocaleString("id-ID")}
                </p>
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <AdminTable
              headers={["Template", "Tujuan", "Status", "Waktu"]}
              minWidthClass="min-w-[560px]"
            >
              {emailLogs.length === 0 ? (
                <AdminTr>
                  <AdminTd colSpan={4} className="py-10 text-center text-muted">
                    Belum ada log email. Pengiriman email akan tercatat di sini.
                  </AdminTd>
                </AdminTr>
              ) : (
                emailLogs.map((log) => (
                  <AdminTr key={log.id}>
                    <AdminTd className="font-medium">{log.template}</AdminTd>
                    <AdminTd className="text-muted">{log.recipient}</AdminTd>
                    <AdminTd>
                      <StatusBadge value={log.status} />
                    </AdminTd>
                    <AdminTd className="whitespace-nowrap text-muted">
                      {formatDateTimeId(log.createdAt)}
                    </AdminTd>
                  </AdminTr>
                ))
              )}
            </AdminTable>
            <p className="mt-2 text-xs text-muted">
              Total {totalEmails.toLocaleString("id-ID")} email tercatat di
              sistem.
            </p>
          </div>
        </div>
      </section>

      <section className="mt-7">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Pesanan terbaru
          </h2>
          <Link
            href="/admin/pesanan"
            className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
          >
            Lihat semua
          </Link>
        </div>
        <AdminTable
          headers={[
            "Invoice",
            "Produk",
            "Tanggal",
            "Status",
            "Total",
            "Aksi",
          ]}
        >
          {recentOrders.length === 0 ? (
            <AdminTr>
              <AdminTd colSpan={6} className="py-10 text-center text-muted">
                Belum ada pesanan. Pesanan siswa akan muncul di sini.
              </AdminTd>
            </AdminTr>
          ) : (
            recentOrders.map((order) => (
              <AdminTr key={order.id}>
                <AdminTd className="font-semibold">{order.invoiceNumber}</AdminTd>
                <AdminTd>{productName(order)}</AdminTd>
                <AdminTd className="whitespace-nowrap text-muted">
                  {formatShortDateId(order.createdAt)}
                </AdminTd>
                <AdminTd>
                  <StatusBadge value={order.status} />
                </AdminTd>
                <AdminTd className="whitespace-nowrap font-medium">
                  {formatRupiah(order.totalAmount)}
                </AdminTd>
                <AdminTd>
                  <Link
                    href={`/admin/pesanan/${order.invoiceNumber}`}
                    className={cn(
                      buttonVariants({ variant: "admin", size: "sm" }),
                      "whitespace-nowrap",
                    )}
                  >
                    Buka detail
                  </Link>
                </AdminTd>
              </AdminTr>
            ))
          )}
        </AdminTable>
        {ordersTotal === 0 && (
          <p className="mt-2 text-xs text-muted">
            Belum ada transaksi tercatat. Statistik akan terisi setelah pesanan
            pertama masuk.
          </p>
        )}
      </section>

      <div className="mt-7 grid gap-5 lg:grid-cols-[1fr_320px]">
        <section className="rounded-2xl border border-subtle bg-surface p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Aktivitas terbaru
            </h2>
            <Link
              href="/admin/audit-log"
              className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
            >
              Lihat audit log
            </Link>
          </div>
          {recentAuditLogs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-subtle px-4 py-8 text-center text-sm text-muted">
              Belum ada aktivitas admin yang tercatat.
            </p>
          ) : (
            <ul className="divide-y divide-subtle">
              {recentAuditLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-olive"
                    />
                    <div className="min-w-0">
                      <p className="text-sm text-ink">
                        <span className="font-medium">{log.action}</span>{" "}
                        <span className="text-muted">· {log.target}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{log.detail}</p>
                    </div>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-xs text-muted">
                    {formatDateTimeId(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border-[1.5px] border-ink bg-lime p-5">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Ringkasan
          </h2>
          <dl className="mt-4 space-y-3 text-sm text-ink">
            <div className="flex items-center justify-between gap-3">
              <dt>Kelas aktif</dt>
              <dd className="font-serif text-2xl font-semibold">
                {activeCourseCount.toLocaleString("id-ID")}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt>Siswa baru (7 hari)</dt>
              <dd className="font-serif text-2xl font-semibold">
                {newStudentsLast7Days.toLocaleString("id-ID")}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt>Sertifikat diterbitkan</dt>
              <dd className="font-serif text-2xl font-semibold">
                {certificateCount.toLocaleString("id-ID")}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
