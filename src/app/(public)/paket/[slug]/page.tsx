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
import { getPublicSessionUser } from "../../_lib/session";
import { getCardBgClass } from "../../_lib/theme";
import { checkProductAccess, type ProductAccessResult } from "@/lib/payment/access";
import { findOrderConflict, type OrderConflict } from "@/lib/order-conflicts";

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

function DetailHero({
  pkg,
  access,
  activeConflict,
}: {
  pkg: PackageView;
  access: ProductAccessResult;
  activeConflict: OrderConflict | null;
}) {
  const pricing = computePackagePricing({
    pricingMode: pkg.pricingMode,
    priceValue: pkg.priceValue,
    finalPrice: pkg.finalPrice,
    courses: pkg.courses,
  });
  const pendingOrder = access.owned ? null : access.pendingOrder;
  const conflict = access.owned || pendingOrder ? null : activeConflict;
  const ctaHref = access.owned
    ? "/kelas-saya"
    : pendingOrder
      ? pendingOrder.href
      : conflict
        ? conflict.redirectUrl
        : `/checkout?package=${encodeURIComponent(pkg.slug)}`;
  const ctaLabel = access.owned
    ? "Buka kelas"
    : pendingOrder
      ? pendingOrder.ctaLabel
      : conflict
        ? conflict.kind === "pending_order"
          ? conflict.productType === "package"
            ? "Lihat pesanan paket"
            : "Lihat pesanan kelas"
          : "Buka kelas saya"
        : "Beli paket";
  const badge = access.owned
    ? { label: "Sudah dimiliki", variant: "success" as const }
    : pendingOrder
      ? { label: pendingOrder.statusLabel, variant: "warning" as const }
      : conflict
        ? {
            label:
              conflict.kind === "pending_order"
                ? "Bentrok dengan pesanan aktif"
                : "Sebagian sudah dimiliki",
            variant: "warning" as const,
          }
        : null;
  const note = access.owned
    ? "Kamu sudah memiliki akses aktif ke semua kelas di paket ini."
    : pendingOrder
      ? pendingOrder.status === "PENDING_PAYMENT"
        ? `Pesanan ${pendingOrder.invoiceNumber} masih menunggu pembayaran. Lanjutkan pembayaran sebelum batas waktu.`
        : `Pesanan ${pendingOrder.invoiceNumber} sedang menunggu verifikasi admin.`
      : conflict
        ? conflict.message
        : "Akses semua kelas di paket ini, berlaku selamanya.";

  return (
    <section
      aria-label="Ringkasan paket"
      className={`card-3d rounded-2xl p-6 sm:p-8 ${getCardBgClass(pkg.cardTheme)}`}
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
          ctaHref={ctaHref}
          ctaLabel={ctaLabel}
          note={note}
          badgeLabel={badge?.label}
          badgeVariant={badge?.variant}
        />
      </div>
    </section>
  );
}

async function PaketDetailContent({ params }: PaketDetailPageProps) {
  await connection();
  const { slug } = await params;
  const [pkg, sessionUser] = await Promise.all([
    getPublishedPackageBySlug(slug),
    getPublicSessionUser(),
  ]);

  if (!pkg) {
    notFound();
  }

  let access: ProductAccessResult = { owned: false, pendingOrder: null };
  let activeConflict: OrderConflict | null = null;
  if (sessionUser?.id) {
    const target = {
      productType: "package" as const,
      productId: pkg.id,
      slug: pkg.slug,
      title: pkg.title,
      courseIds: pkg.courses.map((course) => course.id),
    };
    access = await checkProductAccess(sessionUser.id, target);
    if (!access.owned && !access.pendingOrder) {
      activeConflict = await findOrderConflict(sessionUser.id, target);
    }
  }

  return (
    <div className="animate-page-enter mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-12">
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
        <DetailHero pkg={pkg} access={access} activeConflict={activeConflict} />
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
