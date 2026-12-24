import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminPageHeader,
  KpiCard,
  OrderApproveButton,
  OrderRejectButton,
  StatusBadge,
} from "@/components/admin";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn, formatRupiah } from "@/lib/utils";
import {
  formatDateTimeId,
  formatShortDateId,
  parseTimeline,
  storageFileUrl,
} from "@/app/admin/_lib/format";

export const instant = false;

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ invoice: string }>;
}) {
  await connection();
  const { invoice } = await params;
  const order = await prisma.order.findUnique({
    where: { invoiceNumber: decodeURIComponent(invoice) },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      course: { select: { id: true, title: true, slug: true } },
      package: {
        select: {
          id: true,
          title: true,
          slug: true,
          packageCourses: {
            orderBy: { order: "asc" },
            select: { course: { select: { id: true, title: true } } },
          },
        },
      },
      bankAccount: true,
      coupon: { select: { promoCode: true } },
      verifiedBy: { select: { name: true } },
      refundRequest: {
        select: {
          id: true,
          status: true,
          reason: true,
          recommendedPercent: true,
          approvedPercent: true,
          refundedAmount: true,
          createdAt: true,
        },
      },
    },
  });

  if (!order) {
    notFound();
  }

  const productLabel =
    order.course?.title ?? order.package?.title ?? "Produk tidak tersedia";
  const proofUrl = storageFileUrl(order.paymentProofPath);

  const timelineEntries = parseTimeline(order.timelineLogs);
  if (timelineEntries.length === 0) {
    timelineEntries.push({
      event: "Pesanan dibuat",
      timestamp: order.createdAt.toISOString(),
    });
    if (order.transferredAt) {
      timelineEntries.push({
        event: "Bukti transfer diunggah",
        timestamp: order.transferredAt.toISOString(),
      });
    }
    if (order.verifiedAt) {
      timelineEntries.push({
        event: "Pembayaran disetujui",
        timestamp: order.verifiedAt.toISOString(),
      });
    }
    if (order.refundRequest) {
      timelineEntries.push({
        event: "Refund diajukan",
        timestamp: order.refundRequest.createdAt.toISOString(),
        note: order.refundRequest.reason,
      });
    }
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Pesanan / Detail pesanan"
        title="Detail pesanan"
        description={`${order.invoiceNumber} · ${formatShortDateId(order.createdAt)} · ${order.user.name}`}
        actions={<StatusBadge value={order.status} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Total pembayaran"
          value={formatRupiah(order.totalAmount)}
          highlight
        />
        <KpiCard label="Metode" value="Transfer bank" />
        <KpiCard label="Produk" value={productLabel} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-subtle bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Informasi pesanan
            </h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Invoice
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {order.invoiceNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Produk
                </dt>
                <dd className="mt-1 font-medium text-ink">{productLabel}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Siswa
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {order.user.name}
                  <span className="block text-muted">{order.user.email}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Tanggal
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {formatShortDateId(order.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Total
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {formatRupiah(order.totalAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Status
                </dt>
                <dd className="mt-1">
                  <StatusBadge value={order.status} />
                </dd>
              </div>
              {order.package && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Kelas dalam paket
                  </dt>
                  <dd className="mt-1 text-ink">
                    {order.package.packageCourses
                      .map((item) => item.course.title)
                      .join(", ") || "Belum ada kelas"}
                  </dd>
                </div>
              )}
              {(order.subtotal !== order.totalAmount ||
                order.couponDiscount > 0 ||
                order.coupon) && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Rincian pembayaran
                  </dt>
                  <dd className="mt-1 space-y-1 text-ink">
                    <p className="flex justify-between gap-4">
                      <span>Subtotal</span>
                      <span>{formatRupiah(order.subtotal)}</span>
                    </p>
                    {order.productDiscount > 0 && (
                      <p className="flex justify-between gap-4 text-muted">
                        <span>Diskon produk</span>
                        <span>-{formatRupiah(order.productDiscount)}</span>
                      </p>
                    )}
                    {order.couponDiscount > 0 && (
                      <p className="flex justify-between gap-4 text-muted">
                        <span>
                          Potongan kupon
                          {order.coupon ? ` (${order.coupon.promoCode})` : ""}
                        </span>
                        <span>-{formatRupiah(order.couponDiscount)}</span>
                      </p>
                    )}
                  </dd>
                </div>
              )}
              {order.rejectionReason && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Alasan penolakan
                  </dt>
                  <dd className="mt-1 text-[#a6261e]">
                    {order.rejectionReason}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <section className="rounded-2xl border border-subtle bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                Bukti pembayaran
              </h2>
              {proofUrl && (
                <a
                  href={proofUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
                >
                  Buka bukti
                </a>
              )}
            </div>
            {proofUrl ? (
              <div className="mt-4 grid gap-5 md:grid-cols-[1fr_240px]">
                <div className="overflow-hidden rounded-xl border border-subtle bg-sand p-2">
                  <Image
                    src={proofUrl}
                    alt={`Bukti transfer pesanan ${order.invoiceNumber}`}
                    width={900}
                    height={1200}
                    unoptimized
                    className="h-auto w-full rounded-lg object-contain"
                  />
                </div>
                <div className="rounded-xl border border-subtle bg-cream p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Detail transfer
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 items-center justify-center rounded-lg bg-olive text-[10px] font-bold text-surface"
                    >
                      {order.bankAccount.bankName.slice(0, 4).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-xs text-muted">Bank tujuan</p>
                      <p className="text-sm font-medium text-ink">
                        {order.bankAccount.bankName}
                      </p>
                    </div>
                  </div>
                  <dl className="mt-4 space-y-3 border-t border-subtle pt-4 text-sm">
                    <div>
                      <dt className="text-xs text-muted">Rekening tujuan</dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        {order.bankAccount.accountNumber}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Atas nama</dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        {order.bankAccount.accountHolder}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Waktu transfer</dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        {order.transferredAt
                          ? formatDateTimeId(order.transferredAt)
                          : "Belum tercatat"}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-5 rounded-xl border border-subtle bg-surface p-3.5">
                    <p className="text-xs text-muted">Jumlah ditransfer</p>
                    <p className="mt-0.5 font-serif text-2xl font-semibold text-ink">
                      {formatRupiah(order.totalAmount)}
                    </p>
                  </div>
                  <p className="mt-3 text-xs text-muted">
                    Pastikan nominal transfer sesuai dengan total pesanan.
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-subtle px-4 py-8 text-center text-sm text-muted">
                Siswa belum mengunggah bukti transfer untuk pesanan ini.
              </p>
            )}
            {order.paymentProofName && (
              <p className="mt-3 text-xs text-muted">
                {order.paymentProofName}
                {order.transferredAt
                  ? ` · Diunggah ${formatDateTimeId(order.transferredAt)}`
                  : ""}
              </p>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-subtle bg-surface p-5">
            {order.status === "PENDING_VERIFICATION" ? (
              <>
                <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                  Verifikasi pesanan
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Periksa bukti pembayaran sebelum menyetujui atau menolak.
                </p>
                <div className="mt-4 space-y-3">
                  <OrderApproveButton invoice={order.invoiceNumber} />
                  <OrderRejectButton invoice={order.invoiceNumber} />
                </div>
              </>
            ) : order.refundRequest ? (
              <>
                <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                  Konfirmasi refund
                </h2>
                <div className="mt-3 flex items-center gap-2">
                  <StatusBadge value={order.refundRequest.status} />
                </div>
                <p className="mt-3 text-sm text-muted">
                  {order.refundRequest.reason}
                </p>
                <Link
                  href={`/admin/pesanan/${encodeURIComponent(order.invoiceNumber)}/refund`}
                  className={cn(
                    buttonVariants({ variant: "coral", size: "md" }),
                    "mt-4 w-full",
                  )}
                >
                  Kelola refund
                </Link>
              </>
            ) : order.status === "APPROVED" ? (
              <>
                <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                  Pesanan terverifikasi
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Pembayaran sudah disetujui
                  {order.verifiedBy
                    ? ` oleh ${order.verifiedBy.name}`
                    : ""}
                  {order.verifiedAt
                    ? ` pada ${formatDateTimeId(order.verifiedAt)}`
                    : ""}
                  . Akses kelas siswa sudah aktif.
                </p>
              </>
            ) : (
              <>
                <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                  Status pesanan
                </h2>
                <div className="mt-3">
                  <StatusBadge value={order.status} />
                </div>
                <p className="mt-3 text-sm text-muted">
                  {order.status === "PENDING_PAYMENT"
                    ? "Pesanan masih menunggu pembayaran dan belum bisa diverifikasi."
                    : order.status === "REJECTED"
                      ? "Pembayaran pesanan ini sudah ditolak (final). Siswa perlu membuat pesanan baru untuk mencoba lagi."
                      : "Tidak ada tindakan verifikasi yang diperlukan untuk status pesanan ini."}
                </p>
              </>
            )}
          </section>

          <section className="rounded-2xl border border-subtle bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Riwayat status
            </h2>
            {timelineEntries.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Belum ada riwayat status untuk pesanan ini.
              </p>
            ) : (
              <ol className="mt-4 space-y-4">
                {timelineEntries.map((entry, index) => (
                  <li key={`${entry.timestamp}-${index}`} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-olive"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">
                        {entry.event}
                      </p>
                      <p className="text-xs text-muted">
                        {formatDateTimeId(entry.timestamp)}
                      </p>
                      {entry.note && (
                        <p className="mt-1 text-xs text-muted">{entry.note}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
