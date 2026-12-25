import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { buttonVariants } from "@/components/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { prisma } from "@/lib/db";
import { CourseCard, type CourseCardData } from "./_components/CourseCard";
import { FeaturedPackageCard } from "./_components/FeaturedPackageCard";
import { PublicLoading } from "./_components/PublicLoading";
import { getFeaturedPackage } from "./_lib/package-queries";
import { rankCourses } from "./_lib/recommendations";
import { getPublicSessionUser } from "./_lib/session";

const KEUNGGULAN_ITEMS = [
  {
    number: "01",
    tone: "bg-coral text-ink",
    title: "Harga lebih ringkas",
    description:
      "Sekali bayar untuk kelas satuan atau paket, tanpa biaya langganan bulanan.",
  },
  {
    number: "02",
    tone: "bg-lime text-ink",
    title: "Modul terbuka",
    description:
      "Materi bertanda preview bisa dilihat sebelum membeli, tanpa perlu mendaftar akun.",
  },
  {
    number: "03",
    tone: "bg-purple text-ink",
    title: "Akses selamanya",
    description:
      "Sekali beli, materi dan pembaruannya bisa diakses kapan saja.",
  },
  {
    number: "04",
    tone: "bg-olive text-surface",
    title: "Materi berurutan",
    description:
      "Belajar bertahap dari dasar sampai siap dipraktikkan sendiri.",
  },
];

interface HomeCourseCandidate extends CourseCardData {
  createdAt: Date;
  _count: {
    enrollments: number;
    orders: number;
  };
}

