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

export default async function OrdersPage() {
  const student = await getCurrentStudent();
  if (!student || student.status !== "ACTIVE") {
    redirect("/sesi-berakhir?next=%2Fpesanan");
  }

  const now = new Date();
  const [navbarUser, orders] = await Promise.all([
    getNavbarUser(student),
    prisma.order.findMany({
      where: { userId: student.id },
      orderBy: { createdAt: "desc" },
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
    }),
  ]);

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

  const pendingOrders = items.filter(
    (item) => item.status === "PENDING_PAYMENT",
  );
  const firstPendingInvoice = pendingOrders[0]?.invoiceNumber ?? null;

  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar user={navbarUser} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-12">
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

        {pendingOrders.length > 0 && firstPendingInvoice && (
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
                  {pendingOrders.length} pesanan menunggu pembayaran
                </p>
                <p className="mt-0.5 text-sm text-ink">
                  {pendingOrders.length === 1
                    ? `Bukti transfer untuk ${firstPendingInvoice} belum kami terima.`
                    : `Bukti transfer untuk ${firstPendingInvoice} dan ${pendingOrders.length - 1} pesanan lain belum kami terima.`}
                </p>
              </div>
            </div>
            <Link
              href={`/pesanan/${firstPendingInvoice}/bayar`}
              className={buttonVariants({
                variant: "secondary",
                size: "sm",
                className:
                  "shrink-0 rounded-full border-[1.5px] border-ink bg-surface px-5 font-semibold text-ink shadow-hard-sm hover:bg-sand",
              })}
            >
              Unggah bukti
            </Link>
          </section>
        )}

        <OrdersListClient orders={items} />
      </main>
      <PublicFooter />
    </div>
  );
}
