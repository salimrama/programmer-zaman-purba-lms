import { Check } from "lucide-react";
import {
  computePackagePricing,
  type PackageView,
} from "../_lib/packages";
import { getCardBgClass } from "../_lib/theme";
import { PackagePriceBlock } from "./PackagePriceBlock";

export function PackageCard({ pkg }: { pkg: PackageView }) {
  const pricing = computePackagePricing({
    pricingMode: pkg.pricingMode,
    priceValue: pkg.priceValue,
    finalPrice: pkg.finalPrice,
    courses: pkg.courses,
  });

  return (
    <article
      className={`flex h-full flex-col rounded-2xl border-[1.5px] border-ink p-6 shadow-hard ${getCardBgClass(pkg.cardTheme)}`}
    >
      <div className="flex items-start justify-between gap-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
        <span>Paket</span>
        <span>{pkg.courses.length} kelas</span>
      </div>
      <div aria-hidden="true" className="mt-2 h-px bg-ink/30" />

      <h3 className="mt-4 font-serif text-2xl font-semibold leading-tight tracking-tight text-ink">
        {pkg.title}
      </h3>
      <p className="mt-1.5 text-xs leading-relaxed text-ink">{pkg.tagline}</p>

      {pkg.courses.length > 0 ? (
        <ul className="mt-4 space-y-2">
          {pkg.courses.map((course) => (
            <li
              key={course.id}
              className="flex items-start gap-2 text-xs leading-relaxed text-ink"
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-ink bg-surface text-ink">
                <Check aria-hidden="true" className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
              <span>{course.title}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-xs text-ink">Kelas belum ditambahkan.</p>
      )}

      <div className="mt-auto pt-6">
        <PackagePriceBlock
          variant="inline"
          pricing={pricing}
          ctaHref={`/paket/${pkg.slug}`}
          ctaLabel="Pilih paket"
        />
      </div>
    </article>
  );
}
