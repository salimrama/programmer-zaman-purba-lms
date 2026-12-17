import { connection } from "next/server";
import Link from "next/link";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  StatusBadge,
} from "@/components/admin";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn, formatRupiah } from "@/lib/utils";
import { formatDateTimeId } from "@/app/admin/_lib/format";

export const instant = false;

const PAID_STATUSES = [
  "APPROVED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUND_REJECTED",
] as const;

const ORDER_STATUS_FILTERS = [
  "PENDING_PAYMENT",
  "PENDING_VERIFICATION",
  "APPROVED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUNDED",
  "REFUND_REJECTED",
] as const;

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Menunggu pembayaran",
  PENDING_VERIFICATION: "Menunggu verifikasi",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  EXPIRED: "Kedaluwarsa",
  CANCELLED: "Dibatalkan",
  REFUND_REQUESTED: "Refund diminta",
  REFUND_PROCESSING: "Refund diproses",
  REFUNDED: "Direfund",
  REFUND_REJECTED: "Refund ditolak",
};

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function AdminBankAccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const accountId = firstParam(params.accountId) || "all";
  const status = firstParam(params.status) || "all";

  const [accounts, allOrders] = await Promise.all([
    prisma.bankAccount.findMany({
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { orders: true } } },
    }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        totalAmount: true,
        createdAt: true,
        bankAccountId: true,
        bankAccount: {
          select: { bankName: true, accountNumber: true },
        },
        user: { select: { name: true, email: true } },
      },
    }),
  ]);

  const accountSummaries = accounts.map((account) => {
    const accountOrders = allOrders.filter(
      (order) => order.bankAccountId === account.id,
    );
    const paidOrders = accountOrders.filter((order) =>
      (PAID_STATUSES as readonly string[]).includes(order.status),
    );
    return {
      id: account.id,
      bankName: account.bankName,
      accountNumber: account.accountNumber,
      isActive: account.isActive,
      totalTransactions: paidOrders.length,
      totalAmount: paidOrders.reduce((sum, order) => sum + order.totalAmount, 0),
    };
  });

  const historyOrders = allOrders.filter((order) => {
    if (
      q &&
      !order.invoiceNumber.toLowerCase().includes(q.toLowerCase()) &&
      !order.user.name.toLowerCase().includes(q.toLowerCase()) &&
      !order.user.email.toLowerCase().includes(q.toLowerCase())
    ) {
      return false;
    }
    if (accountId !== "all" && order.bankAccountId !== accountId) {
      return false;
    }
    if (status !== "all" && order.status !== status) {
      return false;
    }
    return true;
  });

  const paidHistory = historyOrders.filter((order) =>
    (PAID_STATUSES as readonly string[]).includes(order.status),
  );
  const paidTotal = paidHistory.reduce(
    (sum, order) => sum + order.totalAmount,
    0,
  );

  const safeAccountId =
    accountId === "all" ||
    accounts.some((account) => account.id === accountId)
      ? accountId
      : "all";
  const safeStatus =
    status === "all" ||
    (ORDER_STATUS_FILTERS as readonly string[]).includes(status)
      ? status
      : "all";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Rekening"
        title="Rekening"
        description="Kelola rekening tujuan pembayaran siswa."
        actions={
          <Link
            href="/admin/rekening/tambah"
            className={cn(buttonVariants({ variant: "coral", size: "md" }))}
          >
            Tambah rekening
          </Link>
        }
      />

      <div className="rounded-xl bg-sand px-4 py-3 text-sm text-ink">
        Rekening aktif ditampilkan ke siswa saat pembayaran manual. Pastikan
        data rekening benar.
      </div>

      <div className="mt-5">
        {accounts.length === 0 ? (
          <AdminEmpty
            title="Belum ada rekening"
            description="Tambahkan rekening tujuan transfer agar siswa bisa menyelesaikan pembayaran."
            action={
              <Link
                href="/admin/rekening/tambah"
                className={cn(buttonVariants({ variant: "admin", size: "md" }))}
              >
                Tambah rekening
              </Link>
            }
          />
        ) : (
          <AdminTable
            headers={[
              "Bank",
              "Nomor rekening",
              "Atas nama",
              "Status",
              "Aksi",
            ]}
            minWidthClass="min-w-[640px]"
          >
            {accounts.map((account) => (
              <AdminTr key={account.id}>
                <AdminTd className="font-medium">{account.bankName}</AdminTd>
                <AdminTd>{account.accountNumber}</AdminTd>
                <AdminTd>{account.accountHolder}</AdminTd>
                <AdminTd>
                  <StatusBadge
                    value={account.isActive ? "ACTIVE" : "INACTIVE"}
                  />
                </AdminTd>
                <AdminTd>
                  <Link
                    href={`/admin/rekening/${account.id}/edit`}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
                  >
                    Edit
                  </Link>
                </AdminTd>
              </AdminTr>
            ))}
          </AdminTable>
        )}
      </div>
      <p className="mt-3 text-xs text-muted">
        Rekening aktif muncul di halaman checkout siswa.
      </p>

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Riwayat rekening
          </h2>
          <p className="text-sm text-muted">
            {allOrders.length.toLocaleString("id-ID")} transaksi
          </p>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accountSummaries.map((summary) => (
            <div
              key={summary.id}
              className="rounded-xl border border-subtle bg-surface p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-ink">
                  {summary.bankName} · {summary.accountNumber}
                </p>
                <StatusBadge
                  value={summary.isActive ? "ACTIVE" : "INACTIVE"}
                />
              </div>
              <p className="mt-2 font-serif text-2xl font-semibold text-ink">
                {formatRupiah(summary.totalAmount)}
              </p>
              <p className="text-xs text-muted">
                {summary.totalTransactions} transaksi lunas
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border-[1.5px] border-ink bg-lime p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink">
            Total transaksi (sesuai filter)
          </p>
          <p className="mt-1 font-serif text-3xl font-semibold text-ink">
            {formatRupiah(paidTotal)}
          </p>
          <p className="mt-1 text-xs text-ink">
            {paidHistory.length.toLocaleString("id-ID")} transaksi lunas dari{" "}
            {historyOrders.length.toLocaleString("id-ID")} transaksi
          </p>
        </div>

        <form
          method="get"
          action="/admin/rekening"
          className="mt-4 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_220px_200px_auto] lg:items-end"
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
            label="Status"
            name="status"
            defaultValue={safeStatus}
            options={[
              { value: "all", label: "Semua status" },
              ...ORDER_STATUS_FILTERS.map((item) => ({
                value: item,
                label: ORDER_STATUS_LABELS[item],
              })),
            ]}
          />
          <div className="flex items-center gap-2">
            <Button type="submit" variant="admin">
              Terapkan
            </Button>
            <Link
              href="/admin/rekening"
              className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
            >
              Reset
            </Link>
          </div>
        </form>

        <div className="mt-4">
          {historyOrders.length === 0 ? (
            <AdminEmpty
              title="Belum ada riwayat transaksi"
              description="Transaksi yang memakai rekening ini akan tampil di sini."
            />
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
              {historyOrders.map((order) => (
                <AdminTr key={order.id}>
                  <AdminTd className="whitespace-nowrap text-muted">
                    {formatDateTimeId(order.createdAt)}
                  </AdminTd>
                  <AdminTd>
                    <Link
                      href={`/admin/pesanan/${encodeURIComponent(order.invoiceNumber)}`}
                      className="font-semibold text-[#265c2b] underline underline-offset-4 hover:text-ink"
                    >
                      {order.invoiceNumber}
                    </Link>
                  </AdminTd>
                  <AdminTd>{order.user.name}</AdminTd>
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
        </div>
      </section>
    </div>
  );
}
