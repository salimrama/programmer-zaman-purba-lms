import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants } from "@/components/ui";
import { StudentShell } from "@/components/student/StudentShell";
import {
  getUnreadNotificationCount,
  requireStudentSession,
} from "@/components/student/server-session";
import { KelasSayaList } from "@/components/student/KelasSayaList";
import { prisma } from "@/lib/db";
import { formatDateId } from "@/lib/utils";
import { formatRelativeTimeId } from "@/components/student/utils";
import type {
  CourseCardTheme,
  KelasSayaCardItem,
} from "@/components/player/types";

export const metadata: Metadata = {
  title: "Kelas saya",
};

export default async function KelasSayaPage() {
  const user = await requireStudentSession("/kelas-saya");
  const unreadNotifications = await getUnreadNotificationCount(user.id);

  const enrollments = await prisma.enrollment.findMany({
    where: {
      userId: user.id,
      status: "ACTIVE",
    },
    orderBy: { lastAccessedAt: "desc" },
    take: 60,
    include: {
      course: {
        include: {
          chapters: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              materials: {
                orderBy: { order: "asc" },
                select: { id: true },
              },
            },
          },
        },
      },
      materialProgresses: {
        where: { isCompleted: true },
        select: { materialId: true },
      },
    },
  });

  const sortedEnrollments = [...enrollments].sort((a, b) => {
    const aTime = (a.lastAccessedAt ?? a.createdAt).getTime();
    const bTime = (b.lastAccessedAt ?? b.createdAt).getTime();
    return bTime - aTime;
  });

  const items: KelasSayaCardItem[] = sortedEnrollments.map((enrollment) => {
    const course = enrollment.course;
    const materials = course.chapters.flatMap((chapter) => chapter.materials);
    const totalMaterials = materials.length;
    const completedSet = new Set(
      enrollment.materialProgresses.map((progress) => progress.materialId),
    );
    const completedMaterials = materials.filter((material) =>
      completedSet.has(material.id),
    ).length;
    const isCompleted =
      enrollment.progressPercent >= 100 ||
      enrollment.completedAt !== null ||
      (totalMaterials > 0 && completedMaterials === totalMaterials);
    const activeMaterial =
      materials.find((material) => !completedSet.has(material.id)) ??
      materials[0] ??
      null;

    const actionHref = isCompleted
      ? `/belajar/${course.slug}`
      : activeMaterial
        ? `/belajar/${course.slug}?materi=${activeMaterial.id}`
        : `/belajar/${course.slug}`;

    const lastActivityLabel = isCompleted
      ? `Selesai ${formatDateId(
          enrollment.completedAt ?? enrollment.lastAccessedAt ?? enrollment.createdAt,
          { day: "numeric", month: "short", year: "numeric" },
        )}`
      : enrollment.lastAccessedAt
        ? `Terakhir dibuka ${formatRelativeTimeId(enrollment.lastAccessedAt)}`
        : "Belum dimulai";

    const theme = (
      ["CORAL", "LIME", "PURPLE"].includes(course.cardTheme)
        ? course.cardTheme
        : "CORAL"
    ) as CourseCardTheme;

    return {
      enrollmentId: enrollment.id,
      courseId: course.id,
      slug: course.slug,
      title: course.title,
      category: course.category,
      level: course.level,
      theme,
      totalMaterials,
      completedMaterials,
      progressPercent: Math.min(100, Math.max(0, enrollment.progressPercent)),
      isCompleted,
      lastActivityLabel,
      actionHref,
      actionLabel: isCompleted ? "Ulangi kelas" : "Lanjutkan belajar",
    };
  });

  const highlight = items[0] ?? null;
  const highlightHref = highlight
    ? highlight.isCompleted
      ? `/belajar/${highlight.slug}/selesai`
      : highlight.actionHref
    : "/kelas";

  return (
    <StudentShell
      user={{
        name: user.name,
        role: user.role,
        unreadNotifications,
      }}
    >
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          AKUN SAYA
        </p>
        <h1 className="mt-1.5 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Kelas saya
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Lanjutkan kelas yang sudah kamu mulai, pantau progres, dan ambil
          langkah berikutnya.
        </p>
      </header>

      {highlight && (
        <div className="mt-8">
          <section
            aria-labelledby="terakhir-dipelajari-heading"
            className="card-3d rounded-2xl bg-lime p-6 sm:p-8"
          >
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/80">
                TERAKHIR DIPELAJARI
              </p>
              <h2
                id="terakhir-dipelajari-heading"
                className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl"
              >
                {highlight.title}
              </h2>
              <p className="mt-2 text-sm text-ink/80">
                {highlight.completedMaterials} materi dari{" "}
                {highlight.totalMaterials} · {highlight.progressPercent}%
                selesai
              </p>
              <div
                role="progressbar"
                aria-label={`Progres kelas ${highlight.title}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={highlight.progressPercent}
                className="mt-3 h-2.5 w-full max-w-md overflow-hidden rounded-full bg-surface/60"
              >
                <div
                  className="h-full rounded-full bg-olive"
                  style={{ width: `${highlight.progressPercent}%` }}
                />
              </div>
            </div>

            <Link
              href={highlightHref}
              className={buttonVariants({
                variant: "surface",
                size: "md",
                className: "min-h-12 shrink-0 px-6",
              })}
            >
              {highlight.isCompleted ? "Lihat kelulusan" : "Lanjutkan belajar"}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
          </section>
        </div>
      )}

      <KelasSayaList items={items} />
    </StudentShell>
  );
}
