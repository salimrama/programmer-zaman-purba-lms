import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  ExternalLink,
  FileText,
} from "lucide-react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { prisma } from "@/lib/db";
import {
  buildFileUrl,
  formatDateShortId,
  formatDateTimeId,
  formatFileSize,
  formatProductLabel,
  getEffectiveOrderStatus,
  getOrderStatusMeta,
  getRefundEligibility,
  parseTimelineLogs,
} from "@/lib/payment/order-utils";
import { getCurrentStudent, getNavbarUser } from "@/lib/payment/student";
import { formatDateId, formatRupiah } from "@/lib/utils";
import {
  RefundCard,
  type RefundEligibilityView,
  type RefundRecordView,
} from "./RefundCard";

export const metadata: Metadata = {
  title: "Detail Pesanan",
};

interface OrderDetailPageProps {
  params: Promise<{ invoice: string }>;
}

function detailSubtitle(status: string, isFreeOrder = false) {
  switch (status) {
    case "PENDING_PAYMENT":
      return "Pesananmu menunggu pembayaran. Selesaikan pembayaran sebelum batas waktu.";
    case "PENDING_VERIFICATION":
      return "Bukti pembayaran sedang diverifikasi admin. Rincian transaksi dan status terbaru ada di bawah ini.";
    case "APPROVED":
      return isFreeOrder
        ? "Pesanan gratis sudah aktif otomatis tanpa transfer. Rincian transaksi dan akses kelas ada di bawah ini."
        : "Pembayaran sudah terverifikasi. Rincian transaksi dan akses kelas ada di bawah ini.";
    case "REJECTED":
      return "Pembayaran ditolak dan pesanan ini sudah final. Buat pesanan baru untuk mencoba lagi.";
    case "EXPIRED":
      return "Pesanan ini sudah kedaluwarsa karena melewati batas pembayaran 24 jam.";
    case "CANCELLED":
      return "Pesanan ini sudah dibatalkan sebelum diverifikasi admin.";
    case "REFUND_REQUESTED":
      return "Pengajuan refund sudah dikirim dan sedang menunggu review admin.";
    case "REFUND_PROCESSING":
      return "Pengembalian dana untuk pesanan ini sedang diproses admin.";
    case "REFUNDED":
      return "Refund pesanan ini sudah selesai dan akses kelas telah dicabut.";
    case "REFUND_REJECTED":
      return "Pengajuan refund untuk pesanan ini ditolak admin.";
    default:
      return "Rincian transaksi dan status pesanan ada di bawah ini.";
  }
}

