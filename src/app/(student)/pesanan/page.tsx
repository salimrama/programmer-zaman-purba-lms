import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { buttonVariants } from "@/components/ui/Button";
import { prisma } from "@/lib/db";
import {
  formatProductLabel,
  getEffectiveOrderStatus,
} from "@/lib/payment/order-utils";
import { getCurrentStudent, getNavbarUser } from "@/lib/payment/student";
import { OrdersListClient, type OrderListItem } from "./OrdersListClient";

export const metadata: Metadata = {
  title: "Pesanan Saya",
};

const PAGE_SIZE = 10;

interface OrdersPageProps {
  searchParams: Promise<{ page?: string | string[] }>;
}

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const student = await getCurrentStudent();
  if (!student || student.status !== "ACTIVE") {
    redirect("/sesi-berakhir?next=%2Fpesanan");
  }

  const params = await searchParams;
  const rawPage = Number(firstParam(params.page));
  const requestedPage = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const now = new Date();
  const where = { userId: student.id };

  const otherStatuses = [
    "REJECTED",
    "EXPIRED",
    "CANCELLED",
    "REFUND_REQUESTED",
    "REFUND_PROCESSING",
    "REFUNDED",
    "REFUND_REJECTED",
  ] as const;

  const [
    navbarUser,
    totalOrders,
    pendingCount,
    firstPendingOrder,
    verificationCount,
    verifiedCount,
    otherCount,
  ] = await Promise.all([
    getNavbarUser(student),
    prisma.order.count({ where }),
    prisma.order.count({
      where: {
        userId: student.id,
        status: "PENDING_PAYMENT",
        expiresAt: { gt: now },
      },
    }),
    prisma.order.findFirst({
      where: {
        userId: student.id,
        status: "PENDING_PAYMENT",
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
      select: { invoiceNumber: true },
    }),
    prisma.order.count({
      where: { userId: student.id, status: "PENDING_VERIFICATION" },
    }),
    prisma.order.count({
      where: { userId: student.id, status: "APPROVED" },
    }),
    prisma.order.count({
      where: {
        userId: student.id,
        OR: [
          { status: { in: [...otherStatuses] } },
          { status: "PENDING_PAYMENT", expiresAt: { lte: now } },
        ],
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalOrders / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  const orders = await prisma.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      invoiceNumber: true,
      status: true,
      totalAmount: true,
      createdAt: true,
      expiresAt: true,
      course: { select: { title: true } },
      package: { select: { title: true } },
      bankAccount: { select: { bankName: true, accountHolder: true } },
    },
  });

  const items: OrderListItem[] = orders.map((order) => {
    const effectiveStatus = getEffectiveOrderStatus(
      order.status,
      order.expiresAt,
      now,
    );
    const productLabel = order.course
      ? formatProductLabel("course", order.course.title)
      : order.package
        ? formatProductLabel("package", order.package.title)
        : "Produk tidak tersedia";

    return {
      invoiceNumber: order.invoiceNumber,
      productLabel,
      createdAt: order.createdAt.toISOString(),
      status: effectiveStatus,
      bankName: order.bankAccount.bankName,
      accountHolder: order.bankAccount.accountHolder,
      totalAmount: order.totalAmount,
    };
  });

  const firstPendingInvoice = firstPendingOrder?.invoiceNumber ?? null;

  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar user={navbarUser} />
      <main className="animate-page-enter mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-12">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            AKUN SAYA
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
            Pesanan saya
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted sm:text-base">
            Cek status pembayaran dan verifikasi setiap transaksi yang pernah
            kamu lakukan.
          </p>
        </header>

        {pendingCount > 0 && firstPendingInvoice && (
          <section
            aria-label="Pengingat pembayaran"
            className="mt-6 flex flex-col gap-4 rounded-2xl border-[1.5px] border-ink bg-lime p-5 shadow-hard sm:flex-row sm:items-center sm:justify-between sm:p-6"
          >
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ink text-surface"
              >
                <CircleAlert className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">
                  {pendingCount} pesanan menunggu pembayaran
                </p>
                <p className="mt-0.5 text-sm text-ink">
                  {pendingCount === 1
                    ? `Bukti transfer untuk ${firstPendingInvoice} belum kami terima.`
                    : `Bukti transfer untuk ${firstPendingInvoice} dan ${pendingCount - 1} pesanan lain belum kami terima.`}
                </p>
              </div>
            </div>
            <Link
              href={`/pesanan/${firstPendingInvoice}/bayar`}
              className={buttonVariants({
                variant: "surface",
                size: "sm",
                className: "shrink-0 px-5 font-semibold",
              })}
            >
              Unggah bukti
            </Link>
          </section>
        )}

        <OrdersListClient
          orders={items}
          counts={{
            all: totalOrders,
            verification: verificationCount,
            verified: verifiedCount,
            other: otherCount,
          }}
        />

        {totalPages > 1 ? (
          <nav
            aria-label="Navigasi halaman pesanan"
            className="mt-6 flex flex-wrap items-center justify-between gap-3"
          >
            {page > 1 ? (
              <Link
                href={`/pesanan?page=${page - 1}`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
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
              Halaman {page} dari {totalPages}
            </span>
            {page < totalPages ? (
              <Link
                href={`/pesanan?page=${page + 1}`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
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
      </main>
      <PublicFooter />
    </div>
  );
}
