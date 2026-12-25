import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Download,
  ExternalLink,
  Lock,
} from "lucide-react";
import { StudentShell } from "@/components/student/StudentShell";
import {
  getUnreadNotificationCount,
  requireStudentSession,
} from "@/components/student/server-session";
import { CourseOutline } from "@/components/player/CourseOutline";
import { buttonVariants } from "@/components/ui/Button";
import type { CourseCardTheme, OutlineChapter } from "@/components/player/types";
import { prisma } from "@/lib/db";
import { formatDateId } from "@/lib/utils";
import { buildFileUrl } from "@/components/student/utils";
import { CERTIFICATE_MIN_QUIZ_SCORE_PERCENT } from "@/lib/learning-rules";
import {
  getCertificateEligibility,
  issueCertificateIfMissing,
} from "@/app/api/learning/_lib/learning";

export const metadata: Metadata = {
  title: "Kelulusan",
};

const LEVEL_LABELS: Record<string, string> = {
  PEMULA: "Pemula",
  MENENGAH: "Menengah",
  MAHIR: "Mahir",
};

const THEME_CLASSES: Record<CourseCardTheme, string> = {
  CORAL: "bg-coral",
  LIME: "bg-lime",
  PURPLE: "bg-purple",
};

function getRecommendationCounts(
  chapters: Array<{ _count: { materials: number } }>,
) {
  return {
    chapterCount: chapters.length,
    materialCount: chapters.reduce(
      (total, chapter) => total + chapter._count.materials,
      0,
    ),
  };
}

