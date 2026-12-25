import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  buttonVariants,
} from "@/components/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { FeaturedPackageCard } from "../_components/FeaturedPackageCard";
import { PackageCard } from "../_components/PackageCard";
import { PublicLoading } from "../_components/PublicLoading";
import { StackedCards } from "../_components/StackedCards";
import { getPublishedPackages } from "../_lib/package-queries";

export const metadata = {
  title: "Paket kelas",
};

const PACKAGE_FAQS = [
  {
    question: "Apa bedanya membeli paket dan kelas satuan?",
    answer:
      "Paket menggabungkan beberapa kelas dengan harga lebih ringkas. Kelas di dalam paket tetap bisa dibuka satu per satu seperti biasa.",
  },
  {
    question: "Apakah akses paket berlaku selamanya?",
    answer:
      "Ya. Sekali bayar, semua kelas di paket bisa diakses kapan saja, termasuk pembaruan materinya.",
  },
  {
    question: "Bisakah saya membeli paket setelah membeli satu kelas?",
    answer:
      "Tidak. Paket belum bisa dipesan jika salah satu kelas di dalamnya sudah kamu miliki dengan akses aktif atau masih tertahan di pesanan lain yang menunggu pembayaran atau verifikasi. Selesaikan atau batalkan pesanan tersebut, lalu pilih kelas satuan lain di katalog.",
  },
];

const FAQ_TONES = ["bg-lime text-ink", "bg-purple text-ink", "bg-coral text-ink"];

async function PaketContent() {
  await connection();
  const packages = await getPublishedPackages();
  const featured = packages[0] ?? null;
  const otherPackages = packages.slice(1);
  const stackTitle = featured
    ? featured.title.replace(/^Paket\s+/i, "") || featured.title
    : "Paket kelas";

  return (
    <div className="animate-page-enter mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-12">
      <header className="grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Paket belajar
          </p>
          <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
            Paket kelas
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            Beberapa kelas sekaligus dengan harga lebih ringkas. Pilih paket
            yang pas, semua kelas di dalamnya bisa diakses selamanya.
          </p>
        </div>
        <StackedCards
          variant="package"
          eyebrow="Paket 01"
          title={stackTitle}
          meta={
            featured
              ? `${featured.courses.length} kelas · sekali bayar`
              : "Sekali bayar"
          }
          ariaLabel="Ilustrasi paket kelas unggulan"
        />
      </header>

      {packages.length === 0 ? (
        <EmptyState
          className="mt-10"
          title="Belum ada paket belajar"
          description="Admin belum menerbitkan paket bundling. Sementara itu, jelajahi kelas satuan di katalog."
          action={
            <Link
              href="/kelas"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              Jelajahi kelas
            </Link>
          }
        />
      ) : (
        <>
          <section className="mt-10" aria-labelledby="paket-unggulan-heading">
            <h2 id="paket-unggulan-heading" className="sr-only">
              Paket unggulan
            </h2>
            {featured ? (
              <FeaturedPackageCard
                pkg={featured}
                ctaHref={`/paket/${featured.slug}`}
                ctaLabel={`Pilih ${featured.title}`}
              />
            ) : null}
          </section>

          {otherPackages.length > 0 ? (
            <section className="mt-8" aria-labelledby="paket-lain-heading">
              <h2 id="paket-lain-heading" className="sr-only">
                Paket lainnya
              </h2>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {otherPackages.map((pkg) => (
                  <PackageCard key={pkg.id} pkg={pkg} />
                ))}
              </div>
            </section>
          ) : null}

          <section
            className="mt-16 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start"
            aria-labelledby="faq-heading"
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                Pertanyaan umum
              </p>
              <h2
                id="faq-heading"
                className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
              >
                Sebelum memilih paket
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Masih ada yang belum jelas? Tanya langsung sebelum membayar.
              </p>

              <div className="mt-6 rounded-2xl border-[1.5px] border-ink bg-purple p-5 shadow-hard">
                <p className="text-sm font-semibold text-ink">Masih ragu?</p>
                <Link
                  href="/kontak"
                  className="mt-2 flex min-h-11 items-center justify-between gap-4 text-sm font-semibold text-ink underline-offset-4 hover:underline"
                >
                  Tanya admin
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div>
              <Accordion type="single" collapsible className="w-full">
                {PACKAGE_FAQS.map((faq, index) => (
                  <AccordionItem key={faq.question} value={`faq-${index}`}>
                    <AccordionTrigger className="items-start gap-4 py-4">
                      <span className="flex flex-1 items-start gap-4">
                        <span
                          aria-hidden="true"
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-[1.5px] border-ink text-xs font-bold ${FAQ_TONES[index % FAQ_TONES.length]}`}
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="text-base font-semibold leading-snug text-ink">
                          {faq.question}
                        </span>
                      </span>
                    </AccordionTrigger>
                    <AccordionContent className="pl-12 text-sm leading-relaxed text-muted">
                      {faq.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default function PaketPage() {
  return (
    <Suspense fallback={<PublicLoading label="Memuat paket belajar..." />}>
      <PaketContent />
    </Suspense>
  );
}