export default async function OrderDetailPage({
  params,
}: OrderDetailPageProps) {
  const { invoice } = await params;
  const student = await getCurrentStudent();
  if (!student || student.status !== "ACTIVE") {
    redirect(
      `/sesi-berakhir?next=${encodeURIComponent(`/pesanan/${invoice}`)}`,
    );
  }

  const [navbarUser, order] = await Promise.all([
    getNavbarUser(student),
    prisma.order.findUnique({
      where: { invoiceNumber: invoice },
      include: {
        bankAccount: true,
        coupon: { select: { promoCode: true } },
        refundRequest: true,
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

  if (!order || order.userId !== student.id) {
    return (
      <div className="flex min-h-screen flex-col">
        <PublicNavbar user={navbarUser} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-12">
          <EmptyState
            title="Pesanan tidak dapat dibuka"
            description={
              order
                ? "Pesanan ini milik akun lain dan tidak dapat diakses dari sesi kamu saat ini."
                : "Nomor invoice tersebut tidak ditemukan di akun kamu."
            }
            action={
              <Link
                href="/pesanan"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                Kembali ke pesanan saya
              </Link>
            }
          />
        </main>
        <PublicFooter />
      </div>
    );
  }

  const now = new Date();
  const effectiveStatus = getEffectiveOrderStatus(
    order.status,
    order.expiresAt,
    now,
  );
  const statusMeta = getOrderStatusMeta(effectiveStatus);
  const productType: "course" | "package" = order.packageId
    ? "package"
    : "course";
  const productSlug = order.course?.slug ?? order.package?.slug ?? null;
  const rawProductTitle =
    order.course?.title ?? order.package?.title ?? null;
  const productTitle = rawProductTitle ?? "Produk tidak tersedia";
  const productLabel = rawProductTitle
    ? formatProductLabel(productType, rawProductTitle)
    : productTitle;
  const proofUrl = buildFileUrl(order.paymentProofPath);
  const timeline = parseTimelineLogs(order.timelineLogs);
  const reorderHref = productSlug
    ? `/checkout?${productType === "course" ? "course" : "package"}=${encodeURIComponent(productSlug)}`
    : null;

  const eligibility = getRefundEligibility({
    status: order.status,
    verifiedAt: order.verifiedAt,
    hasRefund: Boolean(order.refundRequest),
    now,
  });
  const eligibilityView: RefundEligibilityView = {
    eligible: eligibility.eligible,
    reason: eligibility.reason,
    deadline: eligibility.deadline
      ? eligibility.deadline.toISOString()
      : null,
    hoursRemaining: eligibility.hoursRemaining,
  };
  const initialRefund: RefundRecordView | null = order.refundRequest
    ? {
        id: order.refundRequest.id,
        status: order.refundRequest.status,
        reason: order.refundRequest.reason,
        studentBankInfo: order.refundRequest.studentBankInfo,
        progressAtRequest: order.refundRequest.progressAtRequest,
        recommendedPercent: order.refundRequest.recommendedPercent,
        approvedPercent: order.refundRequest.approvedPercent,
        refundedAmount: order.refundRequest.refundedAmount,
        adminNote: order.refundRequest.adminNote,
        createdAt: order.refundRequest.createdAt.toISOString(),
      }
    : null;

  const accessActive = [
    "APPROVED",
    "REFUND_REQUESTED",
    "REFUND_PROCESSING",
    "REFUND_REJECTED",
  ].includes(order.status);
  const accessSince = order.verifiedAt ?? order.createdAt;
  const accessLabel =
    order.status === "REFUNDED"
      ? "Dicabut setelah refund selesai"
      : accessActive
        ? `Aktif sejak ${formatDateId(accessSince)}`
        : effectiveStatus === "PENDING_PAYMENT" ||
            effectiveStatus === "PENDING_VERIFICATION"
          ? "Aktif setelah verifikasi"
          : "Tidak aktif";
  const statusDate = order.verifiedAt
    ? formatDateTimeId(order.verifiedAt)
    : order.transferredAt
      ? formatDateTimeId(order.transferredAt)
      : formatDateShortId(order.createdAt);
  const accessHref = order.course
    ? `/belajar/${order.course.slug}`
    : "/kelas-saya";
  const metodeBank = `Bank ${order.bankAccount.bankName}`;
  const isFreeOrder = order.totalAmount === 0;

  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar user={navbarUser} />
      <main className="animate-page-enter mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-12">
        <header>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            PESANAN SAYA / DETAIL
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
            Detail pesanan
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-muted sm:text-base">
            {detailSubtitle(effectiveStatus, isFreeOrder)}
          </p>
        </header>

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border-[1.5px] border-ink bg-lime p-5 shadow-hard-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
              Total dibayar
            </p>
            <p className="mt-2 font-serif text-3xl font-semibold tracking-tight text-ink">
              {formatRupiah(order.totalAmount)}
            </p>
            <p className="mt-1 text-xs text-ink">
              Transfer {order.bankAccount.bankName} ·{" "}
              {formatDateShortId(order.createdAt)}
            </p>
          </div>
          <div className="rounded-xl border-[1.5px] border-ink bg-surface p-5 shadow-hard-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Metode
            </p>
            <p className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink">
              {metodeBank}
            </p>
            <p className="mt-1 text-xs text-muted">
              a.n. {order.bankAccount.accountHolder}
            </p>
          </div>
          <div className="rounded-xl border-[1.5px] border-ink bg-surface p-5 shadow-hard-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Status
            </p>
            <p className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink">
              {statusMeta.label}
            </p>
            <p className="mt-1 text-xs text-muted">{statusDate}</p>
          </div>
        </div>

        <div className="mt-5">
          <Link
            href="/pesanan"
            className={buttonVariants({
              variant: "dark",
              size: "sm",
              className: "px-5",
            })}
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Kembali ke semua pesanan
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
          <div className="space-y-6">
            <Card className="p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                Rincian pesanan
              </h2>

              <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted">Invoice</dt>
                  <dd className="mt-0.5 break-all font-medium text-ink">
                    {order.invoiceNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Produk</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {productLabel}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Siswa</dt>
                  <dd className="mt-0.5 break-all font-medium text-ink">
                    {student.email}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Tanggal</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {formatDateShortId(order.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Total</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {formatRupiah(order.totalAmount)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Status</dt>
                  <dd className="mt-0.5">
                    <Badge variant={statusMeta.badgeVariant}>
                      {statusMeta.label}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Akses kelas</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {order.status === "APPROVED" && order.verifiedAt
                      ? `Aktif sejak ${formatDateId(order.verifiedAt)}`
                      : accessLabel}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Masa berlaku</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {order.status === "REFUNDED" ? "Akses dicabut" : "Selamanya"}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 rounded-xl border border-subtle bg-cream p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Nota pembayaran
                </p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-muted">Subtotal</dt>
                    <dd className="font-medium text-ink">
                      {formatRupiah(order.subtotal)}
                    </dd>
                  </div>
                  {order.productDiscount > 0 && (
                    <div className="flex items-start justify-between gap-4">
                      <dt className="text-muted">
                        {productType === "course"
                          ? "Diskon kelas"
                          : "Diskon paket"}
                      </dt>
                      <dd className="font-medium text-ink">
                        {formatRupiah(-order.productDiscount)}
                      </dd>
                    </div>
                  )}
                  {order.couponDiscount > 0 && (
                    <div className="flex items-start justify-between gap-4">
                      <dt className="min-w-0 break-words text-muted">
                        Kupon {order.coupon?.promoCode ?? ""}
                      </dt>
                      <dd className="shrink-0 font-medium text-ink">
                        {formatRupiah(-order.couponDiscount)}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-4 border-t border-subtle pt-2">
                    <dt className="font-semibold text-ink">Total bayar</dt>
                    <dd className="font-semibold text-ink">
                      {formatRupiah(order.totalAmount)}
                    </dd>
                  </div>
                </dl>
              </div>

              {(effectiveStatus === "PENDING_PAYMENT" ||
                ((order.status === "REJECTED" ||
                  effectiveStatus === "EXPIRED" ||
                  effectiveStatus === "CANCELLED") &&
                  reorderHref)) && (
                <div className="mt-5 flex flex-wrap gap-3 border-t border-subtle pt-5">
                  {effectiveStatus === "PENDING_PAYMENT" && (
                    <Link
                      href={`/pesanan/${order.invoiceNumber}/bayar`}
                      className={buttonVariants({
                        variant: "primary",
                        size: "sm",
                        className: "px-5",
                      })}
                    >
                      Lanjutkan pembayaran
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  )}
                  {order.status === "REJECTED" && reorderHref && (
                    <Link
                      href={reorderHref}
                      className={buttonVariants({
                        variant: "primary",
                        size: "sm",
                        className: "px-5",
                      })}
                    >
                      Buat pesanan baru
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  )}
                  {(effectiveStatus === "EXPIRED" ||
                    effectiveStatus === "CANCELLED") &&
                    reorderHref && (
                      <Link
                        href={reorderHref}
                        className={buttonVariants({
                          variant: "primary",
                          size: "sm",
                          className: "px-5",
                        })}
                      >
                        Pesan ulang
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    )}
                </div>
              )}
            </Card>

            <Card id="bukti-pembayaran" className="p-6 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                    Bukti pembayaran
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    Transfer {order.bankAccount.bankName} · a.n.{" "}
                    {order.bankAccount.accountHolder}
                  </p>
                </div>

                {proofUrl && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusMeta.badgeVariant}>
                      {statusMeta.label}
                    </Badge>
                    <a
                      href={proofUrl}
                      download={order.paymentProofName ?? "bukti-transfer"}
                      className={buttonVariants({
                        variant: "dark",
                        size: "sm",
                        className: "px-4",
                      })}
                    >
                      <Download aria-hidden="true" className="h-4 w-4" />
                      Unduh bukti
                    </a>
                    <a
                      href={proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({
                        variant: "secondary",
                        size: "sm",
                        className:
                          "rounded-full border-[1.5px] border-ink bg-surface px-4",
                      })}
                    >
                      Buka
                      <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </div>

              {proofUrl ? (
                <>
                  <div className="mt-5 rounded-xl border border-subtle bg-cream p-4 sm:p-6">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={proofUrl}
                      alt={`Bukti transfer pesanan ${order.invoiceNumber}`}
                      width={1200}
                      height={900}
                      className="mx-auto max-h-[520px] w-auto max-w-full rounded-xl border border-subtle bg-surface object-contain"
                    />
                  </div>

                  <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-subtle pt-5 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        Nominal
                      </dt>
                      <dd className="mt-1 font-semibold text-ink">
                        {formatRupiah(order.totalAmount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        Metode
                      </dt>
                      <dd className="mt-1 font-semibold text-ink">
                        {metodeBank}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        Diverifikasi
                      </dt>
                      <dd className="mt-1 font-semibold text-ink">
                        {order.verifiedAt
                          ? formatDateTimeId(order.verifiedAt)
                          : "Belum diverifikasi"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        Diunggah
                      </dt>
                      <dd className="mt-1 font-semibold text-ink">
                        {order.transferredAt
                          ? formatDateTimeId(order.transferredAt)
                          : formatDateShortId(order.createdAt)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-5 flex flex-col gap-3 border-t border-subtle pt-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 font-medium text-ink">
                        <FileText
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0"
                        />
                        <span className="break-all">
                          {order.paymentProofName ?? "bukti-transfer"}
                        </span>
                        {order.paymentProofSize ? (
                          <span className="text-muted">
                            · {formatFileSize(order.paymentProofSize)}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-1">
                        Bukti tersimpan aman · hanya admin yang dapat membuka
                        file asli
                      </p>
                    </div>
                    <Link
                      href="/kontak"
                      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-ink hover:underline"
                    >
                      Punya kendala? Hubungi admin
                      <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </>
              ) : (
                <div className="mt-5 rounded-xl border border-dashed border-subtle bg-cream px-5 py-8 text-center">
                  <p className="text-sm font-medium text-ink">
                    Belum ada bukti pembayaran
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {isFreeOrder && order.status === "APPROVED"
                      ? "Pesanan gratis aktif otomatis tanpa transfer sehingga tidak memerlukan bukti pembayaran."
                      : effectiveStatus === "PENDING_PAYMENT"
                        ? "Unggah foto bukti transfer agar pesanan bisa diverifikasi admin."
                        : order.status === "REJECTED"
                          ? "Pembayaran ditolak dan pesanan ini sudah final. Buat pesanan baru untuk mencoba lagi."
                          : "Bukti transfer tidak tersedia untuk pesanan ini."}
                  </p>
                  {effectiveStatus === "PENDING_PAYMENT" && (
                    <Link
                      href={`/pesanan/${order.invoiceNumber}/bayar`}
                      className={buttonVariants({
                        variant: "primary",
                        size: "sm",
                        className: "mt-4 px-5",
                      })}
                    >
                      Unggah bukti
                    </Link>
                  )}
                  {order.status === "REJECTED" && reorderHref && (
                    <Link
                      href={reorderHref}
                      className={buttonVariants({
                        variant: "primary",
                        size: "sm",
                        className: "mt-4 px-5",
                      })}
                    >
                      Buat pesanan baru
                    </Link>
                  )}
                </div>
              )}
            </Card>

            <Card className="p-6 sm:p-8">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                Riwayat status
              </h2>
              {timeline.length === 0 ? (
                <p className="mt-3 text-sm text-muted">
                  Belum ada riwayat status untuk pesanan ini.
                </p>
              ) : (
                <ol className="mt-4 space-y-4">
                  {timeline.map((log, index) => (
                    <li
                      key={`${log.timestamp}-${index}`}
                      className="flex items-start gap-3"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-ink"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">
                          {log.event}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {formatDateTimeId(log.timestamp)}
                        </p>
                        {log.note && (
                          <p className="mt-1 text-xs leading-relaxed text-muted">
                            {log.note}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <div className="space-y-5">
            {order.status === "APPROVED" && (
              <section
                aria-labelledby="akses-kelas-heading"
                className="rounded-2xl border-[1.5px] border-ink bg-olive p-6 text-surface shadow-hard"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-lime">
                  Akses kelas
                </p>
                <h2
                  id="akses-kelas-heading"
                  className="mt-2 font-serif text-xl font-semibold tracking-tight text-surface"
                >
                  {productLabel}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-surface">
                  {isFreeOrder
                    ? "Pesanan gratis sudah aktif otomatis tanpa transfer. Akses kelas aktif sepenuhnya."
                    : "Pembayaranmu sudah masuk. Akses kelas aktif sepenuhnya."}
                </p>
                <Link
                  href={accessHref}
                  className={buttonVariants({
                    variant: "primary",
                    size: "sm",
                    className: "mt-4 px-5",
                  })}
                >
                  Buka kelas
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
                <p className="mt-4 text-xs text-surface">
                  {accessLabel} · Selamanya
                </p>
              </section>
            )}

            <RefundCard
              invoiceNumber={order.invoiceNumber}
              totalAmount={order.totalAmount}
              eligibility={eligibilityView}
              initialRefund={initialRefund}
            />

            <Card className="p-6">
              <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                Butuh bantuan?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Ada kendala dengan pesanan ini? Tim kami siap membantu.
              </p>
              <Link
                href="/kontak"
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink underline underline-offset-2"
              >
                Hubungi admin
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </Card>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