export default async function BelajarSelesaiPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await requireStudentSession(`/belajar/${slug}/selesai`);

  const course = await prisma.course.findUnique({
    where: { slug },
    include: {
      chapters: {
        orderBy: { order: "asc" },
        include: {
          materials: {
            orderBy: { order: "asc" },
            include: {
              _count: { select: { quizQuestions: true } },
            },
          },
        },
      },
    },
  });

  if (!course) {
    notFound();
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: {
      userId_courseId: {
        userId: user.id,
        courseId: course.id,
      },
    },
    select: {
      id: true,
      status: true,
      progressPercent: true,
      completedAt: true,
      resetAt: true,
    },
  });

  if (!enrollment || enrollment.status !== "ACTIVE") {
    const unread = await getUnreadNotificationCount(user.id);
    return (
      <StudentShell
        user={{
          name: user.name,
          role: user.role,
          unreadNotifications: unread,
        }}
      >
        <div className="mx-auto max-w-2xl rounded-2xl border-[1.5px] border-ink bg-surface p-8 text-center shadow-hard">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-ink bg-sand">
            <Lock aria-hidden="true" className="h-6 w-6 text-ink" />
          </span>
          <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight text-ink">
            Akses kelas belum aktif
          </h1>
          <p className="mt-2 text-sm text-muted">
            Halaman kelulusan hanya dapat dibuka oleh siswa dengan akses aktif
            pada kelas {course.title}.
          </p>
          <Link
            href="/kelas-saya"
            className={buttonVariants({
              variant: "primary",
              size: "md",
              className: "mt-5",
            })}
          >
            Kembali ke Kelas saya
          </Link>
        </div>
      </StudentShell>
    );
  }

  const progressRows = await prisma.materialProgress.findMany({
    where: {
      enrollmentId: enrollment.id,
      isCompleted: true,
    },
    select: { materialId: true },
  });
  const completedSet = new Set(progressRows.map((row) => row.materialId));

  const allMaterials = course.chapters.flatMap((chapter) =>
    chapter.materials.map((material) => ({
      ...material,
      chapterTitle: chapter.title,
      isRequired: !(
        material.type === "QUIZ" && material._count.quizQuestions === 0
      ),
      isCompleted: completedSet.has(material.id),
    })),
  );
  const flatMaterials = allMaterials.filter(
    (material) => material.isRequired,
  );

  const totalMaterials = flatMaterials.length;
  const completedMaterials = flatMaterials.filter(
    (material) => material.isCompleted,
  ).length;
  const isCompleted =
    totalMaterials > 0 && completedMaterials === totalMaterials;

  if (!isCompleted) {
    redirect(`/belajar/${course.slug}`);
  }

  const quizCount = flatMaterials.filter(
    (material) => material.type === "QUIZ",
  ).length;
  const eligibility = await getCertificateEligibility(prisma, {
    userId: user.id,
    courseId: course.id,
    enrollmentId: enrollment.id,
    resetAt: enrollment.resetAt,
  });

  let certificate = await prisma.certificate.findFirst({
    where: {
      userId: user.id,
      courseId: course.id,
      revokedAt: null,
    },
    orderBy: { issuedAt: "desc" },
    select: {
      id: true,
      certificateCode: true,
      pdfPath: true,
      imagePath: true,
      mimeType: true,
      issuedAt: true,
    },
  });

  let certificateError: string | null = null;
  if (!certificate && eligibility.eligible) {
    try {
      const issued = await issueCertificateIfMissing(
        user.id,
        course.id,
        enrollment.id,
      );
      certificate = {
        id: issued.certificate.id,
        certificateCode: issued.certificate.certificateCode,
        pdfPath: issued.certificate.pdfPath,
        imagePath: issued.certificate.imagePath,
        mimeType: issued.certificate.mimeType,
        issuedAt: issued.certificate.issuedAt,
      };
    } catch (error) {
      console.error("Gagal menerbitkan sertifikat:", error);
      certificateError =
        "Sertifikat belum dapat dibuat saat ini. Coba muat ulang halaman ini atau hubungi admin.";
    }
  }

  const unreadNotifications = await getUnreadNotificationCount(user.id);

  const outlineChapters: OutlineChapter[] = course.chapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    order: chapter.order,
    materials: chapter.materials.map((material) => ({
      id: material.id,
      title: material.title,
      type: material.type,
      durationSeconds: material.durationSeconds,
      quizQuestionCount: material._count.quizQuestions,
      slidePageCount: material.slidePageCount,
      isCompleted: true,
      isLocked: false,
    })),
  }));

  const completedAt = enrollment.completedAt ?? certificate?.issuedAt ?? null;

  const candidates = await prisma.course.findMany({
    where: {
      status: "PUBLISHED",
      id: { not: course.id },
      enrollments: {
        none: {
          userId: user.id,
          status: "ACTIVE",
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 8,
    select: {
      id: true,
      slug: true,
      title: true,
      category: true,
      level: true,
      description: true,
      cardTheme: true,
      chapters: {
        select: {
          _count: {
            select: { materials: true },
          },
        },
      },
    },
  });

  const sortedCandidates = [...candidates].sort((a, b) => {
    const aPriority = a.category === course.category ? 0 : 1;
    const bPriority = b.category === course.category ? 0 : 1;
    return aPriority - bPriority;
  });
  const recommendations = sortedCandidates.slice(0, 2);

  const certificateFilePath = certificate
    ? (certificate.imagePath ?? certificate.pdfPath)
    : null;
  const certificateUrl = certificateFilePath
    ? buildFileUrl(certificateFilePath)
    : null;
  const certificateIsPng = certificate
    ? certificate.mimeType === "image/png" ||
      (certificateFilePath ?? "").toLowerCase().endsWith(".png")
    : false;
  const certificateFileExtension = certificateIsPng ? "png" : "pdf";
  const issuedDateText = certificate
    ? formatDateId(certificate.issuedAt, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : completedAt
      ? formatDateId(completedAt, {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : null;

  return (
    <StudentShell
      user={{
        name: user.name,
        role: user.role,
        unreadNotifications,
      }}
    >
      <div className="space-y-6">
        <div>
          <Link
            href="/kelas-saya"
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-ink transition-colors hover:text-olive"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
            Kembali ke Kelas saya
          </Link>

          <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                {course.category.toUpperCase()}
              </p>
              <h1 className="mt-1.5 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
                {course.title}
              </h1>
              <p className="mt-2 text-xs text-muted">
                {completedMaterials} dari {totalMaterials} materi selesai
                {completedAt
                  ? ` · ${formatDateId(completedAt, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}`
                  : ""}
              </p>
            </div>

            <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-lime px-4 text-xs font-semibold text-ink shadow-hard-sm">
              <Check aria-hidden="true" className="h-4 w-4" />
              Selesai
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 space-y-5">
            <section
              aria-labelledby="kelas-selesai-heading"
              className="rounded-2xl border-[1.5px] border-ink bg-lime p-6 shadow-hard sm:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/80">
                    KELAS SELESAI
                  </p>
                  <h2
                    id="kelas-selesai-heading"
                    className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl"
                  >
                    Selamat, kelas selesai!
                  </h2>
                  <p className="mt-2 text-sm text-ink/80">
                    Kamu sudah menyelesaikan seluruh {totalMaterials} materi di{" "}
                    {course.title}.
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="font-serif text-5xl font-semibold leading-none tracking-tight text-ink">
                    100%
                  </p>
                  <p className="mt-1 text-xs text-ink/80">
                    {completedMaterials} dari {totalMaterials} materi
                  </p>
                </div>
              </div>
            </section>

            <section
              aria-labelledby="sertifikat-kelulusan-heading"
              className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-7"
            >
              <div>
                <h2
                  id="sertifikat-kelulusan-heading"
                  className="font-serif text-2xl font-semibold tracking-tight text-ink"
                >
                  Sertifikat kelulusan
                </h2>
                <p className="mt-1 text-sm text-muted">
                  {certificate
                    ? "Sertifikat sudah tersedia. Unduh atau lihat versi lengkapnya."
                    : eligibility.eligible
                      ? "Sertifikat sedang disiapkan. Muat ulang halaman ini bila belum muncul."
                      : `Materi sudah selesai 100%, tetapi skor kuis minimal ${CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}% masih diperlukan untuk mengklaim sertifikat.`}
                </p>
              </div>

              {certificate && certificateUrl ? (
                <div className="mt-5">
                  {certificateIsPng ? (
                    <div className="overflow-hidden rounded-xl border-[1.5px] border-ink bg-cream shadow-hard-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={certificateUrl}
                        alt={`Sertifikat kelulusan ${user.name} untuk kelas ${course.title}`}
                        className="h-auto w-full"
                      />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-xl border-[1.5px] border-ink bg-cream shadow-hard-sm">
                        <iframe
                          src={certificateUrl}
                          title={`Pratinjau sertifikat PDF ${certificate.certificateCode}`}
                          width="100%"
                          height={560}
                          className="h-[520px] w-full sm:h-[560px]"
                        />
                      </div>
                      <p className="text-xs text-muted">
                        Sertifikat ini diterbitkan dalam format PDF lama.
                        Pratinjau di atas menampilkan berkas PDF asli yang
                        tersimpan.
                      </p>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      Kode sertifikat:{" "}
                      <strong className="font-semibold text-ink">
                        {certificate.certificateCode}
                      </strong>
                    </span>
                    {issuedDateText && <span>Terbit {issuedDateText}</span>}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <a
                      href={certificateUrl}
                      download={`Sertifikat-${certificate.certificateCode}.${certificateFileExtension}`}
                      className={buttonVariants({
                        variant: "primary",
                        size: "md",
                      })}
                    >
                      <Download aria-hidden="true" className="h-4 w-4" />
                      Unduh sertifikat
                    </a>
                    <a
                      href={certificateUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonVariants({
                        variant: "secondary",
                        size: "md",
                      })}
                    >
                      <ExternalLink aria-hidden="true" className="h-4 w-4" />
                      Lihat sertifikat
                    </a>
                  </div>
                </div>
              ) : !eligibility.eligible ? (
                <div className="mt-5 space-y-4 rounded-xl border-[1.5px] border-ink bg-cream p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-serif text-xl font-semibold tracking-tight text-ink">
                        Sertifikat belum bisa diklaim
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        {eligibility.materialsCompleted
                          ? `Skor terbaik setiap kuis harus mencapai minimal ${CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}% sebelum sertifikat kelulusan dapat diklaim.`
                          : "Selesaikan seluruh materi terlebih dahulu sebelum mengklaim sertifikat kelulusan."}
                      </p>
                    </div>
                    <span className="inline-flex min-h-9 items-center rounded-full border border-ink bg-sand px-3 text-xs font-semibold text-ink">
                      Target {CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}%
                    </span>
                  </div>

                  {eligibility.incompleteQuizzes.length > 0 && (
                    <ul className="space-y-3">
                      {eligibility.incompleteQuizzes.map((quiz) => (
                        <li
                          key={quiz.materialId}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink bg-surface px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-ink">
                              {quiz.title}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              Skor terbaik:{" "}
                              <strong className="font-semibold text-ink">
                                {quiz.bestScore === null
                                  ? "Belum dikerjakan"
                                  : `${quiz.bestScore}%`}
                              </strong>{" "}
                              · Target minimal {quiz.requiredScore}%
                            </p>
                          </div>
                          <Link
                            href={`/belajar/${course.slug}?materi=${quiz.materialId}`}
                            className={buttonVariants({
                              variant: "primary",
                              size: "sm",
                            })}
                          >
                            Ulangi kuis
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="mt-5 rounded-xl border border-[#a6261e] bg-[#f7dcd8] p-4 text-sm text-[#a6261e]">
                  <p className="font-semibold">
                    Sertifikat belum dapat dibuat
                  </p>
                  <p className="mt-1">
                    {certificateError ??
                      "Muat ulang halaman ini untuk mencoba menerbitkan sertifikat lagi. Bila masih gagal, hubungi admin."}
                  </p>
                </div>
              )}
            </section>

            <section
              aria-labelledby="ringkasan-belajar-heading"
              className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-7"
            >
              <h2
                id="ringkasan-belajar-heading"
                className="font-serif text-2xl font-semibold tracking-tight text-ink"
              >
                Ringkasan belajar
              </h2>

              <div className="mt-5 grid grid-cols-3 gap-4">
                <div>
                  <p className="font-serif text-3xl font-semibold leading-none text-ink">
                    {totalMaterials}
                  </p>
                  <p className="mt-1 text-xs text-muted">Materi</p>
                </div>
                <div>
                  <p className="font-serif text-3xl font-semibold leading-none text-ink">
                    {course.chapters.length}
                  </p>
                  <p className="mt-1 text-xs text-muted">Bab</p>
                </div>
                <div>
                  <p className="font-serif text-3xl font-semibold leading-none text-ink">
                    {quizCount}
                  </p>
                  <p className="mt-1 text-xs text-muted">Kuis</p>
                </div>
              </div>

              <ul className="mt-5 space-y-3 border-t border-subtle pt-4">
                {course.chapters.map((chapter) => (
                  <li
                    key={chapter.id}
                    className="flex flex-wrap items-center gap-2.5"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-ink bg-lime text-ink">
                      <Check aria-hidden="true" className="h-3 w-3" />
                    </span>
                    <span className="text-sm font-medium text-ink">
                      {chapter.title}
                    </span>
                    <span className="text-xs text-muted">
                      {chapter.materials.length} materi
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <aside className="space-y-5">
            <section
              aria-labelledby="progres-kelas-selesai-heading"
              className="rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard"
            >
              <div className="flex items-start justify-between gap-3">
                <h2
                  id="progres-kelas-selesai-heading"
                  className="text-sm font-semibold text-ink"
                >
                  Progres kelas
                </h2>
                <p className="font-serif text-2xl font-semibold leading-none tracking-tight text-ink">
                  100%
                </p>
              </div>
              <div
                role="progressbar"
                aria-label="Progres kelas"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={100}
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-sand"
              >
                <div className="h-full w-full rounded-full bg-olive" />
              </div>
              <p className="mt-2 text-xs text-muted">
                {completedMaterials} dari {totalMaterials} materi selesai
              </p>
            </section>

            <CourseOutline
              courseSlug={course.slug}
              chapters={outlineChapters}
              defaultOpenChapterIds={course.chapters.map(
                (chapter) => chapter.id,
              )}
            />
          </aside>
        </div>

        {recommendations.length > 0 && (
          <section aria-labelledby="rekomendasi-kelas-heading">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              REKOMENDASI
            </p>
            <h2
              id="rekomendasi-kelas-heading"
              className="mt-1 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
            >
              Lanjutkan belajar
            </h2>
            <p className="mt-1 text-sm text-muted">
              Kelas yang cocok setelah menyelesaikan {course.title}.
            </p>

            <div className="relative isolate mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
              {recommendations.map((recommendation) => {
                const counts = getRecommendationCounts(
                  recommendation.chapters,
                );
                const theme = (
                  ["CORAL", "LIME", "PURPLE"].includes(
                    recommendation.cardTheme,
                  )
                    ? recommendation.cardTheme
                    : "CORAL"
                ) as CourseCardTheme;
                return (
                  <article
                    key={recommendation.id}
                    className={`card-3d flex flex-col rounded-2xl p-5 hover:z-10 focus-within:z-10 ${
                      THEME_CLASSES[theme]
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/80">
                        {recommendation.category.toUpperCase()}
                      </p>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/80">
                        {LEVEL_LABELS[recommendation.level] ??
                          recommendation.level}
                      </p>
                    </div>

                    <h3 className="mt-2 font-serif text-2xl font-semibold leading-tight tracking-tight text-ink">
                      {recommendation.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-ink/80">
                      {counts.materialCount} materi · {counts.chapterCount} bab
                    </p>
                    <p className="mt-2 line-clamp-2 text-sm text-ink/80">
                      {recommendation.description}
                    </p>

                    <div className="mt-auto pt-5">
                      <Link
                        href={`/kelas/${recommendation.slug}`}
                        className={buttonVariants({
                          variant: "primary",
                          size: "md",
                          className: "w-full",
                        })}
                      >
                        Lihat kelas
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <div>
          <Link
            href="/kelas-saya"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
            Kembali ke Kelas saya
          </Link>
        </div>
      </div>
    </StudentShell>
  );
}
