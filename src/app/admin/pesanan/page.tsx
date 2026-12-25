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
import { formatShortDateId } from "@/app/admin/_lib/format";
import {
  AdminPagination,
  parseAdminPageParam,
  resolveAdminPagination,
} from "@/app/admin/_lib/pagination";

export const instant = false;

const PAGE_SIZE = 20;

const ORDER_STATUSES = [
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

const REFUND_STATUSES = [
  "PENDING_REVIEW",
  "PROCESSING",
  "COMPLETED",
  "REJECTED",
] as const;

const REFUND_STATUS_LABELS: Record<string, string> = {
  PENDING_REVIEW: "Menunggu review",
  PROCESSING: "Diproses",
  COMPLETED: "Selesai",
  REJECTED: "Ditolak",
};

const orderListInclude = {
  user: { select: { email: true } },
  course: { select: { title: true } },
  package: { select: { title: true } },
  bankAccount: { select: { bankName: true } },
} satisfies Prisma.OrderInclude;

const refundListInclude = {
  order: {
    include: {
      user: { select: { email: true } },
      course: { select: { title: true } },
      package: { select: { title: true } },
    },
  },
} satisfies Prisma.RefundRequestInclude;

type OrderListRow = Prisma.OrderGetPayload<{
  include: typeof orderListInclude;
}>;

type RefundListRow = Prisma.RefundRequestGetPayload<{
  include: typeof refundListInclude;
}>;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

function parseDateStart(value: string) {
  if (!value) {
    return undefined;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function parseDateEnd(value: string) {
  if (!value) {
    return undefined;
  }
  const date = new Date(`${value}T23:59:59.999Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function productName(order: {
  course: { title: string } | null;
  package: { title: string } | null;
}) {
  return order.course?.title ?? order.package?.title ?? "Produk tidak tersedia";
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const rawTab = firstParam(params.tab);
  const tab =
    rawTab === "verification" || rawTab === "refund" ? rawTab : "all";
  const q = firstParam(params.q).trim();
  const status = firstParam(params.status) || "all";
  const dateFrom = firstParam(params.dateFrom);
  const dateTo = firstParam(params.dateTo);
  const requestedPage = parseAdminPageParam(params.page);

  const fromDate = parseDateStart(dateFrom);
  const toDate = parseDateEnd(dateTo);

  const orderWhere: Prisma.OrderWhereInput = {};
  if (q) {
    orderWhere.OR = [
      { invoiceNumber: { contains: q, mode: "insensitive" } },
      { user: { email: { contains: q, mode: "insensitive" } } },
      { user: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (tab === "verification") {
    orderWhere.status = "PENDING_VERIFICATION";
  } else if (
    status !== "all" &&
    (ORDER_STATUSES as readonly string[]).includes(status)
  ) {
    orderWhere.status = status as Prisma.OrderWhereInput["status"];
  }
  if (fromDate || toDate) {
    orderWhere.createdAt = {
      ...(fromDate ? { gte: fromDate } : {}),
      ...(toDate ? { lte: toDate } : {}),
    };
  }

  const refundWhere: Prisma.RefundRequestWhereInput = {};
  if (q) {
    refundWhere.order = {
      OR: [
        { invoiceNumber: { contains: q, mode: "insensitive" } },
        { user: { email: { contains: q, mode: "insensitive" } } },
        { user: { name: { contains: q, mode: "insensitive" } } },
      ],
    };
  }
  if (
    status !== "all" &&
    (REFUND_STATUSES as readonly string[]).includes(status)
  ) {
    refundWhere.status = status as Prisma.RefundRequestWhereInput["status"];
  }
  if (fromDate || toDate) {
    refundWhere.createdAt = {
      ...(fromDate ? { gte: fromDate } : {}),
      ...(toDate ? { lte: toDate } : {}),
    };
  }

  const [
    filteredTotal,
    pendingVerification,
    approvedCount,
    rejectedCount,
    expiredCount,
    pendingRefundCount,
    processingRefundCount,
    completedRefundCount,
    rejectedRefundCount,
  ] = await Promise.all([
    tab === "refund"
      ? prisma.refundRequest.count({ where: refundWhere })
      : prisma.order.count({ where: orderWhere }),
    prisma.order.count({ where: { status: "PENDING_VERIFICATION" } }),
    prisma.order.count({ where: { status: "APPROVED" } }),
    prisma.order.count({ where: { status: "REJECTED" } }),
    prisma.order.count({ where: { status: "EXPIRED" } }),
    prisma.refundRequest.count({ where: { status: "PENDING_REVIEW" } }),
    prisma.refundRequest.count({ where: { status: "PROCESSING" } }),
    prisma.refundRequest.count({ where: { status: "COMPLETED" } }),
    prisma.refundRequest.count({ where: { status: "REJECTED" } }),
  ]);

  const pagination = resolveAdminPagination(
    filteredTotal,
    PAGE_SIZE,
    requestedPage,
  );

  const orders: OrderListRow[] =
    tab === "refund"
      ? []
      : await prisma.order.findMany({
          where: orderWhere,
          orderBy: { createdAt: "desc" },
          skip: pagination.skip,
          take: PAGE_SIZE,
          include: orderListInclude,
        });

  const refunds: RefundListRow[] =
    tab === "refund"
      ? await prisma.refundRequest.findMany({
          where: refundWhere,
          orderBy: { createdAt: "desc" },
          skip: pagination.skip,
          take: PAGE_SIZE,
          include: refundListInclude,
        })
      : [];

  const tabs = [
    { key: "all", label: "Semua pesanan", href: "/admin/pesanan" },
    {
      key: "verification",
      label: "Verifikasi pembayaran",
      href: "/admin/pesanan?tab=verification",
    },
    {
      key: "refund",
      label: `Refund · ${pendingRefundCount.toLocaleString("id-ID")}`,
      href: "/admin/pesanan?tab=refund",
    },
  ];

  const statusOptions =
    tab === "refund"
      ? [
          { value: "all", label: "Semua status" },
          ...REFUND_STATUSES.map((item) => ({
            value: item,
            label: REFUND_STATUS_LABELS[item],
          })),
        ]
      : [
          { value: "all", label: "Semua status" },
          ...ORDER_STATUSES.map((item) => ({
            value: item,
            label: ORDER_STATUS_LABELS[item],
          })),
        ];

  const safeStatus = statusOptions.some((option) => option.value === status)
    ? status
    : "all";
  const hasActiveFilter =
    Boolean(q) || safeStatus !== "all" || Boolean(dateFrom) || Boolean(dateTo);

  const headingTitle =
    tab === "verification"
      ? "Verifikasi pembayaran"
      : tab === "refund"
        ? "Refund"
        : "Pesanan";
  const headingDescription =
    tab === "verification"
      ? "Periksa bukti transfer dan setujui akses kelas siswa."
      : tab === "refund"
        ? "Kelola permintaan pengembalian dana siswa."
        : "Kelola dan verifikasi pesanan siswa.";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow={
          tab === "verification"
            ? "Overview / Pesanan / Verifikasi"
            : tab === "refund"
              ? "Overview / Pesanan / Refund"
              : "Overview"
        }
        title={headingTitle}
        description={headingDescription}
      />

      <nav
        aria-label="Sub-tab pesanan"
        className="mb-6 flex flex-wrap items-center gap-2"
      >
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={tab === item.key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-medium transition-colors",
              tab === item.key
                ? "border-ink bg-olive text-surface focus-visible:outline-[#b8e356]"
                : "border-subtle bg-surface text-ink hover:border-ink",
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "refund" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Perlu diproses"
            value={pendingRefundCount.toLocaleString("id-ID")}
            highlight
          />
          <KpiCard
            label="Diproses"
            value={processingRefundCount.toLocaleString("id-ID")}
          />
          <KpiCard
            label="Selesai"
            value={completedRefundCount.toLocaleString("id-ID")}
          />
          <KpiCard
            label="Ditolak"
            value={rejectedRefundCount.toLocaleString("id-ID")}
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Menunggu verifikasi"
            value={pendingVerification.toLocaleString("id-ID")}
            highlight
          />
          <KpiCard
            label="Disetujui"
            value={approvedCount.toLocaleString("id-ID")}
          />
          <KpiCard
            label="Ditolak"
            value={rejectedCount.toLocaleString("id-ID")}
          />
          <KpiCard
            label="Kedaluwarsa"
            value={expiredCount.toLocaleString("id-ID")}
          />
        </div>
      )}

      <form
        method="get"
        action="/admin/pesanan"
        className="mt-5 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_200px_170px_170px_auto] xl:items-end"
      >
        <input type="hidden" name="tab" value={tab} />
        <Input
          label="Cari invoice atau email siswa"
          name="q"
          defaultValue={q}
          placeholder="Ketik invoice atau email..."
        />
        <Select
          label="Status"
          name="status"
          defaultValue={safeStatus}
          options={statusOptions}
        />
        <Input
          label="Dari tanggal"
          name="dateFrom"
          type="date"
          defaultValue={dateFrom}
        />
        <Input
          label="Sampai tanggal"
          name="dateTo"
          type="date"
          defaultValue={dateTo}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href={
              tab === "all"
                ? "/admin/pesanan"
                : `/admin/pesanan?tab=${tab}`
            }
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="mt-5">
        {tab === "refund" ? (
          filteredTotal === 0 ? (
            hasActiveFilter ? (
              <AdminEmpty
                title="Tidak ada refund yang cocok"
                description="Ubah kata kunci atau filter untuk melihat pengajuan refund lain."
                action={
                  <Link
                    href="/admin/pesanan?tab=refund"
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
                title="Belum ada pengajuan refund"
                description="Pengajuan refund dari siswa akan tampil di sini untuk ditinjau."
              />
            )
          ) : (
            <AdminTable
              headers={[
                "Invoice",
                "Email siswa",
                "Produk",
                "Alasan",
                "Status",
                "Nominal",
                "Aksi",
              ]}
            >
              {refunds.map((refund) => {
                const invoice = refund.order.invoiceNumber;
                return (
                  <AdminTr key={refund.id}>
                    <AdminTd className="font-semibold">{invoice}</AdminTd>
                    <AdminTd className="text-muted">
                      {refund.order.user.email}
                    </AdminTd>
                    <AdminTd>{productName(refund.order)}</AdminTd>
                    <AdminTd className="max-w-[220px] truncate text-muted">
                      {refund.reason}
                    </AdminTd>
                    <AdminTd>
                      <StatusBadge value={refund.status} />
                    </AdminTd>
                    <AdminTd className="whitespace-nowrap font-medium">
                      {refund.status === "REJECTED"
                        ? "—"
                        : formatRupiah(
                            refund.refundedAmount ?? refund.order.totalAmount,
                          )}
                    </AdminTd>
                    <AdminTd>
                      <Link
                        href={`/admin/pesanan/${encodeURIComponent(invoice)}/refund`}
                        className={buttonVariants({
                          variant: "surfaceAdmin",
                          size: "sm",
                        })}
                      >
                        Lihat
                      </Link>
                    </AdminTd>
                  </AdminTr>
                );
              })}
            </AdminTable>
          )
        ) : filteredTotal === 0 ? (
          hasActiveFilter ? (
            <AdminEmpty
              title="Tidak ada pesanan yang cocok"
              description="Ubah kata kunci atau filter untuk melihat pesanan lain."
              action={
                <Link
                  href={
                    tab === "all"
                      ? "/admin/pesanan"
                      : `/admin/pesanan?tab=${tab}`
                  }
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
              title="Belum ada pesanan"
              description={
                tab === "verification"
                  ? "Semua bukti transfer sudah ditinjau. Pesanan yang menunggu verifikasi akan tampil di sini."
                  : "Pesanan siswa akan tampil di sini setelah checkout dibuat."
              }
            />
          )
        ) : (
          <AdminTable
            headers={
              tab === "verification"
                ? [
                    "Invoice",
                    "Email siswa",
                    "Produk",
                    "Bank",
                    "Status",
                    "Nominal",
                    "Aksi",
                  ]
                : [
                    "Invoice",
                    "Email siswa",
                    "Produk",
                    "Tanggal",
                    "Status",
                    "Total",
                    "Aksi",
                  ]
            }
          >
            {orders.map((order) => (
              <AdminTr key={order.id}>
                <AdminTd className="font-semibold">
                  {order.invoiceNumber}
                </AdminTd>
                <AdminTd className="text-muted">{order.user.email}</AdminTd>
                <AdminTd>{productName(order)}</AdminTd>
                {tab === "verification" ? (
                  <AdminTd>{order.bankAccount.bankName}</AdminTd>
                ) : (
                  <AdminTd className="whitespace-nowrap text-muted">
                    {formatShortDateId(order.createdAt)}
                  </AdminTd>
                )}
                <AdminTd>
                  <StatusBadge value={order.status} />
                </AdminTd>
                <AdminTd className="whitespace-nowrap font-medium">
                  {formatRupiah(order.totalAmount)}
                </AdminTd>
                <AdminTd>
                  <Link
                    href={`/admin/pesanan/${encodeURIComponent(order.invoiceNumber)}`}
                    className={buttonVariants({
                      variant: "surfaceAdmin",
                      size: "sm",
                    })}
                  >
                    Buka detail
                  </Link>
                </AdminTd>
              </AdminTr>
            ))}
          </AdminTable>
        )}
      </div>

      <AdminPagination
        page={pagination.page}
        pageSize={PAGE_SIZE}
        totalItems={filteredTotal}
        totalPages={pagination.totalPages}
        basePath="/admin/pesanan"
        filters={{
          tab: tab === "all" ? undefined : tab,
          q: q || undefined,
          status: safeStatus === "all" ? undefined : safeStatus,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
        }}
        itemLabel={tab === "refund" ? "pengajuan refund" : "pesanan"}
      />
    </div>
  );
}
