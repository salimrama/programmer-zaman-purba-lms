import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { formatRupiah } from "@/lib/utils";
import { formatDateShortId } from "@/lib/payment/order-utils";
import type { PaymentViewData } from "./types";

interface PaymentNotaProps {
  payment: PaymentViewData;
  children?: ReactNode;
  methodNote?: string;
}

export function PaymentNota({
  payment,
  children,
  methodNote,
}: PaymentNotaProps) {
  const discountLabel =
    payment.productType === "course" ? "Diskon kelas" : "Diskon paket";

  return (
    <Card className="p-6">
      <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
        Nota pembayaran
      </h2>

      <div className="mt-4">
        <p className="font-sans text-base font-bold text-ink">
          {payment.productTitle}
        </p>
        <p className="mt-0.5 text-xs text-muted">{payment.productMeta}</p>
      </div>

      <dl className="mt-4 space-y-2 border-t border-subtle pt-4 text-sm">
        <div className="flex items-start justify-between gap-4">
          <dt className="text-muted">No. pesanan</dt>
          <dd className="text-right font-medium text-ink">
            {payment.invoiceNumber}
          </dd>
        </div>
        <div className="flex items-start justify-between gap-4">
          <dt className="text-muted">Tanggal</dt>
          <dd className="text-right font-medium text-ink">
            {formatDateShortId(payment.createdAt)}
          </dd>
        </div>
      </dl>

      <dl className="mt-4 space-y-2.5 border-t border-subtle pt-4 text-sm">
        <div className="flex items-start justify-between gap-4">
          <dt className="text-muted">Subtotal</dt>
          <dd className="font-medium text-ink">
            {formatRupiah(payment.subtotal)}
          </dd>
        </div>
        {payment.productDiscount > 0 && (
          <div className="flex items-start justify-between gap-4">
            <dt className="text-muted">{discountLabel}</dt>
            <dd className="font-medium text-ink">
              {formatRupiah(-payment.productDiscount)}
            </dd>
          </div>
        )}
        {payment.couponDiscount > 0 && (
          <div className="flex items-start justify-between gap-4">
            <dt className="min-w-0 break-words text-muted">
              Kupon {payment.couponCode ?? ""}
            </dt>
            <dd className="shrink-0 font-medium text-ink">
              {formatRupiah(-payment.couponDiscount)}
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-4 border-t border-subtle pt-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <span className="text-sm text-muted">Total pembayaran</span>
          <span className="font-serif text-3xl font-semibold tracking-tight text-ink">
            {formatRupiah(payment.totalAmount)}
          </span>
        </div>

        {children}

        <p className="mt-3 text-xs text-muted">
          Metode: {payment.method}
          {methodNote ? ` (${methodNote})` : ""}
        </p>
      </div>
    </Card>
  );
}
