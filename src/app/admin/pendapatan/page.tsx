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
import { formatDateTimeId } from "@/app/admin/_lib/format";

export const instant = false;

const REVENUE_STATUSES = [
  "APPROVED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUND_REJECTED",
] as const;

const VERIFIED_STATUSES = [...REVENUE_STATUSES, "REFUNDED"] as const;

const STATUS_LABELS: Record<string, string> = {
  APPROVED: "Disetujui",
  REFUND_REQUESTED: "Refund diminta",
  REFUND_PROCESSING: "Refund diproses",
  REFUNDED: "Direfund",
  REFUND_REJECTED: "Refund ditolak",
};

const PAGE_SIZE = 20;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export default async function AdminRevenuePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const accountId = firstParam(params.accountId) || "all";
  const courseId = firstParam(params.courseId) || "all";
  const status = firstParam(params.status) || "all";
  const rawPage = Number(firstParam(params.page));
  const requestedPage = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const where: Prisma.OrderWhereInput = {
    status: { in: [...VERIFIED_STATUSES] },
    verifiedAt: { not: null },
  };
  if (q) {
    where.OR = [
      { invoiceNumber: { contains: q, mode: "insensitive" } },
      { user: { name: { contains: q, mode: "insensitive" } } },
      { user: { email: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (accountId !== "all") {
    where.bankAccountId = accountId;
  }
  if (courseId !== "all") {
    where.courseId = courseId;
  }
  if (
    status !== "all" &&
    (VERIFIED_STATUSES as readonly string[]).includes(status)
  ) {
    where.status = status as Prisma.OrderWhereInput["status"];
  }

  const hasActiveFilter =
    Boolean(q) ||
    accountId !== "all" ||
    courseId !== "all" ||
    status !== "all";

  const now = new Date();
  const monthStart = startOfMonth(now);

  const [totalOrders, accounts, courses] = await Promise.all([
    prisma.order.count({ where }),
    prisma.bankAccount.findMany({
      orderBy: { bankName: "asc" },
      select: { id: true, bankName: true, accountNumber: true },
    }),
    prisma.course.findMany({
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalOrders / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const revenueWhere: Prisma.OrderWhereInput = {
    ...where,
    status: { in: [...REVENUE_STATUSES] },
  };

  const [
    orders,
    totalRevenue,
    monthRevenue,
    pendingRevenue,
    filteredRevenue,
    filteredPaidCount,
  ] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { verifiedAt: "desc" },
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        totalAmount: true,
        verifiedAt: true,
        createdAt: true,
        bankAccount: { select: { bankName: true, accountNumber: true } },
        user: { select: { name: true, email: true } },
        course: { select: { title: true } },
        package: { select: { title: true } },
      },
    }),
    prisma.order.aggregate({
      _sum: { totalAmount: true },
      where: {
        status: { in: [...REVENUE_STATUSES] },
        verifiedAt: { not: null },
      },
    }),
    prisma.order.aggregate({
      _sum: { totalAmount: true },
      where: {
        status: { in: [...REVENUE_STATUSES] },
        verifiedAt: { gte: monthStart },
      },
    }),
    prisma.order.aggregate({
      _sum: { totalAmount: true },
      where: { status: "PENDING_VERIFICATION" },
    }),
    prisma.order.aggregate({
      _sum: { totalAmount: true },
      where: revenueWhere,
    }),
    prisma.order.count({ where: revenueWhere }),
  ]);

  const filteredTotal = filteredRevenue._sum.totalAmount ?? 0;

  const safeAccountId =
    accountId === "all" || accounts.some((account) => account.id === accountId)
      ? accountId
      : "all";
  const safeCourseId =
    courseId === "all" || courses.some((course) => course.id === courseId)
      ? courseId
      : "all";
  const safeStatus =
    status === "all" ||
    (VERIFIED_STATUSES as readonly string[]).includes(status)
      ? status
      : "all";

  const exportParams = new URLSearchParams();
  if (q) exportParams.set("q", q);
  if (safeAccountId !== "all") exportParams.set("accountId", safeAccountId);
  if (safeCourseId !== "all") exportParams.set("courseId", safeCourseId);
  if (safeStatus !== "all") exportParams.set("status", safeStatus);
  const exportQuery = exportParams.toString();

  function paginationHref(pageNumber: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (safeAccountId !== "all") params.set("accountId", safeAccountId);
    if (safeCourseId !== "all") params.set("courseId", safeCourseId);
    if (safeStatus !== "all") params.set("status", safeStatus);
    if (pageNumber > 1) params.set("page", String(pageNumber));
    const text = params.toString();
    return `/admin/pendapatan${text ? `?${text}` : ""}`;
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Laporan / Pendapatan"
        title="Pendapatan"
        description="Pantau pemasukan dan riwayat transaksi siswa."
        actions={
          <a
            href={`/api/admin/revenue/export${exportQuery ? `?${exportQuery}` : ""}`}
            className={cn(buttonVariants({ variant: "admin", size: "md" }))}
          >
            Ekspor CSV
          </a>
        }
      />

      <div className="rounded-xl bg-sand px-4 py-3 text-sm text-ink">
        Pendapatan dihitung dari pesanan yang sudah disetujui. Data diperbarui
        otomatis.
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total pendapatan"
          value={formatRupiah(totalRevenue._sum.totalAmount ?? 0)}
          highlight
        />
        <KpiCard
          label="Bulan ini"
          value={formatRupiah(monthRevenue._sum.totalAmount ?? 0)}
        />
        <KpiCard
          label="Menunggu verifikasi"
          value={formatRupiah(pendingRevenue._sum.totalAmount ?? 0)}
        />
      </div>

      <section className="mt-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Riwayat pendapatan
          </h2>
          <p className="text-sm text-muted">
            {totalOrders.toLocaleString("id-ID")} transaksi
          </p>
        </div>

        <div className="mt-3 rounded-xl border-[1.5px] border-ink bg-lime p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink">
            Total pendapatan (sesuai filter)
          </p>
          <p className="mt-1 font-serif text-3xl font-semibold text-ink">
            {formatRupiah(filteredTotal)}
          </p>
          <p className="mt-1 text-xs text-ink">
            {filteredPaidCount.toLocaleString("id-ID")} transaksi lunas dari{" "}
            {totalOrders.toLocaleString("id-ID")} transaksi terverifikasi
          </p>
        </div>

        <form
          method="get"
          action="/admin/pendapatan"
          className="mt-4 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_200px_190px_170px_auto] xl:items-end"
        >
          <Input
            label="Cari invoice atau siswa"
            name="q"
            defaultValue={q}
            placeholder="Cari invoice atau nama siswa..."
          />
          <Select
            label="Rekening"
            name="accountId"
            defaultValue={safeAccountId}
            options={[
              { value: "all", label: "Semua rekening" },
              ...accounts.map((account) => ({
                value: account.id,
                label: `${account.bankName} · ${account.accountNumber}`,
              })),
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
          <Select
            label="Status"
            name="status"
            defaultValue={safeStatus}
            options={[
              { value: "all", label: "Semua status" },
              ...VERIFIED_STATUSES.map((item) => ({
                value: item,
                label: STATUS_LABELS[item],
              })),
            ]}
          />
          <div className="flex items-center gap-2">
            <Button type="submit" variant="admin">
              Terapkan
            </Button>
            <Link
              href="/admin/pendapatan"
              className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
            >
              Reset
            </Link>
          </div>
        </form>

        <div className="mt-4">
          {totalOrders === 0 ? (
            hasActiveFilter ? (
              <AdminEmpty
                title="Tidak ada transaksi yang cocok"
                description="Ubah filter tanggal, rekening, kelas, atau status untuk melihat transaksi lain."
                action={
                  <Link
                    href="/admin/pendapatan"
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
                title="Belum ada pendapatan"
                description="Transaksi yang sudah disetujui akan tercatat sebagai pendapatan di sini."
              />
            )
          ) : (
            <AdminTable
              headers={[
                "Waktu",
                "Invoice",
                "Siswa",
                "Rekening",
                "Jumlah",
                "Status",
              ]}
            >
              {orders.map((order) => (
                <AdminTr key={order.id}>
                  <AdminTd className="whitespace-nowrap text-muted">
                    {formatDateTimeId(order.verifiedAt ?? order.createdAt)}
                  </AdminTd>
                  <AdminTd>
                    <Link
                      href={`/admin/pesanan/${encodeURIComponent(order.invoiceNumber)}`}
                      className="font-semibold text-[#265c2b] underline underline-offset-4 hover:text-ink"
                    >
                      {order.invoiceNumber}
                    </Link>
                  </AdminTd>
                  <AdminTd>
                    {order.user.name}
                    <span className="block text-xs text-muted">
                      {order.course?.title ?? order.package?.title ?? "-"}
                    </span>
                  </AdminTd>
                  <AdminTd className="whitespace-nowrap text-muted">
                    {order.bankAccount.bankName} ·{" "}
                    {order.bankAccount.accountNumber}
                  </AdminTd>
                  <AdminTd className="whitespace-nowrap font-medium">
                    {formatRupiah(order.totalAmount)}
                  </AdminTd>
                  <AdminTd>
                    <StatusBadge value={order.status} />
                  </AdminTd>
                </AdminTr>
              ))}
            </AdminTable>
          )}

          {totalPages > 1 ? (
            <nav
              aria-label="Navigasi halaman pendapatan"
              className="mt-4 flex flex-wrap items-center justify-between gap-3"
            >
              {currentPage > 1 ? (
                <Link
                  href={paginationHref(currentPage - 1)}
                  className={buttonVariants({
                    variant: "secondary",
                    size: "sm",
                  })}
                >
                  Sebelumnya
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex min-h-11 items-center rounded-xl border border-subtle bg-surface px-4 text-xs text-muted opacity-50"
                >
                  Sebelumnya
                </span>
              )}
              <span className="text-xs text-muted">
                Halaman {currentPage} dari {totalPages}
              </span>
              {currentPage < totalPages ? (
                <Link
                  href={paginationHref(currentPage + 1)}
                  className={buttonVariants({
                    variant: "secondary",
                    size: "sm",
                  })}
                >
                  Selanjutnya
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="inline-flex min-h-11 items-center rounded-xl border border-subtle bg-surface px-4 text-xs text-muted opacity-50"
                >
                  Selanjutnya
                </span>
              )}
            </nav>
          ) : null}
        </div>
      </section>
    </div>
  );
}
