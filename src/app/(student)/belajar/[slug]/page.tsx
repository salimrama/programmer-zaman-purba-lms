import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Check,
  ChevronLeft,
  Lock,
} from "lucide-react";
import { StudentShell } from "@/components/student/StudentShell";
import {
  getUnreadNotificationCount,
  requireStudentSession,
} from "@/components/student/server-session";
import { VideoPlayer } from "@/components/player/VideoPlayer";
import { ArticleViewer } from "@/components/player/ArticleViewer";
import { SlideViewer } from "@/components/player/SlideViewer";
import { QuizPlayer } from "@/components/player/QuizPlayer";
import { MaterialNavigation } from "@/components/player/MaterialNavigation";
import { MaterialDiscussion } from "@/components/player/MaterialDiscussion";
import { CourseOutline } from "@/components/player/CourseOutline";
import { buttonVariants } from "@/components/ui/Button";
import type {
  ForumThreadItem,
  OutlineChapter,
} from "@/components/player/types";
import { prisma } from "@/lib/db";
import { getQuizDurationMinutes } from "@/lib/quiz-config";
import {
  CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
  isQuizScorePassing,
} from "@/lib/learning-rules";
import { cn } from "@/lib/utils";
import {
  formatDurationText,
  formatRelativeTimeId,
} from "@/components/student/utils";
import { serializeThread } from "@/app/api/forum/_lib/forum";

export const metadata: Metadata = {
  title: "Belajar",
};

interface FlatMaterial {
  id: string;
  title: string;
  type: string;
  order: number;
  durationSeconds: number | null;
  slidePageCount: number | null;
  quizQuestionCount: number;
  quizVersion: number;
  chapterId: string;
  chapterTitle: string;
  chapterNumber: number;
  position: number;
  index: number;
  isRequired: boolean;
  isCompleted: boolean;
  isLocked: boolean;
}

interface MaterialDetailFields {
  videoSource: string | null;
  videoPathOrUrl: string | null;
  articleContent: unknown;
  articleImagePath: string | null;
  articleTags: unknown;
  slideOriginalPath: string | null;
  slidePdfPath: string | null;
  slideFileSizeBytes: number | null;
}

type ActiveFlatMaterial = FlatMaterial & MaterialDetailFields;

const INITIAL_FORUM_THREAD_LIMIT = 50;
const INITIAL_FORUM_REPLY_LIMIT = 50;

interface QuizSummaryItem {
  materialId: string;
  title: string;
  bestScore: number | null;
  passed: boolean;
  hasQuestions: boolean;
}

function buildMaterialMeta(material: FlatMaterial, totalMaterials: number) {
  const parts = [`Materi ${material.position} dari ${totalMaterials}`];
  if (material.type === "VIDEO") {
    parts.push("Video");
    const duration = formatDurationText(material.durationSeconds);
    if (duration) {
      parts.push(duration);
    }
  } else if (material.type === "ARTICLE") {
    parts.push("Artikel");
    const duration = formatDurationText(material.durationSeconds);
    if (duration) {
      parts.push(`${duration} baca`);
    }
  } else if (material.type === "SLIDE") {
    parts.push("Slide");
    if (material.slidePageCount) {
      parts.push(`${material.slidePageCount} halaman`);
    }
  } else if (material.type === "QUIZ") {
    parts.push("Kuis");
    if (material.quizQuestionCount > 0) {
      parts.push(
        `${material.quizQuestionCount} soal · ${getQuizDurationMinutes(material.quizQuestionCount)} menit`,
      );
    } else {
      parts.push("Belum ada soal");
    }
  }
  return parts.join(" · ");
}