async function HomeContent() {
  await connection();

  const sessionUser = await getPublicSessionUser();
  const [allCourses, publishedCourseCount, featuredPackage, materialCount] =
    await Promise.all([
      prisma.course.findMany({
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        take: 60,
        select: {
          id: true,
          slug: true,
          title: true,
          category: true,
          level: true,
          price: true,
          discountPrice: true,
          cardTheme: true,
          createdAt: true,
          _count: { select: { enrollments: true, orders: true } },
        },
      }),
      prisma.course.count({ where: { status: "PUBLISHED" } }),
      getFeaturedPackage(),
      prisma.material.count({
        where: { chapter: { course: { status: "PUBLISHED" } } },
      }),
    ]);

  const ranked = rankCourses<HomeCourseCandidate>(allCourses, sessionUser?.onboardingData);
  const recommendedCourses = ranked.courses.slice(0, 3);

  return (
    <div className="animate-page-enter mx-auto max-w-6xl px-4 pb-8 sm:px-6">
      <section className="grid grid-cols-1 items-center gap-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Kursus coding mandiri
          </p>
          <h1 className="mt-4 max-w-2xl font-serif text-4xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[3.5rem]">
            Belajar coding dengan{" "}
            <span className="italic text-[#4a641d]">arah</span> yang jelas
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            Kelas mandiri dengan modul terbuka, materi berurutan, dan akses
            selamanya setelah pembelian.
          </p>
        </div>

        <div className="relative mx-auto h-64 w-full max-w-[380px] sm:h-72">
          <div
            aria-hidden="true"
            className="absolute right-4 top-0 h-36 w-64 -rotate-3 rounded-xl border-[1.5px] border-ink bg-purple px-4 py-3 shadow-hard-sm sm:w-72"
          >
            <p className="font-serif text-sm font-semibold tracking-tight text-ink">
              03&nbsp;&nbsp;Framework
            </p>
          </div>
          <div
            aria-hidden="true"
            className="absolute right-10 top-6 h-36 w-64 rotate-1 rounded-xl border-[1.5px] border-ink bg-lime px-4 py-3 shadow-hard-sm sm:right-14 sm:w-72"
          >
            <p className="font-serif text-sm font-semibold tracking-tight text-ink">
              02&nbsp;&nbsp;AI Agent
            </p>
          </div>
          <div
            aria-hidden="true"
            className="absolute left-2 top-12 w-64 -rotate-2 rounded-xl border-[1.5px] border-ink bg-coral p-5 shadow-hard sm:left-4 sm:w-72"
          >
            <p className="font-serif text-4xl font-semibold leading-none tracking-tight text-ink">
              01
            </p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink">
              Kategori populer
            </p>
            <p className="mt-1 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink">
              Coding
            </p>
            <p className="mt-5 border-t border-ink/30 pt-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink">
              {publishedCourseCount} kelas · {materialCount} materi
            </p>
          </div>
          <Link
            href="/kelas"
            className={buttonVariants({
              variant: "purple",
              size: "md",
              className: "absolute -bottom-2 right-0 px-5 py-2",
            })}
          >
            Belajar
          </Link>
        </div>
      </section>

      <section className="mt-16 sm:mt-20" aria-labelledby="keunggulan-heading">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Keunggulan
        </p>
        <h2
          id="keunggulan-heading"
          className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
        >
          Belajar lebih hemat dan terarah
        </h2>
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {KEUNGGULAN_ITEMS.map((item) => (
            <div
              key={item.number}
              className="card-3d rounded-2xl bg-surface p-5"
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-lg border-[1.5px] border-ink text-xs font-bold ${item.tone}`}
                aria-hidden="true"
              >
                {item.number}
              </span>
              <h3 className="mt-3 text-base font-semibold text-ink">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-16 sm:mt-20" aria-labelledby="paket-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Paket unggulan
            </p>
            <h2
              id="paket-heading"
              className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
            >
              Satu paket, beberapa kelas sekaligus
            </h2>
          </div>
          <Link
            href="/paket"
            className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4 hover:text-muted"
          >
            Lihat semua paket
          </Link>
        </div>

        <div className="mt-6">
          {featuredPackage ? (
            <FeaturedPackageCard
              pkg={featuredPackage}
              ctaHref={`/paket/${featuredPackage.slug}`}
              ctaLabel="Lihat paket"
            />
          ) : (
            <EmptyState
              title="Paket belajar belum tersedia"
              description="Admin belum menerbitkan paket bundling. Sementara itu, jelajahi kelas satuan di katalog."
              action={
                <Link
                  href="/kelas"
                  className={buttonVariants({ variant: "secondary", size: "md" })}
                >
                  Jelajahi kelas
                </Link>
              }
            />
          )}
        </div>
      </section>

      <section className="mt-16 sm:mt-20" aria-labelledby="rekomendasi-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              {ranked.personalized
                ? "Rekomendasi untukmu"
                : "Paling banyak dibeli"}
            </p>
            <h2
              id="rekomendasi-heading"
              className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
            >
              {ranked.personalized
                ? "Kelas yang cocok dengan tujuanmu"
                : "Kelas populer"}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {ranked.personalized ? (
              <Link
                href="/onboarding"
                className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4 hover:text-muted"
              >
                Ubah preferensi
              </Link>
            ) : null}
            <Link
              href="/kelas"
              className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4 hover:text-muted"
            >
              Lihat semua kelas
            </Link>
          </div>
        </div>

        <h3 className="sr-only">Daftar kelas pilihan</h3>
        {recommendedCourses.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {recommendedCourses.map((course) => (
              <CourseCard
                key={course.slug}
                course={{
                  slug: course.slug,
                  title: course.title,
                  category: course.category,
                  level: course.level,
                  price: course.price,
                  discountPrice: course.discountPrice,
                  cardTheme: course.cardTheme,
                }}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            className="mt-6"
            title="Belum ada kelas yang diterbitkan"
            description="Katalog kelas masih kosong. Silakan kembali lagi nanti atau hubungi admin untuk informasi jadwal kelas."
            action={
              <Link
                href="/kontak"
                className={buttonVariants({ variant: "secondary", size: "md" })}
              >
                Hubungi admin
              </Link>
            }
          />
        )}
      </section>

      <section
        className="mt-16 rounded-2xl border-[1.5px] border-ink bg-lime p-6 shadow-hard sm:mt-20 sm:p-10"
        aria-labelledby="cta-heading"
      >
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
              Mulai belajar
            </p>
            <h2
              id="cta-heading"
              className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
            >
              Siap belajar coding dengan arah yang jelas?
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink">
              Buat akun gratis, pilih kelas atau paket, dan simpan progres
              belajarmu di satu tempat.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {sessionUser ? (
              <>
                <Link
                  href="/kelas-saya"
                  className={buttonVariants({ variant: "dark", size: "lg" })}
                >
                  Buka kelas saya
                </Link>
                <Link
                  href="/kelas"
                  className={buttonVariants({
                    variant: "secondary",
                    size: "lg",
                    className: "border-ink",
                  })}
                >
                  Lihat katalog
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/daftar"
                  className={buttonVariants({ variant: "dark", size: "lg" })}
                >
                  Daftar sekarang
                </Link>
                <Link
                  href="/kelas"
                  className={buttonVariants({
                    variant: "secondary",
                    size: "lg",
                    className: "border-ink",
                  })}
                >
                  Jelajahi kelas
                </Link>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<PublicLoading label="Memuat beranda..." />}>
      <HomeContent />
    </Suspense>
  );
}
