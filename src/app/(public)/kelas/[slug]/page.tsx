import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Award, CheckCircle2 } from "lucide-react";
import { Badge, buttonVariants } from "@/components/ui";
import { checkProductAccess, type ProductAccessResult } from "@/lib/payment/access";
import { findOrderConflict, type OrderConflict } from "@/lib/order-conflicts";
import { prisma } from "@/lib/db";
import { formatRupiah } from "@/lib/utils";
import { CERTIFICATE_MIN_QUIZ_SCORE_PERCENT } from "@/lib/learning-rules";
import { PublicLoading } from "../../_components/PublicLoading";
import {
  type CurriculumChapterData,
  type PreviewMaterialData,
} from "../../_lib/course-detail";
import { parseStringArray } from "../../_lib/packages";
import { getPublicSessionUser } from "../../_lib/session";
import {
  getCardBgClass,
  getLevelLabel,
  getMaterialTypeLabel,
} from "../../_lib/theme";
import { CourseCurriculum } from "./CourseCurriculum";

export const metadata = {
  title: "Detail kelas",
};

interface CourseDetailPageProps {
  params: Promise<{ slug: string }>;
}

function normalizeMaterialType(value: string): PreviewMaterialData["type"] {
  if (
    value === "VIDEO" ||
    value === "ARTICLE" ||
    value === "QUIZ" ||
    value === "SLIDE"
  ) {
    return value;
  }
  return "ARTICLE";
}

function normalizeVideoSource(
  value: string | null,
): PreviewMaterialData["videoSource"] {
  if (value === "LOCAL" || value === "YOUTUBE") {
    return value;
  }
  return null;
}

function joinList(items: string[]) {
  if (items.length === 0) {
    return "";
  }
  if (items.length === 1) {
    return items[0];
  }
  return `${items.slice(0, -1).join(", ")}, dan ${items[items.length - 1]}`;
}

