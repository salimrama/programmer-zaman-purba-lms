"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { copyToClipboard } from "@/lib/payment/clipboard";
import { cn, formatRupiah } from "@/lib/utils";

export interface CheckoutBankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface CheckoutClientProps {
  productType: "course" | "package";
  productId: string;
  productTitle: string;
  productMeta: string;
  regularPrice: number;
  productDiscount: number;
  basePrice: number;
  discountLabel: string;
  bankAccounts: CheckoutBankAccount[];
  backHref: string;
  backLabel: string;
}

interface AppliedCouponState {
  promoCode: string;
  discount: number;
}

interface CouponValidateResponse {
  valid?: boolean;
  error?: string;
  message?: string;
  discount?: number;
  coupon?: {
    id?: string;
    promoCode?: string;
  };
}

interface CreateOrderResponse {
  error?: string;
  code?: string;
  existingOrderId?: string;
  existingOrderHref?: string;
  redirectUrl?: string;
  continueHref?: string;
  order?: {
    invoiceNumber?: string;
    status?: string;
  };
}

export function CheckoutClient({
  productType,
  productId,
  productTitle,
  productMeta,
  regularPrice,
  productDiscount,
  basePrice,
  discountLabel,
  bankAccounts,
  backHref,
  backLabel,
}: CheckoutClientProps) {
  const router = useRouter();
  const [selectedBankId, setSelectedBankId] = useState(
    bankAccounts[0]?.id ?? "",
  );
  const [copiedBankId, setCopiedBankId] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] =
    useState<AppliedCouponState | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedBank =
    bankAccounts.find((account) => account.id === selectedBankId) ?? null;
  const couponDiscount = appliedCoupon?.discount ?? 0;
  const totalAmount = Math.max(0, basePrice - couponDiscount);
  const isFreeOrder = totalAmount === 0;

  async function handleCopyAccount(account: CheckoutBankAccount) {
    try {
      await copyToClipboard(account.accountNumber);
      setCopiedBankId(account.id);
      toast.success("Nomor rekening disalin", {
        description: `${account.bankName} ${account.accountNumber}`,
      });
    } catch {
      toast.error("Gagal menyalin nomor rekening", {
        description: "Salin nomor rekening secara manual.",
      });
    }
  }

  async function handleApplyCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = couponInput.trim();

    if (!code) {
      setAppliedCoupon(null);
      setCouponError("Masukkan kode kupon terlebih dahulu.");
      return;
    }

    setValidatingCoupon(true);
    setCouponError(null);

    try {
      const requestBody: {
        code: string;
        subtotal: number;
        courseId?: string;
        packageId?: string;
      } = {
        code,
        subtotal: basePrice,
      };
      if (productType === "course") {
        requestBody.courseId = productId;
      } else {
        requestBody.packageId = productId;
      }

      const response = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });
      const payload = (await response
        .json()
        .catch(() => null)) as CouponValidateResponse | null;

      if (
        !response.ok ||
        !payload?.valid ||
        !payload.coupon?.promoCode ||
        typeof payload.discount !== "number"
      ) {
        setAppliedCoupon(null);
        setCouponError(
          payload?.error ?? "Kupon tidak dapat diterapkan. Silakan coba lagi.",
        );
        return;
      }

      setAppliedCoupon({
        promoCode: payload.coupon.promoCode,
        discount: payload.discount,
      });
      setCouponInput(payload.coupon.promoCode);
      setCouponError(null);
      toast.success("Kupon diterapkan", {
        description: `Potongan ${formatRupiah(payload.discount)}.`,
      });
    } catch {
      setAppliedCoupon(null);
      setCouponError(
        "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setValidatingCoupon(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  }

  async function handleSubmitOrder() {
    if (!selectedBankId) {
      setSubmitError("Pilih rekening bank tujuan transfer terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productType,
          productId,
          bankAccountId: selectedBankId,
          couponCode: appliedCoupon?.promoCode ?? null,
        }),
      });
      const payload = (await response
        .json()
        .catch(() => null)) as CreateOrderResponse | null;

      if (!response.ok || !payload?.order?.invoiceNumber) {
        const message =
          payload?.error ?? "Pesanan gagal dibuat. Silakan coba lagi.";
        const continueHref =
          payload?.redirectUrl ??
          payload?.continueHref ??
          payload?.existingOrderHref ??
          null;

        if (response.status === 409 && continueHref) {
          const isConflict =
            payload?.code === "ORDER_CONFLICT" ||
            payload?.code === "PRODUCT_OWNED_CONFLICT";
          toast.info(
            isConflict
              ? "Pesanan bentrok dengan pesanan aktif"
              : "Pesanan untuk produk ini sudah ada",
            { description: message },
          );
          router.push(continueHref);
          return;
        }

        setSubmitError(message);
        toast.error("Pesanan gagal dibuat", { description: message });
        return;
      }

      if (payload.order.status === "APPROVED") {
        toast.success("Pesanan gratis aktif", {
          description: "Akses kelas langsung aktif tanpa transfer.",
        });
        router.push(`/pesanan/${payload.order.invoiceNumber}`);
        return;
      }
      router.push(`/pesanan/${payload.order.invoiceNumber}/bayar`);
    } catch {
      setSubmitError(
        "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="space-y-6">
          <Card className="p-6 sm:p-8">
            <h2
              id="pilih-bank-heading"
              className="font-serif text-2xl font-semibold tracking-tight text-ink"
            >
              1. Pilih bank
            </h2>
            <p className="mt-1 text-sm text-muted">
              {isFreeOrder
                ? "Total pesanan Rp0 sehingga tidak perlu transfer. Pilih rekening bank sebagai data pesanan."
                : "Transfer ke rekening berikut, lalu lanjutkan ke pembayaran."}
            </p>

            <div
              role="radiogroup"
              aria-labelledby="pilih-bank-heading"
              className="mt-5 space-y-3"
            >
              {bankAccounts.map((account) => {
                const selected = account.id === selectedBankId;
                return (
                  <div
                    key={account.id}
                    className={cn(
                      "flex flex-col gap-3 rounded-xl border-[1.5px] p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
                      selected
                        ? "border-ink bg-lime"
                        : "border-subtle bg-surface hover:border-ink",
                    )}
                  >
                    <label className="flex flex-1 cursor-pointer items-start gap-3">
                      <input
                        type="radio"
                        name="bankAccountId"
                        value={account.id}
                        checked={selected}
                        onChange={() => setSelectedBankId(account.id)}
                        className="mt-1 h-5 w-5 shrink-0 accent-[#182218]"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-muted">
                          Transfer bank {account.bankName}
                        </span>
                        <span className="block break-all font-sans text-lg font-bold tracking-tight text-ink">
                          {account.accountNumber}
                        </span>
                        <span className="block text-xs text-muted">
                          a.n. {account.accountHolder}
                        </span>
                      </span>
                    </label>

                    <Button
                      type="button"
                      variant="surface"
                      size="sm"
                      onClick={() => void handleCopyAccount(account)}
                      aria-label={`Salin nomor rekening ${account.bankName} ${account.accountNumber}`}
                      className="min-h-11 shrink-0 self-start px-4 font-semibold sm:self-auto"
                    >
                      {copiedBankId === account.id ? (
                        <>
                          <Check aria-hidden="true" className="h-4 w-4" />
                          Disalin
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="h-4 w-4" />
                          Salin
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 text-xs text-muted">
              {isFreeOrder
                ? "Rekening bank hanya dicatat sebagai data pesanan karena total Rp0."
                : "Pastikan nominal transfer sesuai total di ringkasan pembayaran."}
            </p>
          </Card>

          <Card className="p-6 sm:p-8">
            <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
              2. Kode kupon
            </h2>
            <p className="mt-1 text-sm text-muted">
              Masukkan kode promo untuk potongan tambahan. Minimal belanja kupon
              dihitung dari harga setelah diskon kelas atau paket.
            </p>

            <form
              onSubmit={(event) => void handleApplyCoupon(event)}
              className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start"
              noValidate
            >
              <Input
                id="coupon-code"
                label="Kode kupon"
                containerClassName="flex-1"
                value={couponInput}
                onChange={(event) => {
                  const value = event.target.value;
                  setCouponInput(value);
                  setCouponError(null);
                  if (
                    appliedCoupon &&
                    value.trim().toUpperCase() !== appliedCoupon.promoCode
                  ) {
                    setAppliedCoupon(null);
                  }
                }}
                error={couponError ?? undefined}
                placeholder="Contoh: HEMAT50"
                autoComplete="off"
                maxLength={40}
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={validatingCoupon}
                className="mt-0 min-h-11 w-full px-5 sm:mt-[26px] sm:w-auto"
              >
                {validatingCoupon ? "Memeriksa..." : "Terapkan"}
              </Button>
            </form>

            {appliedCoupon && (
              <p
                role="status"
                className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>
                    Kupon {appliedCoupon.promoCode} diterapkan · potongan{" "}
                    {formatRupiah(appliedCoupon.discount)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="min-h-11 rounded-lg px-2 text-xs font-semibold text-ink underline underline-offset-2 hover:text-olive"
                >
                  Hapus kupon
                </button>
              </p>
            )}
          </Card>
        </div>

        <Card className="p-6">
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
            Ringkasan pembayaran
          </h2>

          <div className="mt-4">
            <p className="font-sans text-base font-bold text-ink">
              {productTitle}
            </p>
            <p className="mt-0.5 text-xs text-muted">{productMeta}</p>
          </div>

          <dl className="mt-5 space-y-2.5 border-t border-subtle pt-5 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-medium text-ink">
                {formatRupiah(regularPrice)}
              </dd>
            </div>
            {productDiscount > 0 && (
              <div className="flex items-start justify-between gap-4">
                <dt className="text-muted">{discountLabel}</dt>
                <dd className="font-medium text-ink">
                  {formatRupiah(-productDiscount)}
                </dd>
              </div>
            )}
            {appliedCoupon && (
              <div className="flex items-start justify-between gap-4">
                <dt className="min-w-0 break-words text-muted">
                  Kupon {appliedCoupon.promoCode}
                </dt>
                <dd className="shrink-0 font-medium text-ink">
                  {formatRupiah(-appliedCoupon.discount)}
                </dd>
              </div>
            )}
          </dl>

          <div className="mt-5 border-t border-subtle pt-5">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <span className="text-sm text-muted">Total pembayaran</span>
              <span className="font-serif text-3xl font-semibold tracking-tight text-ink">
                {formatRupiah(totalAmount)}
              </span>
            </div>

            {isFreeOrder && (
              <p
                role="status"
                className="mt-3 rounded-xl border border-[#265c2b] bg-[#e3f1d8] px-3.5 py-2.5 text-xs leading-relaxed text-[#265c2b]"
              >
                Gratis dan aktif otomatis tanpa transfer. Pesanan langsung
                berstatus terverifikasi setelah dibuat.
              </p>
            )}

            {submitError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-3.5 py-2.5 text-xs text-[#a6261e]"
              >
                {submitError}
              </p>
            )}

            <Button
              type="button"
              variant="primary"
              size="lg"
              className="mt-4 w-full"
              disabled={submitting}
              onClick={() => void handleSubmitOrder()}
            >
              {submitting
                ? "Memproses pesanan..."
                : isFreeOrder
                  ? "Aktifkan pesanan gratis"
                  : "Lanjutkan ke pembayaran"}
              {!submitting && (
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              )}
            </Button>

            <p className="mt-3 text-xs text-muted">
              Metode:{" "}
              {isFreeOrder
                ? "Gratis (aktif otomatis)"
                : selectedBank
                  ? `Transfer bank ${selectedBank.bankName}`
                  : "Pilih rekening bank"}
            </p>
          </div>
        </Card>
      </div>

      <div className="mt-8">
        <Link
          href={backHref}
          className={buttonVariants({
            variant: "primary",
            size: "sm",
            className: "px-5",
          })}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {backLabel}
        </Link>
      </div>
    </>
  );
}
