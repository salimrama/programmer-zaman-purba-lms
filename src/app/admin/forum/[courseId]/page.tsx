import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminEmpty,
  AdminPageHeader,
  KpiCard,
} from "@/components/admin";
import { Badge, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";
import { MATERIAL_TYPE_LABELS } from "@/app/admin/_lib/constants";

export const instant = false;

export default async function AdminForumCoursePage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  await connection();
  const { courseId } = await params;
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      title: true,
      description: true,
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
              durationSeconds: true,
              slidePageCount: true,
              _count: { select: { quizQuestions: true } },
              forumThreads: { select: { isAnsweredByAdmin: true } },
            },
          },
        },
      },
    },
  });

  if (!course) {
    notFound();
  }

  const materialRows = course.chapters.flatMap((chapter) =>
    chapter.materials.map((material) => ({
      ...material,
      chapterTitle: chapter.title,
      questionCount: material.forumThreads.length,
      pendingCount: material.forumThreads.filter(
        (thread) => !thread.isAnsweredByAdmin,
      ).length,
    })),
  );

  const totalQuestions = materialRows.reduce(
    (sum, material) => sum + material.questionCount,
    0,
  );
  const pendingQuestions = materialRows.reduce(
    (sum, material) => sum + material.pendingCount,
    0,
  );
  const answeredQuestions = totalQuestions - pendingQuestions;

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow={`Overview / Forum / ${course.title}`}
        title={course.title}
        description="Daftar bab dan materi beserta jumlah pertanyaan dari siswa di setiap materi."
        actions={
          <Link
            href="/admin/forum"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke forum
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total pertanyaan"
          value={totalQuestions.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Menunggu jawaban"
          value={pendingQuestions.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Sudah dijawab"
          value={answeredQuestions.toLocaleString("id-ID")}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Daftar bab
        </p>
        <p className="text-sm text-muted">
          {course.chapters.length} bab · {materialRows.length} materi ·{" "}
          {totalQuestions} pertanyaan
        </p>
      </div>

      <div className="mt-3">
        {course.chapters.length === 0 ? (
          <AdminEmpty
            title="Belum ada bab"
            description="Kelas ini belum memiliki bab dan materi untuk didiskusikan."
          />
        ) : (
          <div className="space-y-4">
            {course.chapters.map((chapter, chapterIndex) => {
              const chapterMaterials = materialRows.filter(
                (material) =>
                  course.chapters.find((item) => item.id === chapter.id)?.materials.some(
                    (item) => item.id === material.id,
                  ),
              );
              const chapterQuestions = chapterMaterials.reduce(
                (sum, material) => sum + material.questionCount,
                0,
              );
              const chapterPending = chapterMaterials.reduce(
                (sum, material) => sum + material.pendingCount,
                0,
              );
              return (
                <details
                  key={chapter.id}
                  open={chapterIndex === 0}
                  className="rounded-2xl border-[1.5px] border-ink bg-surface p-4"
                >
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-xl px-1 py-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-3">
                      <Badge variant="dark" className="rounded-lg">
                        BAB {chapterIndex + 1}
                      </Badge>
                      <span className="font-serif text-xl font-semibold tracking-tight text-ink">
                        {chapter.title}
                      </span>
                      <span className="text-sm text-muted">
                        {chapterMaterials.length} materi
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="lime">
                        {chapterQuestions} pertanyaan
                      </Badge>
                      {chapterPending > 0 ? (
                        <Badge variant="warning">
                          {chapterPending} menunggu
                        </Badge>
                      ) : (
                        <Badge variant="success">Semua terjawab</Badge>
                      )}
                    </div>
                  </summary>

                  <div className="mt-4 space-y-2">
                    {chapterMaterials.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-subtle px-4 py-6 text-center text-sm text-muted">
                        Belum ada materi di bab ini.
                      </p>
                    ) : (
                      chapterMaterials.map((material) => (
                        <div
                          key={material.id}
                          className="flex flex-col gap-3 rounded-xl bg-cream px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <Badge
                              variant={
                                material.type === "QUIZ"
                                  ? "lime"
                                  : material.type === "VIDEO"
                                    ? "neutral"
                                    : material.type === "ARTICLE"
                                      ? "success"
                                      : "purple"
                              }
                              className="mt-0.5 shrink-0"
                            >
                              {MATERIAL_TYPE_LABELS[material.type] ??
                                material.type}
                            </Badge>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-ink">
                                {material.title}
                              </p>
                              <p className="mt-0.5 text-xs text-muted">
                                {MATERIAL_TYPE_LABELS[material.type] ?? material.type}
                                {material.type === "QUIZ"
                                  ? ` · ${material._count.quizQuestions} soal`
                                  : material.type === "SLIDE" &&
                                      material.slidePageCount !== null
                                    ? ` · ${material.slidePageCount} slide`
                                    : ""}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-xs text-muted">
                              {material.questionCount} pertanyaan
                            </span>
                            {material.questionCount === 0 ? (
                              <span className="text-xs text-muted">
                                Tidak ada pertanyaan
                              </span>
                            ) : material.pendingCount > 0 ? (
                              <>
                                <span className="text-xs font-medium text-[#8a5a19]">
                                  {material.pendingCount} menunggu
                                </span>
                                <Link
                                  href={`/admin/forum/${course.id}/materi/${material.id}`}
                                  className={cn(
                                    buttonVariants({
                                      variant: "secondary",
                                      size: "sm",
                                    }),
                                    "whitespace-nowrap",
                                  )}
                                >
                                  Lihat pertanyaan
                                </Link>
                              </>
                            ) : (
                              <>
                                <span className="text-xs font-medium text-[#265c2b]">
                                  Sudah dijawab
                                </span>
                                <Link
                                  href={`/admin/forum/${course.id}/materi/${material.id}`}
                                  className={cn(
                                    buttonVariants({
                                      variant: "secondary",
                                      size: "sm",
                                    }),
                                    "whitespace-nowrap",
                                  )}
                                >
                                  Lihat pertanyaan
                                </Link>
                              </>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
