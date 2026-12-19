import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin";
import { CourseForm } from "@/components/admin/CourseForm";
import { ChapterManager } from "@/components/admin/ChapterManager";
import { CertificateTemplate } from "@/components/certificate/CertificateTemplate";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn, formatDateId } from "@/lib/utils";

export const instant = false;

export default async function AdminEditCoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      certificateTemplate: {
        select: {
          id: true,
          name: true,
          bgImagePath: true,
          bgWidth: true,
          bgHeight: true,
        },
      },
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
              slidePageCount: true,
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

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Kelas / Edit kelas"
        title="Edit kelas"
        description="Perbarui informasi kelas, harga, dan materinya."
        actions={
          <Link
            href="/admin/kelas"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke daftar
          </Link>
        }
      />

      <div className="space-y-6">
        <CourseForm
          mode="edit"
          previewCode={course.code}
          initial={{
            id: course.id,
            code: course.code,
            title: course.title,
            category: course.category,
            level: course.level,
            price: course.price,
            discountPrice: course.discountPrice,
            status: course.status,
            description: course.description,
            cardTheme: course.cardTheme,
            hasCertificateTemplate: course.hasCertificateTemplate,
            certPrefix: course.certPrefix,
            slug: course.slug,
            certificateTemplate: course.certificateTemplate,
          }}
        />

        <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                Sertifikat kelas
              </h2>
              <p className="mt-1 text-sm text-muted">
                {course.certificateTemplate
                  ? `Template terpasang: ${course.certificateTemplate.name} (${course.certificateTemplate.bgWidth} × ${course.certificateTemplate.bgHeight} px).`
                  : "Kelas ini belum memakai template kustom dan akan memakai desain default Programmer Zaman Purba."}
              </p>
            </div>
            <Link
              href={
                course.certificateTemplate
                  ? `/admin/sertifikat/template/${course.certificateTemplate.id}?courseId=${encodeURIComponent(course.id)}`
                  : `/admin/sertifikat/template/baru?courseId=${encodeURIComponent(course.id)}`
              }
              className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
            >
              {course.hasCertificateTemplate
                ? "Edit sertifikat"
                : "Buat sertifikat"}
            </Link>
          </div>
          <div className="mt-4 max-w-4xl">
            {course.certificateTemplate ? (
              <div className="overflow-hidden rounded-xl border-[1.5px] border-ink bg-cream shadow-hard-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/files/${course.certificateTemplate.bgImagePath
                    .split("/")
                    .filter(Boolean)
                    .map((segment) => encodeURIComponent(segment))
                    .join("/")}`}
                  alt={`Thumbnail template ${course.certificateTemplate.name}`}
                  className="h-auto w-full"
                />
              </div>
            ) : (
              <CertificateTemplate
                studentName="Nama Siswa"
                courseName={course.title}
                issueDate={formatDateId(new Date())}
                certificateCode={`${(course.certPrefix || "PZP-KLS").toUpperCase()}-0001`}
                signerName={
                  process.env.CERT_SIGNER_NAME?.trim() || "Salim Ramadhan"
                }
                signerTitle={
                  process.env.CERT_SIGNER_TITLE?.trim() ||
                  "Founder, Programmer Zaman Purba"
                }
              />
            )}
          </div>
        </section>

        <ChapterManager
          courseId={course.id}
          chapters={course.chapters.map((chapter) => ({
            id: chapter.id,
            title: chapter.title,
            order: chapter.order,
            materials: chapter.materials.map((material) => ({
              id: material.id,
              title: material.title,
              type: material.type,
              order: material.order,
              isFreePreview: material.isFreePreview,
              quizCount: material._count.quizQuestions,
              slidePageCount: material.slidePageCount,
            })),
          }))}
        />
      </div>
    </div>
  );
}
