import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { prisma } from "@/lib/db";
import { getPaymentGateway } from "@/lib/payment";
import {
  formatProductLabel,
  getEffectiveOrderStatus,
  getOrderStatusMeta,
  parseTimelineLogs,
} from "@/lib/payment/order-utils";
import {
  getCurrentStudent,
  getNavbarUser,
} from "@/lib/payment/student";
import { ClosedOrderView } from "./ClosedOrderView";
import { PaymentClient } from "./PaymentClient";
import { PaymentConfirmation } from "./PaymentConfirmation";
import type { PaymentViewData } from "./types";

export const metadata: Metadata = {
  title: "Selesaikan Pembayaran",
};

interface PayOrderPageProps {
  params: Promise<{ invoice: string }>;
}

export default async function PayOrderPage({ params }: PayOrderPageProps) {
  const { invoice } = await params;
  const student = await getCurrentStudent();
  if (!student || student.status !== "ACTIVE") {
    redirect(
      `/sesi-berakhir?next=${encodeURIComponent(`/pesanan/${invoice}/bayar`)}`,
    );
  }

  const [navbarUser, order] = await Promise.all([
    getNavbarUser(student),
    prisma.order.findUnique({
      where: { invoiceNumber: invoice },
      include: {
        bankAccount: true,
        coupon: { select: { promoCode: true } },
        course: {
          select: {
            id: true,
            slug: true,
            title: true,
            chapters: {
              select: { _count: { select: { materials: true } } },
            },
          },
        },
        package: {
          select: {
            id: true,
            slug: true,
            title: true,
            packageCourses: { select: { courseId: true } },
          },
        },
      },
    }),
  ]);

  let content: ReactNode;

  if (!order) {
    content = (
      <EmptyState
        title="Pesanan tidak ditemukan"
        description="Periksa kembali nomor invoice di halaman Pesanan saya."
        action={
          <Link
            href="/pesanan"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            Kembali ke pesanan saya
          </Link>
        }
      />
    );
  } else if (order.userId !== student.id) {
    content = (
      <EmptyState
        title="Pesanan tidak dapat dibuka"
        description="Pesanan ini milik akun lain dan tidak dapat diakses dari sesi kamu saat ini."
        action={
          <Link
            href="/pesanan"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            Kembali ke pesanan saya
          </Link>
        }
      />
    );
  } else {
    const now = new Date();
    const productType: "course" | "package" = order.packageId
      ? "package"
      : "course";
    const productTitle =
      order.course?.title ?? order.package?.title ?? "Produk tidak tersedia";
    const productSlug = order.course?.slug ?? order.package?.slug ?? null;
    const productMeta = order.course
      ? `${order.course.chapters.reduce(
          (total, chapter) => total + chapter._count.materials,
          0,
        )} materi · akses selamanya`
      : order.package
        ? `${order.package.packageCourses.length} kelas · akses selamanya`
        : "Hubungi admin untuk informasi produk";

    const gateway = getPaymentGateway();
    const instruction = gateway.createPaymentInstruction({
      invoiceNumber: order.invoiceNumber,
      amount: order.totalAmount,
      expiresAt: order.expiresAt,
      product: {
        type: productType,
        id: order.course?.id ?? order.package?.id ?? order.id,
        name: productTitle,
      },
      bankAccount: {
        bankName: order.bankAccount.bankName,
        accountNumber: order.bankAccount.accountNumber,
        accountHolder: order.bankAccount.accountHolder,
      },
    });

    const paymentData: PaymentViewData = {
      invoiceNumber: order.invoiceNumber,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      expiresAt: order.expiresAt.toISOString(),
      subtotal: order.subtotal,
      productDiscount: order.productDiscount,
      couponDiscount: order.couponDiscount,
      totalAmount: order.totalAmount,
      couponCode: order.coupon?.promoCode ?? null,
      productTitle,
      productMeta,
      productType,
      productSlug,
      bankName: order.bankAccount.bankName,
      accountNumber: order.bankAccount.accountNumber,
      accountHolder: order.bankAccount.accountHolder,
      method: instruction.method,
      instructions: instruction.instructions,
      transferredAt: order.transferredAt?.toISOString() ?? null,
      rejectionReason: order.rejectionReason,
      paymentProofPath: order.paymentProofPath,
      paymentProofName: order.paymentProofName,
      paymentProofSize: order.paymentProofSize,
    };

    const effectiveStatus = getEffectiveOrderStatus(
      order.status,
      order.expiresAt,
      now,
    );
    const backHref = productType === "package" ? "/paket" : "/kelas";
    const backLabel =
      productType === "package"
        ? "Kembali ke daftar paket"
        : "Kembali ke daftar kelas";
    const reorderHref = productSlug
      ? `/checkout?${productType === "course" ? "course" : "package"}=${encodeURIComponent(productSlug)}`
      : null;

    if (effectiveStatus === "PENDING_PAYMENT") {
      content = <PaymentClient mode="pay" payment={paymentData} />;
    } else if (order.status === "REJECTED") {
      content = (
        <>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            PEMBAYARAN
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
            Pembayaran ditolak
          </h1>
          <div className="mt-8">
            <Card className="p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                {formatProductLabel(productType, productTitle)}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Pesanan {order.invoiceNumber} sudah ditolak admin dan tidak
                dapat menerima unggah bukti transfer lagi. Silakan buat
                pesanan baru untuk mencoba lagi.
              </p>
              {order.rejectionReason ? (
                <div className="mt-4 rounded-xl border border-subtle bg-cream p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Alasan penolakan
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    {order.rejectionReason}
                  </p>
                </div>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-3">
                {reorderHref ? (
                  <Link
                    href={reorderHref}
                    className={buttonVariants({
                      variant: "primary",
                      size: "md",
                    })}
                  >
                    Buat pesanan baru
                  </Link>
                ) : null}
                <Link
                  href={`/pesanan/${order.invoiceNumber}`}
                  className={buttonVariants({
                    variant: "secondary",
                    size: "md",
                  })}
                >
                  Lihat detail pesanan
                </Link>
                <Link
                  href={backHref}
                  className={buttonVariants({
                    variant: "secondary",
                    size: "md",
                  })}
                >
                  {backLabel}
                </Link>
              </div>
            </Card>
          </div>
        </>
      );
    } else if (order.status === "PENDING_VERIFICATION") {
      content = <PaymentConfirmation payment={paymentData} />;
    } else if (
      effectiveStatus === "CANCELLED" ||
      effectiveStatus === "EXPIRED"
    ) {
      content = (
        <ClosedOrderView
          payment={paymentData}
          orderStatus={effectiveStatus}
          updatedAt={order.updatedAt.toISOString()}
          timeline={parseTimelineLogs(order.timelineLogs)}
          reorderHref={reorderHref}
          backHref={backHref}
          backLabel={backLabel}
        />
      );
    } else {
      const statusMeta = getOrderStatusMeta(effectiveStatus);
      const isApproved = effectiveStatus === "APPROVED";
      const accessHref =
        isApproved && order.course ? `/belajar/${order.course.slug}` : "/kelas-saya";
      content = (
        <>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            PEMBAYARAN
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
            {isApproved
              ? "Pembayaran sudah terverifikasi"
              : "Pesanan sudah diproses"}
          </h1>
          <div className="mt-8">
            <Card className="p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                {formatProductLabel(productType, productTitle)}
              </h2>
              <p className="mt-2 text-sm text-muted">
                {isApproved
                  ? "Pembayaran pesanan ini sudah disetujui admin dan akses kelas sudah aktif. Kamu tidak perlu mengunggah bukti lagi."
                  : `Status pesanan saat ini adalah ${statusMeta.label.toLowerCase()}. Lihat detail pesanan untuk informasi terbaru tentang pesanan ini.`}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href={`/pesanan/${order.invoiceNumber}`}
                  className={buttonVariants({
                    variant: "primary",
                    size: "md",
                  })}
                >
                  Lihat detail pesanan
                </Link>
                {isApproved && (
                  <Link
                    href={accessHref}
                    className={buttonVariants({
                      variant: "dark",
                      size: "md",
                    })}
                  >
                    Buka kelas
                  </Link>
                )}
              </div>
            </Card>
          </div>
        </>
      );
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar user={navbarUser} />
      <main className="animate-page-enter mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-12">
        {content}
      </main>
      <PublicFooter />
    </div>
  );
}
