import { Check } from "lucide-react";
import {
  computePackagePricing,
  type PackageView,
} from "../_lib/packages";
import { getCardBgClass } from "../_lib/theme";
import { PackagePriceBlock } from "./PackagePriceBlock";

export interface FeaturedPackageCardProps {
  pkg: PackageView;
  ctaHref: string;
  ctaLabel: string;
  titleAs?: "h2" | "h3" | "p";
  className?: string;
}

export function FeaturedPackageCard({
  pkg,
  ctaHref,
  ctaLabel,
  titleAs = "h3",
  className,
}: FeaturedPackageCardProps) {
  const pricing = computePackagePricing({
    pricingMode: pkg.pricingMode,
    priceValue: pkg.priceValue,
    finalPrice: pkg.finalPrice,
    courses: pkg.courses,
  });
  const cardClass = `rounded-2xl border-[1.5px] border-ink p-6 shadow-hard sm:p-8 ${getCardBgClass(pkg.cardTheme)} ${className ?? ""}`;
  const titleClass =
    "mt-3 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl";

  return (
    <article className={cardClass}>
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div>
          {pkg.isFeatured ? (
            <span className="inline-flex rounded-full bg-olive px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-surface">
              Paling lengkap
            </span>
          ) : (
            <span className="inline-flex rounded-full border border-ink px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
              Paket belajar
            </span>
          )}

          {titleAs === "h2" ? (
            <h2 className={titleClass}>{pkg.title}</h2>
          ) : titleAs === "p" ? (
            <p className={titleClass}>{pkg.title}</p>
          ) : (
            <h3 className={titleClass}>{pkg.title}</h3>
          )}

          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink">
            {pkg.tagline}
          </p>

          {pkg.courses.length > 0 ? (
            <ul className="mt-5 space-y-2.5">
              {pkg.courses.map((course) => (
                <li
                  key={course.id}
                  className="flex items-start gap-2.5 text-sm text-ink"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-ink text-surface">
                    <Check aria-hidden="true" className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                  <span>{course.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5 text-sm text-ink">
              Kelas untuk paket ini belum ditambahkan.
            </p>
          )}
        </div>

        <PackagePriceBlock
          pricing={pricing}
          ctaHref={ctaHref}
          ctaLabel={ctaLabel}
          note="Akses semua kelas di paket ini, berlaku selamanya."
        />
      </div>
    </article>
  );
}