async function CourseDetailContent({ params }: CourseDetailPageProps) {
  await connection();
  const { slug } = await params;

  const course = await prisma.course.findFirst({
    where: { slug, status: "PUBLISHED" },
    select: {
      id: true,
      slug: true,
      title: true,
      category: true,
      level: true,
      price: true,
      discountPrice: true,
      description: true,
      cardTheme: true,
      hasCertificateTemplate: true,
      chapters: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          title: true,
          order: true,
          materials: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              title: true,
              type: true,
              isFreePreview: true,
              durationSeconds: true,
            },
          },
        },
      },
    },
  });

  if (!course) {
    notFound();
  }

  const previewMaterialIds = course.chapters.flatMap((chapter) =>
    chapter.materials
      .filter((material) => material.isFreePreview)
      .map((material) => material.id),
  );
  const [previewMaterials, sessionUser] = await Promise.all([
    prisma.material.findMany({
      where: { id: { in: previewMaterialIds } },
      select: {
        id: true,
        videoSource: true,
        videoPathOrUrl: true,
        articleContent: true,
        articleImagePath: true,
        articleTags: true,
        slidePdfPath: true,
        slideOriginalPath: true,
        _count: { select: { quizQuestions: true } },
      },
    }),
    getPublicSessionUser(),
  ]);
  const previewById = new Map(
    previewMaterials.map((material) => [material.id, material]),
  );
  let access: ProductAccessResult = { owned: false, pendingOrder: null };
  let activeConflict: OrderConflict | null = null;
  if (sessionUser?.id) {
    access = await checkProductAccess(sessionUser.id, {
      productType: "course",
      productId: course.id,
      slug: course.slug,
      title: course.title,
      courseIds: [course.id],
    });
    if (!access.owned && !access.pendingOrder) {
      activeConflict = await findOrderConflict(sessionUser.id, {
        productType: "course",
        productId: course.id,
        slug: course.slug,
        title: course.title,
        courseIds: [course.id],
      });
    }
  }
  const pendingOrder = access.owned ? null : access.pendingOrder;

  const chapters: CurriculumChapterData[] = course.chapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    order: chapter.order,
    materials: chapter.materials.map((material) => {
      const type = normalizeMaterialType(material.type);
      const isPreview = material.isFreePreview;
      const previewDetail = isPreview
        ? previewById.get(material.id)
        : undefined;
      const slidePath =
        previewDetail?.slidePdfPath ??
        (previewDetail?.slideOriginalPath &&
        previewDetail.slideOriginalPath.toLowerCase().endsWith(".pdf")
          ? previewDetail.slideOriginalPath
          : null);

      return {
        id: material.id,
        title: material.title,
        type,
        isFreePreview: isPreview,
        durationSeconds: material.durationSeconds,
        videoSource: isPreview
          ? normalizeVideoSource(previewDetail?.videoSource ?? null)
          : null,
        videoPathOrUrl: isPreview
          ? (previewDetail?.videoPathOrUrl ?? null)
          : null,
        articleContent: isPreview
          ? (previewDetail?.articleContent ?? null)
          : null,
        articleImagePath: isPreview
          ? (previewDetail?.articleImagePath ?? null)
          : null,
        articleTags: isPreview
          ? parseStringArray(previewDetail?.articleTags)
          : [],
        slidePreviewAvailable:
          isPreview && type === "SLIDE" && Boolean(slidePath),
        quizQuestionCount:
          isPreview && type === "QUIZ"
            ? (previewDetail?._count.quizQuestions ?? 0)
            : 0,
      };
    }),
  }));

  const materialCount = chapters.reduce(
    (total, chapter) => total + chapter.materials.length,
    0,
  );
  const chapterCount = chapters.length;
  const presentTypes = Array.from(
    new Set(
      chapters.flatMap((chapter) =>
        chapter.materials.map((material) =>
          getMaterialTypeLabel(material.type).toLowerCase(),
        ),
      ),
    ),
  );

  const hasDiscount =
    course.discountPrice !== null && course.discountPrice < course.price;
  const finalPrice = hasDiscount
    ? (course.discountPrice as number)
    : course.price;
  const savings = hasDiscount ? course.price - finalPrice : 0;

  const heroBullets: string[] = [
    materialCount > 0
      ? `${materialCount} materi dalam ${chapterCount} bab`
      : "Materi sedang disiapkan admin",
  ];
  if (presentTypes.length > 0) {
    heroBullets.push(`Materi ${joinList(presentTypes)}`);
  }
  heroBullets.push("Akses selamanya setelah pembelian");
  heroBullets.push(
    course.hasCertificateTemplate
      ? `Sertifikat kelulusan PNG setelah semua materi selesai dan skor kuis minimal ${CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}%`
      : "Materi dapat diakses kapan saja setelah pembelian",
  );

  const requirements = [
    "Laptop atau PC dengan koneksi internet",
    course.level === "PEMULA"
      ? "Tidak perlu pengalaman coding sebelumnya"
      : course.level === "MENENGAH"
        ? "Sudah familiar dengan dasar pemrograman"
        : "Sudah terbiasa menulis kode dan proyek kecil",
    "Mengerti cara mengoperasikan komputer",
  ];

  const enrollHref = access.owned
    ? `/belajar/${course.slug}`
    : pendingOrder
      ? pendingOrder.href
      : activeConflict
        ? activeConflict.redirectUrl
        : `/checkout?course=${encodeURIComponent(course.slug)}`;
  const conflictInPackage =
    activeConflict?.kind === "pending_order" &&
    activeConflict.productType === "package";
  const enrollLabel = access.owned
    ? "Buka kelas"
    : pendingOrder
      ? pendingOrder.ctaLabel
      : activeConflict
        ? conflictInPackage
          ? "Lihat pesanan paket"
          : activeConflict.ctaLabel
        : "Beli kelas";
  const statusBadge: {
    label: string;
    variant: "success" | "warning";
  } | null = access.owned
    ? { label: "Sudah dimiliki", variant: "success" }
    : pendingOrder
      ? { label: pendingOrder.statusLabel, variant: "warning" }
      : activeConflict
        ? {
            label: conflictInPackage
              ? "Sudah di pesanan paket"
              : activeConflict.statusLabel,
            variant: "warning",
          }
        : null;
  const purchaseNote = access.owned
    ? "Kamu sudah memiliki akses aktif ke kelas ini."
    : pendingOrder
      ? pendingOrder.status === "PENDING_PAYMENT"
        ? `Pesanan ${pendingOrder.invoiceNumber} masih menunggu pembayaran. Lanjutkan pembayaran sebelum batas waktu.`
        : `Pesanan ${pendingOrder.invoiceNumber} sedang menunggu verifikasi admin.`
      : activeConflict
        ? activeConflict.message
        : "Akses semua materi kelas ini, berlaku selamanya.";

  return (
    <div className="animate-page-enter mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-12">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Kelas
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          {course.title}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          {course.description}
        </p>
      </header>

      <div className="mt-8">
        <section
          aria-label="Ringkasan kelas"
          className={`card-3d rounded-2xl p-6 sm:p-8 ${getCardBgClass(course.cardTheme)}`}
        >
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
          <div>
            <span className="inline-flex rounded-full bg-olive px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-surface">
              {course.category}
            </span>
            <p className="mt-4 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
              {course.title}
            </p>
            <p className="mt-2 text-sm text-ink">
              {getLevelLabel(course.level)} · {chapterCount} bab ·{" "}
              {materialCount} materi
            </p>
            <ul className="mt-4 space-y-2.5">
              {heroBullets.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm text-ink"
                >
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Harga kelas
            </p>
            {hasDiscount ? (
              <p className="mt-1 text-sm text-muted line-through">
                {formatRupiah(course.price)}
              </p>
            ) : null}
            <p className="mt-1 font-serif text-4xl font-semibold leading-tight tracking-tight text-ink">
              {formatRupiah(finalPrice)}
            </p>
            {savings > 0 ? (
              <p className="mt-2">
                <span className="inline-flex rounded-full bg-lime px-3 py-1 text-[11px] font-semibold text-ink">
                  Hemat {formatRupiah(savings)}
                </span>
              </p>
            ) : null}
            {statusBadge ? (
              <p className="mt-2">
                <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
              </p>
            ) : null}
            <Link
              href={enrollHref}
              className={buttonVariants({
                variant: "primary",
                size: "md",
                className: statusBadge ? "mt-3 w-full" : "mt-4 w-full",
              })}
            >
              {enrollLabel}
            </Link>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {purchaseNote}
            </p>
            </div>
          </div>
        </section>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="kurikulum-heading"
          className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Kurikulum
          </p>
          <h2
            id="kurikulum-heading"
            className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
          >
            Yang akan dipelajari
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Materi disusun berurutan dari bab pertama. Tekan Lihat preview pada
            materi bertanda Free Preview untuk mencoba sebelum membeli.
          </p>
          <CourseCurriculum chapters={chapters} />
        </section>

        <div className="space-y-6">
          <section
            aria-labelledby="persyaratan-heading"
            className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Sebelum mulai
            </p>
            <h2
              id="persyaratan-heading"
              className="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink"
            >
              Persyaratan
            </h2>
            <ul className="mt-4 space-y-2.5">
              {requirements.map((item) => (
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
          </section>

          <section
            aria-labelledby="sertifikat-heading"
            className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border-[1.5px] border-ink bg-lime text-ink">
              <Award aria-hidden="true" className="h-5 w-5" />
            </span>
            <h2
              id="sertifikat-heading"
              className="mt-3 font-serif text-2xl font-semibold tracking-tight text-ink"
            >
              Sertifikat kelulusan
            </h2>
            {course.hasCertificateTemplate ? (
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Selesaikan seluruh materi dan capai skor terbaik minimal{" "}
                {CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}% pada setiap kuis untuk
                mendapatkan sertifikat kelulusan PNG dengan kode unik.
                Sertifikat dapat diunduh dari halaman kelulusan kelas.
              </p>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Template sertifikat untuk kelas ini belum disiapkan admin.
                Hubungi{" "}
                <Link
                  href="/kontak"
                  className="font-medium text-ink underline underline-offset-2"
                >
                  Kontak admin
                </Link>{" "}
                bila kamu membutuhkan informasi sertifikat.
              </p>
            )}
          </section>
        </div>
      </div>

      <div className="mt-8">
        <Link
          href="/kelas"
          className={buttonVariants({
            variant: "primary",
            size: "md",
          })}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Kembali ke daftar kelas
        </Link>
      </div>
    </div>
  );
}

export default function CourseDetailPage({ params }: CourseDetailPageProps) {
  return (
    <Suspense fallback={<PublicLoading label="Memuat detail kelas..." />}>
      <CourseDetailContent params={params} />
    </Suspense>
  );
}
