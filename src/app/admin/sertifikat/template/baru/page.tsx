import { connection } from "next/server";
import Link from "next/link";
import { AdminPageHeader } from "@/components/admin";
import { CertificateEditorLoader } from "@/components/admin/certificate-editor/CertificateEditorLoader";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata = {
  title: "Tambah template sertifikat",
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminNewCertificateTemplatePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const requestedCourseId = firstParam(params.courseId).trim();

  const courses = await prisma.course.findMany({
    orderBy: { title: "asc" },
    select: {
      id: true,
      title: true,
      code: true,
      certPrefix: true,
      status: true,
      certificateTemplateId: true,
      certificateTemplate: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  const initialCourseId = courses.some(
    (course) => course.id === requestedCourseId,
  )
    ? requestedCourseId
    : "";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Sertifikat / Template"
        title="Tambah template sertifikat"
        description="Unggah background, atur teks otomatis, dan hubungkan template ke kelas."
        actions={
          <Link
            href="/admin/sertifikat?tab=template"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke template
          </Link>
        }
      />
      <CertificateEditorLoader
        mode="create"
        initialTemplate={null}
        courses={courses}
        initialCourseId={initialCourseId}
      />
    </div>
  );
}
