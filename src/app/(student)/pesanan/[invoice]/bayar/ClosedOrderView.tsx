import Link from "next/link";
import { ArrowRight, Clock, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  formatDateTimeId,
  getOrderStatusMeta,
  type TimelineLog,
} from "@/lib/payment/order-utils";
import { cn, formatRupiah } from "@/lib/utils";
import { PaymentNota } from "./PaymentNota";
import type { PaymentViewData } from "./types";

interface ClosedOrderViewProps {
  payment: PaymentViewData;
  orderStatus: string;
  updatedAt: string;
  timeline: TimelineLog[];
  reorderHref: string | null;
  backHref: string;
  backLabel: string;
}

export function ClosedOrderView({
  payment,
  orderStatus,
  updatedAt,
  timeline,
  reorderHref,
  backHref,
  backLabel,
}: ClosedOrderViewProps) {
  const isCancelled = orderStatus === "CANCELLED";
  const statusMeta = getOrderStatusMeta(orderStatus);
  const productNoun = payment.productType === "package" ? "paket" : "kelas";
  const otherCatalogHref = payment.productType === "package" ? "/paket" : "/kelas";
  const otherCatalogLabel =
    payment.productType === "package"
      ? "Lihat paket lain"
      : "Lihat kelas lain";

  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        PEMBAYARAN
      </p>
      <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
        {isCancelled ? "Pesanan dibatalkan" : "Pesanan kedaluwarsa"}
      </h1>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className={buttonVariants({
            variant: "primary",
            size: "sm",
            className: "px-5",
          })}
        >
          {backLabel}
        </Link>
        <Badge variant={statusMeta.badgeVariant} className="gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              "h-2 w-2 rounded-full",
              statusMeta.badgeVariant === "success"
                ? "bg-[#265c2b]"
                : statusMeta.badgeVariant === "danger"
                  ? "bg-[#a6261e]"
                  : "bg-muted",
            )}
          />
          {statusMeta.label}
        </Badge>
      </div>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <Card className="p-6 sm:p-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            {isCancelled ? "PEMBATALAN" : "KEDALUWARSA"}
          </p>
          <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight text-ink">
            {isCancelled ? "Detail pembatalan" : "Detail pesanan kedaluwarsa"}
          </h2>
          <p className="mt-1 text-xs text-muted">
            {payment.invoiceNumber} · {formatDateTimeId(updatedAt)}
          </p>

          <div className="mt-5 border-t border-subtle pt-5">
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-[#b23a30] text-[#a6261e]"
              >
                {isCancelled ? (
                  <X className="h-6 w-6" />
                ) : (
                  <Clock className="h-6 w-6" />
                )}
              </span>
              <div className="min-w-0">
                <h3 className="font-serif text-xl font-semibold tracking-tight text-ink">
                  {isCancelled
                    ? "Tidak ada yang perlu dibayar"
                    : "Batas pembayaran sudah lewat"}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {isCancelled
                    ? `Pesanan ${payment.invoiceNumber} sudah ditutup dan tidak akan diproses. ${payment.productTitle} bisa kamu pesan lagi kapan saja.`
                    : `Pesanan ${payment.invoiceNumber} sudah melewati batas pembayaran 24 jam dan tidak akan diproses. ${payment.productTitle} bisa kamu pesan lagi kapan saja.`}
                </p>
              </div>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-subtle pt-5 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Nomor pesanan
              </dt>
              <dd className="mt-1 font-medium text-ink">
                {payment.invoiceNumber}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Status
              </dt>
              <dd
                className={`mt-1 font-medium ${isCancelled ? "text-[#a6261e]" : "text-muted"}`}
              >
                {statusMeta.label}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Dana tertagih
              </dt>
              <dd className="mt-1 font-medium text-ink">
                {formatRupiah(0)}
              </dd>
            </div>
          </dl>

          {timeline.length > 0 && (
            <div className="mt-5 border-t border-subtle pt-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Riwayat pesanan
              </p>
              <ol className="mt-3 space-y-2.5">
                {timeline.map((log, index) => (
                  <li
                    key={`${log.timestamp}-${index}`}
                    className="flex flex-col gap-1 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                  >
                    <span className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-ink/40"
                      />
                      <span className="text-ink">{log.event}</span>
                    </span>
                    <span className="pl-4 text-xs text-muted sm:shrink-0 sm:pl-0">
                      {formatDateTimeId(log.timestamp)}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-3 border-t border-subtle pt-5">
            {reorderHref && (
              <Link
                href={reorderHref}
                className={buttonVariants({
                  variant: "primary",
                  size: "md",
                  className: "px-5",
                })}
              >
                Pesan ulang {productNoun}
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            )}
            <Link
              href={otherCatalogHref}
              className={buttonVariants({
                variant: "secondary",
                size: "md",
              })}
            >
              {otherCatalogLabel}
            </Link>
          </div>

          <p className="mt-4 text-xs text-muted">
            Butuh bantuan soal {isCancelled ? "pembatalan" : "pesanan"} ini?{" "}
            <Link
              href="/kontak"
              className="font-semibold text-ink underline underline-offset-2"
            >
              Hubungi admin
            </Link>
          </p>
        </Card>

        <div className="space-y-5">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Status pesanan
              </p>
              <p className="text-xs text-muted">
                {formatDateTimeId(updatedAt)}
              </p>
            </div>
            <div className="mt-3">
              <Badge variant={statusMeta.badgeVariant} className="gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-[#a6261e]"
                />
                {statusMeta.label}
              </Badge>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              {isCancelled
                ? "Pembayaran belum diterima, jadi tidak ada dana yang perlu dikembalikan."
                : "Batas waktu pembayaran sudah lewat, jadi pesanan ditutup tanpa tagihan."}
            </p>
          </Card>

          <PaymentNota
            payment={payment}
            methodNote={isCancelled ? "dibatalkan" : "kedaluwarsa"}
          >
            <div className="mt-4 rounded-xl bg-sand p-3 text-xs leading-relaxed text-muted">
              Tidak ada tagihan. Pembayaran untuk pesanan ini belum pernah
              diterima, jadi tidak ada refund.
            </div>
          </PaymentNota>
        </div>
      </div>
    </>
  );
}
