import Link from "next/link";
import { Badge, buttonVariants, type BadgeVariant } from "@/components/ui";
import { cn, formatRupiah } from "@/lib/utils";
import type { PackagePricingResult } from "../_lib/packages";

export interface PackagePriceBlockProps {
  pricing: PackagePricingResult;
  ctaHref: string;
  ctaLabel: string;
  note?: string;
  badgeLabel?: string;
  badgeVariant?: BadgeVariant;
  variant?: "panel" | "inline";
  className?: string;
}

export function PackagePriceBlock({
  pricing,
  ctaHref,
  ctaLabel,
  note,
  badgeLabel,
  badgeVariant = "neutral",
  variant = "panel",
  className,
}: PackagePriceBlockProps) {
  const hasOriginal = pricing.originalPrice > pricing.finalPrice;

  if (variant === "inline") {
    return (
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink/15 bg-surface px-4 py-3",
          className,
        )}
      >
        <div className="min-w-0 flex-1 basis-28">
          {hasOriginal ? (
            <p className="text-xs text-muted line-through">
              {formatRupiah(pricing.originalPrice)}
            </p>
          ) : null}
          <p className="font-serif text-2xl font-semibold leading-tight tracking-tight text-ink">
            {formatRupiah(pricing.finalPrice)}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <p className="text-[11px] text-muted">sekali bayar</p>
            {pricing.savings > 0 ? (
              <span className="rounded-full bg-lime px-2 py-0.5 text-[10px] font-semibold text-ink">
                Hemat {formatRupiah(pricing.savings)}
              </span>
            ) : null}
          </div>
        </div>
        <Link
          href={ctaHref}
          className={buttonVariants({
            variant: "primary",
            size: "sm",
            className: "shrink-0 px-4",
          })}
        >
          {ctaLabel}
        </Link>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard",
        className,
      )}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        Harga paket
      </p>
      {hasOriginal ? (
        <p className="mt-1 text-sm text-muted line-through">
          {formatRupiah(pricing.originalPrice)}
        </p>
      ) : null}
      <p className="mt-1 font-serif text-4xl font-semibold leading-tight tracking-tight text-ink">
        {formatRupiah(pricing.finalPrice)}
      </p>
      {pricing.savings > 0 ? (
        <p className="mt-2">
          <span className="inline-flex rounded-full bg-lime px-3 py-1 text-[11px] font-semibold text-ink">
            Hemat {formatRupiah(pricing.savings)}
          </span>
        </p>
      ) : null}
      {badgeLabel ? (
        <p className="mt-2">
          <Badge variant={badgeVariant}>{badgeLabel}</Badge>
        </p>
      ) : null}
      <Link
        href={ctaHref}
        className={buttonVariants({
          variant: "primary",
          size: "md",
          className: "mt-4 w-full",
        })}
      >
        {ctaLabel}
      </Link>
      {note ? <p className="mt-2 text-xs leading-relaxed text-muted">{note}</p> : null}
    </div>
  );
}
