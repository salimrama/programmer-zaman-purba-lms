import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin";
import { MaterialForm } from "@/components/admin/MaterialForm";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";

export const instant = false;

function parseStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

export default async function AdminEditMaterialPage({
  params,
}: {
  params: Promise<{ id: string; materialId: string }>;
}) {
  await connection();
  const { id, materialId } = await params;

  const [course, material] = await Promise.all([
    prisma.course.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        chapters: {
          orderBy: { order: "asc" },
          select: { id: true, title: true },
        },
      },
    }),
    prisma.material.findUnique({
      where: { id: materialId },
      include: {
        chapter: { select: { id: true, title: true, courseId: true } },
        quizQuestions: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            questionText: true,
            options: true,
            correctIndex: true,
            explanation: true,
          },
        },
      },
    }),
  ]);

  if (!course || !material || material.chapter.courseId !== course.id) {
    notFound();
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Kelas / Edit materi"
        title="Edit materi"
        description={`${material.chapter.title} · ${course.title}`}
        actions={
          <Link
            href={`/admin/kelas/${course.id}/edit`}
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke kelas
          </Link>
        }
      />

      <MaterialForm
        mode="edit"
        courseId={course.id}
        chapters={course.chapters}
        initial={{
          id: material.id,
          chapterId: material.chapterId,
          title: material.title,
          type: material.type,
          order: material.order,
          isFreePreview: material.isFreePreview,
          durationSeconds: material.durationSeconds,
          videoSource: material.videoSource,
          videoPathOrUrl: material.videoPathOrUrl,
          articleContent: material.articleContent,
          articleImagePath: material.articleImagePath,
          articleTags: parseStringArray(material.articleTags),
          slideOriginalPath: material.slideOriginalPath,
          slidePdfPath: material.slidePdfPath,
          slidePageCount: material.slidePageCount,
          slideFileSizeBytes: material.slideFileSizeBytes,
          quizQuestions: material.quizQuestions.map((question) => ({
            id: question.id,
            questionText: question.questionText,
            options: (() => {
              const options = parseStringArray(question.options);
              return [options[0] ?? "", options[1] ?? "", options[2] ?? "", options[3] ?? ""];
            })(),
            correctIndex: question.correctIndex,
            explanation: question.explanation ?? "",
          })),
        }}
      />
    </div>
  );
}
