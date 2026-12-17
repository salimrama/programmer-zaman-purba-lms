import Link from "next/link";
import { ArrowRight, Check, Clock } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatDateTimeId } from "@/lib/payment/order-utils";
import { formatRupiah } from "@/lib/utils";
import { PaymentNota } from "./PaymentNota";
import { TransferAccountCard } from "./TransferAccountCard";
import type { PaymentViewData } from "./types";

export function PaymentConfirmation({
  payment,
}: {
  payment: PaymentViewData;
}) {
  const submittedAtLabel = formatDateTimeId(
    payment.transferredAt ?? payment.createdAt,
  );

  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        PEMBAYARAN
      </p>
      <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
        Pembayaran terkirim
      </h1>
      <p className="mt-3 max-w-2xl text-sm text-muted sm:text-base">
        Terima kasih! Bukti pembayaranmu sudah kami terima.
      </p>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="space-y-6">
          <section
            aria-labelledby="menunggu-konfirmasi-heading"
            className="rounded-2xl border-[1.5px] border-ink bg-lime p-6 shadow-hard sm:p-8"
          >
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-surface"
              >
                <Clock className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
                  Menunggu konfirmasi
                </p>
                <h2
                  id="menunggu-konfirmasi-heading"
                  className="mt-1 font-serif text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl"
                >
                  Tunggu admin mengonfirmasi pembayaranmu
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink">
                  Pembayaran untuk {payment.productTitle} sudah kami terima.
                  Verifikasi biasanya memakan waktu 1×24 jam.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <Badge variant="warning" className="gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-coral"
                />
                Menunggu verifikasi
              </Badge>
              <p className="text-xs font-semibold text-ink">
                {payment.invoiceNumber} · {formatRupiah(payment.totalAmount)}
              </p>
            </div>
          </section>

          <Card className="p-6 sm:p-8">
            <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
              Status pembayaran
            </h2>

            <ol className="mt-5 space-y-3">
              <li className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-ink bg-lime text-ink"
                  >
                    <Check className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Pembayaran dikirim
                    </p>
                    <p className="text-xs text-muted">
                      {submittedAtLabel} · Bukti transfer diterima
                    </p>
                  </div>
                </div>
                <span className="pl-10 text-xs font-medium text-muted sm:pl-0">
                  Selesai
                </span>
              </li>

              <li className="rounded-xl border border-ink bg-lime px-4 py-3">
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink text-surface"
                    >
                      <Clock className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        Verifikasi admin
                      </p>
                      <p className="text-xs text-ink">
                        Menunggu konfirmasi admin
                      </p>
                    </div>
                  </div>
                  <span className="pl-10 text-xs font-medium text-ink sm:pl-0">
                    Sedang diperiksa
                  </span>
                </div>
              </li>

              <li className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="h-7 w-7 shrink-0 rounded-full border border-subtle bg-surface"
                  />
                  <div>
                    <p className="text-sm font-semibold text-muted">
                      Akses kelas aktif
                    </p>
                    <p className="text-xs text-muted">
                      Otomatis setelah pembayaran dikonfirmasi
                    </p>
                  </div>
                </div>
                <span className="pl-10 text-xs font-medium text-muted sm:pl-0">
                  Menunggu
                </span>
              </li>
            </ol>
          </Card>

          <div className="flex flex-wrap gap-3">
            <Link
              href={`/pesanan/${payment.invoiceNumber}`}
              className={buttonVariants({
                variant: "primary",
                size: "sm",
                className: "px-5",
              })}
            >
              Lihat detail pesanan
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <Link
              href={payment.productType === "package" ? "/paket" : "/kelas"}
              className={buttonVariants({
                variant: "primary",
                size: "sm",
                className: "px-5",
              })}
            >
              Kembali ke daftar{" "}
              {payment.productType === "package" ? "paket" : "kelas"}
            </Link>
          </div>
        </div>

        <div className="space-y-5">
          <TransferAccountCard payment={payment} />

          <PaymentNota payment={payment}>
            <dl className="mt-4 space-y-2 border-t border-subtle pt-4 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Status</dt>
                <dd>
                  <Badge variant="warning" className="gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full bg-coral"
                    />
                    Menunggu verifikasi
                  </Badge>
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted">
              Kami akan mengirim email setelah pembayaran dikonfirmasi.
            </p>
          </PaymentNota>
        </div>
      </div>
    </>
  );
}
