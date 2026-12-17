import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminEmpty, AdminPageHeader } from "@/components/admin";
import { MaterialForm } from "@/components/admin/MaterialForm";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";

export const instant = false;

export default async function AdminCreateMaterialPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { id } = await params;
  const query = await searchParams;
  const babParam = Array.isArray(query.bab) ? query.bab[0] : query.bab;

  const course = await prisma.course.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      chapters: {
        orderBy: { order: "asc" },
        select: { id: true, title: true },
      },
    },
  });

  if (!course) {
    notFound();
  }

  const defaultChapterId =
    babParam && course.chapters.some((chapter) => chapter.id === babParam)
      ? babParam
      : course.chapters[0]?.id;

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Kelas / Tambah materi"
        title="Tambah materi"
        description={`Tambahkan materi baru untuk kelas ${course.title}.`}
        actions={
          <Link
            href={`/admin/kelas/${course.id}/edit`}
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke kelas
          </Link>
        }
      />

      {course.chapters.length === 0 ? (
        <AdminEmpty
          title="Belum ada bab"
          description="Tambahkan bab terlebih dahulu di halaman edit kelas sebelum mengisi materi."
          action={
            <Link
              href={`/admin/kelas/${course.id}/edit`}
              className={cn(buttonVariants({ variant: "coral", size: "md" }))}
            >
              Kembali ke edit kelas
            </Link>
          }
        />
      ) : (
        <MaterialForm
          mode="create"
          courseId={course.id}
          chapters={course.chapters}
          defaultChapterId={defaultChapterId}
        />
      )}
    </div>
  );
}