export default async function BelajarPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ materi?: string | string[] }>;
}) {
  const { slug } = await params;
  const { materi } = await searchParams;
  const user = await requireStudentSession(
    `/belajar/${slug}${materi ? `?materi=${Array.isArray(materi) ? materi[0] : materi}` : ""}`,
  );
  const unreadNotifications = await getUnreadNotificationCount(user.id);

  const course = await prisma.course.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      category: true,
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
              order: true,
              isFreePreview: true,
              durationSeconds: true,
              slidePageCount: true,
              quizVersion: true,
              _count: {
                select: { quizQuestions: true },
              },
            },
          },
        },
      },
    },
  });

  if (!course) {
    notFound();
  }

  const shellUser = {
    name: user.name,
    role: user.role,
    unreadNotifications,
  };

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
      lastAccessedAt: true,
      createdAt: true,
    },
  });

  if (!enrollment || enrollment.status !== "ACTIVE") {
    return (
      <StudentShell user={shellUser}>
        <div className="mx-auto max-w-2xl rounded-2xl border-[1.5px] border-ink bg-surface p-8 text-center shadow-hard">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-ink bg-sand">
            <Lock aria-hidden="true" className="h-6 w-6 text-ink" />
          </span>
          <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight text-ink">
            Akses kelas belum aktif
          </h1>
          <p className="mt-2 text-sm text-muted">
            Kamu belum memiliki akses aktif ke kelas {course.title}. Selesaikan
            pembelian terlebih dahulu atau hubungi admin bila kamu merasa sudah
            membayar.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={`/kelas/${course.slug}`}
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              Lihat detail kelas
            </Link>
            <Link
              href="/kelas-saya"
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              Kembali ke Kelas saya
            </Link>
          </div>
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

  const flatMaterials: FlatMaterial[] = [];
  let previousRequiredMaterialId: string | null = null;
  for (const [chapterIndex, chapter] of course.chapters.entries()) {
    for (const material of chapter.materials) {
      const index = flatMaterials.length;
      const quizQuestionCount = material._count.quizQuestions;
      const isRequired = !(
        material.type === "QUIZ" && quizQuestionCount === 0
      );
      const isLocked =
        previousRequiredMaterialId !== null &&
        !completedSet.has(previousRequiredMaterialId);
      flatMaterials.push({
        id: material.id,
        title: material.title,
        type: material.type,
        order: material.order,
        durationSeconds: material.durationSeconds,
        slidePageCount: material.slidePageCount,
        quizQuestionCount,
        quizVersion: material.quizVersion,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        chapterNumber: chapterIndex + 1,
        position: index + 1,
        index,
        isRequired,
        isCompleted: isRequired && completedSet.has(material.id),
        isLocked,
      });
      if (isRequired) {
        previousRequiredMaterialId = material.id;
      }
    }
  }

  const requiredMaterials = flatMaterials.filter(
    (material) => material.isRequired,
  );
  const totalMaterials = requiredMaterials.length;
  const completedMaterials = requiredMaterials.filter(
    (material) => material.isCompleted,
  ).length;
  const progressPercent =
    totalMaterials > 0
      ? Math.min(
          100,
          Math.round((completedMaterials / totalMaterials) * 100),
        )
      : 0;
  const courseCompleted =
    totalMaterials > 0 && completedMaterials === totalMaterials;

  const quizMaterials = flatMaterials.filter(
    (material) => material.type === "QUIZ",
  );
  const quizAttempts =
    quizMaterials.length > 0
      ? await prisma.quizAttempt.findMany({
          where: {
            userId: user.id,
            materialId: {
              in: quizMaterials.map((material) => material.id),
            },
            ...(enrollment.resetAt
              ? { createdAt: { gte: enrollment.resetAt } }
              : {}),
          },
          select: {
            materialId: true,
            scorePercent: true,
            quizVersion: true,
          },
        })
      : [];
  const bestScoreByQuizMaterial = new Map<string, number>();
  const quizVersionByMaterial = new Map(
    quizMaterials.map((material) => [material.id, material.quizVersion]),
  );
  for (const attempt of quizAttempts) {
    const currentVersion = quizVersionByMaterial.get(attempt.materialId);
    if (
      currentVersion === undefined ||
      attempt.quizVersion !== currentVersion
    ) {
      continue;
    }
    const previousBest = bestScoreByQuizMaterial.get(attempt.materialId);
    if (previousBest === undefined || attempt.scorePercent > previousBest) {
      bestScoreByQuizMaterial.set(attempt.materialId, attempt.scorePercent);
    }
  }
  const quizSummary: QuizSummaryItem[] = quizMaterials.map((material) => {
    const hasQuestions = material.quizQuestionCount > 0;
    const bestScore = hasQuestions
      ? (bestScoreByQuizMaterial.get(material.id) ?? null)
      : null;
    return {
      materialId: material.id,
      title: material.title,
      bestScore,
      passed: bestScore !== null && isQuizScorePassing(bestScore),
      hasQuestions,
    };
  });

  const requestedId = Array.isArray(materi) ? materi[0] : materi;
  const requestedMaterial = requestedId
    ? flatMaterials.find((material) => material.id === requestedId)
    : undefined;

  const activeMaterial: FlatMaterial | null =
    requestedMaterial ??
    flatMaterials.find(
      (material) =>
        material.isRequired && !material.isCompleted && !material.isLocked,
    ) ??
    flatMaterials.find(
      (material) => !material.isCompleted && !material.isLocked,
    ) ??
    flatMaterials.find((material) => !material.isLocked) ??
    flatMaterials[0] ??
    null;

  const activeLocked = activeMaterial?.isLocked ?? false;

  const activeMaterialDetail =
    activeMaterial && !activeLocked
      ? await prisma.material.findUnique({
          where: { id: activeMaterial.id },
          select: {
            videoSource: true,
            videoPathOrUrl: true,
            articleContent: true,
            articleImagePath: true,
            articleTags: true,
            slideOriginalPath: true,
            slidePdfPath: true,
            slideFileSizeBytes: true,
          },
        })
      : null;
  const activeView: ActiveFlatMaterial | null =
    activeMaterial && !activeLocked
      ? {
          ...activeMaterial,
          videoSource: activeMaterialDetail?.videoSource ?? null,
          videoPathOrUrl: activeMaterialDetail?.videoPathOrUrl ?? null,
          articleContent: activeMaterialDetail?.articleContent ?? null,
          articleImagePath: activeMaterialDetail?.articleImagePath ?? null,
          articleTags: activeMaterialDetail?.articleTags ?? null,
          slideOriginalPath: activeMaterialDetail?.slideOriginalPath ?? null,
          slidePdfPath: activeMaterialDetail?.slidePdfPath ?? null,
          slideFileSizeBytes: activeMaterialDetail?.slideFileSizeBytes ?? null,
        }
      : null;

  const previousAccess = enrollment.lastAccessedAt;

  if (activeMaterial && !activeLocked) {
    await prisma.enrollment.update({
      where: { id: enrollment.id },
      data: { lastAccessedAt: new Date() },
    });
  }

  const unlockedTarget =
    flatMaterials.find(
      (material) => !material.isLocked && !material.isCompleted,
    ) ??
    flatMaterials.find((material) => !material.isLocked) ??
    null;

  const previousMaterial =
    activeMaterial && activeMaterial.index > 0
      ? flatMaterials[activeMaterial.index - 1]
      : null;
  const nextMaterial =
    activeMaterial && activeMaterial.index < flatMaterials.length - 1
      ? flatMaterials[activeMaterial.index + 1]
      : null;

  const previousHref =
    previousMaterial && !previousMaterial.isLocked
      ? `/belajar/${course.slug}?materi=${previousMaterial.id}`
      : null;
  const nextHref =
    nextMaterial && !nextMaterial.isLocked
      ? `/belajar/${course.slug}?materi=${nextMaterial.id}`
      : null;
  const nextLocked = Boolean(nextMaterial?.isLocked);

  let initialThreads: ForumThreadItem[] = [];
  if (activeMaterial && !activeLocked) {
    const threads = await prisma.forumThread.findMany({
      where: { materialId: activeMaterial.id },
      orderBy: { createdAt: "asc" },
      take: INITIAL_FORUM_THREAD_LIMIT,
      include: {
        user: { select: { id: true, name: true } },
        replies: {
          orderBy: { createdAt: "asc" },
          take: INITIAL_FORUM_REPLY_LIMIT,
          include: {
            user: { select: { id: true, name: true } },
          },
        },
        likes: {
          where: { userId: user.id },
          select: { userId: true },
        },
      },
    });
    initialThreads = threads.map(serializeThread);
  }

  const materialStatusMap = new Map(
    flatMaterials.map((material) => [material.id, material]),
  );
  const outlineChapters: OutlineChapter[] = course.chapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    order: chapter.order,
    materials: chapter.materials.map((material) => {
      const status = materialStatusMap.get(material.id);
      return {
        id: material.id,
        title: material.title,
        type: material.type,
        durationSeconds: material.durationSeconds,
        quizQuestionCount: material._count.quizQuestions,
        slidePageCount: material.slidePageCount,
        isCompleted: status?.isCompleted ?? false,
        isLocked: status?.isLocked ?? false,
      };
    }),
  }));

  const headerMetaParts = [
    `${course.chapters.length} bab`,
    `${totalMaterials} materi`,
    `${progressPercent}% selesai`,
  ];
  if (previousAccess) {
    headerMetaParts.push(
      `Terakhir dibuka ${formatRelativeTimeId(previousAccess)}`,
    );
  }

  const activeChapterLabel = activeMaterial
    ? `BAB ${activeMaterial.chapterNumber} · MATERI ${activeMaterial.position}`
    : "";

  return (
    <StudentShell user={shellUser}>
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
                {headerMetaParts.join(" · ")}
              </p>
            </div>

            {courseCompleted ? (
              <Link
                href={`/belajar/${course.slug}/selesai`}
                className={buttonVariants({
                  variant: "primary",
                  size: "sm",
                  className: "font-semibold",
                })}
              >
                <Check aria-hidden="true" className="h-4 w-4" />
                Selesai
              </Link>
            ) : (
              <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-subtle bg-surface px-4 text-xs font-semibold text-ink">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-coral"
                />
                Sedang dipelajari
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0 space-y-5">
            {!activeMaterial ? (
              <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-8 text-center shadow-hard">
                <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                  Kelas belum memiliki materi
                </h2>
                <p className="mt-2 text-sm text-muted">
                  Admin belum menambahkan bab dan materi untuk kelas ini. Cek
                  kembali nanti.
                </p>
              </div>
            ) : activeLocked ? (
              <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-8 text-center shadow-hard">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-ink bg-sand">
                  <Lock aria-hidden="true" className="h-6 w-6 text-ink" />
                </span>
                <h2 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-ink">
                  Materi masih terkunci
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                  Selesaikan materi sebelumnya
                  {previousMaterial ? `, ${previousMaterial.title},` : ""}{" "}
                  terlebih dahulu untuk membuka materi ini.
                </p>
                <Link
                  href={
                    unlockedTarget
                      ? `/belajar/${course.slug}?materi=${unlockedTarget.id}`
                      : `/belajar/${course.slug}`
                  }
                  className={buttonVariants({
                    variant: "primary",
                    size: "md",
                    className: "mt-5",
                  })}
                >
                  Buka materi aktif
                </Link>
              </div>
            ) : activeView ? (
              <>
                {activeView.type === "VIDEO" && (
                  <div className="space-y-5">
                    <VideoPlayer
                      title={activeView.title}
                      chapterLabel={activeChapterLabel}
                      videoSource={activeView.videoSource}
                      videoPathOrUrl={activeView.videoPathOrUrl}
                    />
                    <MaterialNavigation
                      courseSlug={course.slug}
                      materialId={activeView.id}
                      materialType={activeView.type}
                      materialTitle={activeView.title}
                      materialMeta={buildMaterialMeta(
                        activeView,
                        totalMaterials,
                      )}
                      isCompleted={activeView.isCompleted}
                      previousHref={previousHref}
                      nextHref={nextHref}
                      nextLocked={nextLocked}
                      nextTitle={nextMaterial?.title ?? null}
                    />
                  </div>
                )}

                {activeView.type === "ARTICLE" && (
                  <div className="space-y-5">
                    <ArticleViewer
                      title={activeView.title}
                      content={activeView.articleContent}
                      imagePath={activeView.articleImagePath}
                      tags={activeView.articleTags}
                      durationSeconds={activeView.durationSeconds}
                    />
                    <MaterialNavigation
                      courseSlug={course.slug}
                      materialId={activeView.id}
                      materialType={activeView.type}
                      materialTitle={activeView.title}
                      materialMeta={buildMaterialMeta(
                        activeView,
                        totalMaterials,
                      )}
                      isCompleted={activeView.isCompleted}
                      previousHref={previousHref}
                      nextHref={nextHref}
                      nextLocked={nextLocked}
                      nextTitle={nextMaterial?.title ?? null}
                      hideHeading
                    />
                  </div>
                )}

                {activeView.type === "SLIDE" && (
                  <div className="space-y-5">
                    <SlideViewer
                      title={activeView.title}
                      chapterLabel={activeChapterLabel}
                      pdfPath={activeView.slidePdfPath}
                      originalPath={activeView.slideOriginalPath}
                      pageCount={activeView.slidePageCount}
                      fileSizeBytes={activeView.slideFileSizeBytes}
                    />
                    <MaterialNavigation
                      courseSlug={course.slug}
                      materialId={activeView.id}
                      materialType={activeView.type}
                      materialTitle={activeView.title}
                      materialMeta={buildMaterialMeta(
                        activeView,
                        totalMaterials,
                      )}
                      isCompleted={activeView.isCompleted}
                      previousHref={previousHref}
                      nextHref={nextHref}
                      nextLocked={nextLocked}
                      nextTitle={nextMaterial?.title ?? null}
                    />
                  </div>
                )}

                {activeView.type === "QUIZ" && (
                  <div className="space-y-5">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        {activeChapterLabel}
                      </p>
                      <h2 className="mt-1.5 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                        {activeView.title}
                      </h2>
                      <p className="mt-1 text-xs text-muted">
                        {activeView.quizQuestionCount > 0
                          ? `${activeView.quizQuestionCount} soal · Batas waktu ${getQuizDurationMinutes(activeView.quizQuestionCount)} menit · Pilih satu jawaban yang paling tepat.`
                          : "Kuis ini belum memiliki soal. Admin perlu menambahkan soal terlebih dahulu; kamu dapat melanjutkan ke materi berikutnya."}
                      </p>
                    </div>
                    <QuizPlayer
                      materialId={activeView.id}
                      courseSlug={course.slug}
                      alreadyCompleted={activeView.isCompleted}
                    />
                    <MaterialNavigation
                      courseSlug={course.slug}
                      materialId={activeView.id}
                      materialType={activeView.type}
                      materialTitle={activeView.title}
                      materialMeta={buildMaterialMeta(
                        activeView,
                        totalMaterials,
                      )}
                      isCompleted={activeView.isCompleted}
                      previousHref={previousHref}
                      nextHref={nextHref}
                      nextLocked={nextLocked}
                      nextTitle={nextMaterial?.title ?? null}
                      hideHeading
                    />
                  </div>
                )}

                {activeView.type !== "VIDEO" &&
                  activeView.type !== "ARTICLE" &&
                  activeView.type !== "SLIDE" &&
                  activeView.type !== "QUIZ" && (
                    <div className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard">
                      <p className="text-sm text-muted">
                        Tipe materi ini belum dapat ditampilkan.
                      </p>
                    </div>
                  )}

                <MaterialDiscussion
                  materialId={activeView.id}
                  initialThreads={initialThreads}
                  currentUserId={user.id}
                  canPost
                />
              </>
            ) : null}
          </div>

          <aside className="space-y-5">
            <section
              aria-labelledby="progres-kelas-heading"
              className="rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard"
            >
              <div className="flex items-start justify-between gap-3">
                <h2
                  id="progres-kelas-heading"
                  className="text-sm font-semibold text-ink"
                >
                  Progres kelas
                </h2>
                <p className="font-serif text-2xl font-semibold leading-none tracking-tight text-ink">
                  {progressPercent}%
                </p>
              </div>
              <div
                role="progressbar"
                aria-label="Progres kelas"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-sand"
              >
                <div
                  className={cn(
                    "h-full rounded-full bg-olive",
                    progressPercent === 0 && "min-w-0",
                  )}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-muted">
                {completedMaterials} dari {totalMaterials} materi selesai
              </p>
            </section>

            <section
              aria-labelledby="syarat-sertifikat-heading"
              className="rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard"
            >
              <div className="flex items-start justify-between gap-3">
                <h2
                  id="syarat-sertifikat-heading"
                  className="text-sm font-semibold text-ink"
                >
                  Syarat sertifikat
                </h2>
                <span className="inline-flex min-h-7 items-center rounded-full border border-ink bg-sand px-2.5 text-[11px] font-semibold text-ink">
                  Target {CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}%
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted">
                Selesaikan semua materi dan capai skor terbaik setiap kuis
                minimal {CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}%.
              </p>
              {quizSummary.length === 0 ? (
                <p className="mt-3 text-xs text-muted">
                  Kelas ini tidak memiliki kuis. Sertifikat tersedia setelah
                  seluruh materi selesai.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {quizSummary.map((quiz) => (
                    <li
                      key={quiz.materialId}
                      className="rounded-xl border border-subtle bg-cream px-3 py-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-xs font-medium text-ink">
                          {quiz.title}
                        </p>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            !quiz.hasQuestions
                              ? "bg-sand text-muted"
                              : quiz.passed
                                ? "bg-[#e3f1d8] text-[#265c2b]"
                                : "bg-[#f7dcd8] text-[#a6261e]",
                          )}
                        >
                          {!quiz.hasQuestions
                            ? "Belum ada soal"
                            : quiz.passed
                              ? "Memenuhi target"
                              : "Belum memenuhi target"}
                        </span>
                      </div>
                      {quiz.hasQuestions && (
                        <p className="mt-1 text-[11px] text-muted">
                          Skor terbaik:{" "}
                          <strong className="font-semibold text-ink">
                            {quiz.bestScore === null
                              ? "Belum dikerjakan"
                              : `${quiz.bestScore}%`}
                          </strong>
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <CourseOutline
              courseSlug={course.slug}
              chapters={outlineChapters}
              activeMaterialId={
                activeMaterial && !activeLocked ? activeMaterial.id : null
              }
            />
          </aside>
        </div>
      </div>
    </StudentShell>
  );
}
