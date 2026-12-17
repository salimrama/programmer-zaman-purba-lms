import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { buttonVariants } from "@/components/ui";
import { PackagePriceBlock } from "../../_components/PackagePriceBlock";
import { PublicLoading } from "../../_components/PublicLoading";
import {
  computePackagePricing,
  type PackageView,
} from "../../_lib/packages";
import { getPublishedPackageBySlug } from "../../_lib/package-queries";
import { getCardBgClass } from "../../_lib/theme";

export const metadata = {
  title: "Detail paket",
};

interface PaketDetailPageProps {
  params: Promise<{ slug: string }>;
}

const PACKAGE_HERO_BULLETS = [
  "Akses semua kelas di paket ini",
  "Sekali bayar, berlaku selamanya",
  "Progres belajar tersimpan di akunmu",
  "Kelas dapat dibuka satu per satu",
];

function DetailHero({ pkg }: { pkg: PackageView }) {
  const pricing = computePackagePricing({
    pricingMode: pkg.pricingMode,
    priceValue: pkg.priceValue,
    finalPrice: pkg.finalPrice,
    courses: pkg.courses,
  });

  return (
    <section
      aria-label="Ringkasan paket"
      className={`rounded-2xl border-[1.5px] border-ink p-6 shadow-hard sm:p-8 ${getCardBgClass(pkg.cardTheme)}`}
    >
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div>
          <span className="inline-flex rounded-full bg-olive px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-surface">
            {pkg.isFeatured ? "Paling lengkap" : "Paket belajar"}
          </span>
          <p className="mt-3 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
            {pkg.title}
          </p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink">
            {pkg.tagline}
          </p>
          <ul className="mt-5 space-y-2.5">
            {PACKAGE_HERO_BULLETS.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-ink">
                <CheckCircle2
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <PackagePriceBlock
          pricing={pricing}
          ctaHref={`/checkout?package=${encodeURIComponent(pkg.slug)}`}
          ctaLabel="Beli paket"
          note="Akses semua kelas di paket ini, berlaku selamanya."
        />
      </div>
    </section>
  );
}

async function PaketDetailContent({ params }: PaketDetailPageProps) {
  await connection();
  const { slug } = await params;
  const pkg = await getPublishedPackageBySlug(slug);

  if (!pkg) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-12">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Paket belajar
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          {pkg.title}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          {pkg.tagline}
        </p>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted">
          {pkg.description}
        </p>
      </header>

      <div className="mt-8">
        <DetailHero pkg={pkg} />
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 md:grid-cols-2">
        <section
          aria-labelledby="paket-kurikulum-heading"
          className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Kurikulum
          </p>
          <h2
            id="paket-kurikulum-heading"
            className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink"
          >
            Yang akan dipelajari
          </h2>
          {pkg.courses.length > 0 ? (
            <ul className="mt-4 space-y-2.5">
              {pkg.courses.map((course) => (
                <li
                  key={course.id}
                  className="flex items-start gap-2.5 text-sm text-ink"
                >
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#4a641d]"
                  />
                  <Link
                    href={`/kelas/${course.slug}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {course.title}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">
              Admin belum menambahkan kelas ke paket ini.
            </p>
          )}
        </section>

        <section
          aria-labelledby="paket-persyaratan-heading"
          className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Sebelum mulai
          </p>
          <h2
            id="paket-persyaratan-heading"
            className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink"
          >
            Persyaratan
          </h2>
          {pkg.requirements.length > 0 ? (
            <ul className="mt-4 space-y-2.5">
              {pkg.requirements.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm text-ink"
                >
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#4a641d]"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted">
              Belum ada persyaratan tambahan yang dicatat admin untuk paket ini.
            </p>
          )}
        </section>
      </div>

      <div className="mt-8">
        <Link
          href="/paket"
          className={buttonVariants({ variant: "primary", size: "md" })}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Kembali ke daftar paket
        </Link>
      </div>
    </div>
  );
}

export default function PaketDetailPage({ params }: PaketDetailPageProps) {
  return (
    <Suspense fallback={<PublicLoading label="Memuat detail paket..." />}>
      <PaketDetailContent params={params} />
    </Suspense>
  );
}
