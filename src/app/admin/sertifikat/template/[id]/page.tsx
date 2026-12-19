import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin";
import { CertificateEditorLoader } from "@/components/admin/certificate-editor/CertificateEditorLoader";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { parseCertificateLayoutConfig } from "@/lib/certificate-template";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata = {
  title: "Edit template sertifikat",
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function AdminEditCertificateTemplatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const requestedCourseId = firstParam(query.courseId).trim();

  const [template, courses] = await Promise.all([
    prisma.certificateTemplate.findUnique({
      where: { id },
      include: {
        courses: {
          select: { id: true },
        },
      },
    }),
    prisma.course.findMany({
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
    }),
  ]);

  if (!template) {
    notFound();
  }

  const linkedCourseIds = template.courses.map((course) => course.id);
  const initialCourseId = courses.some(
    (course) => course.id === requestedCourseId,
  )
    ? requestedCourseId
    : (linkedCourseIds.find((courseId) =>
        courses.some((course) => course.id === courseId),
      ) ?? "");

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Sertifikat / Template"
        title="Edit template sertifikat"
        description={`Atur desain template "${template.name}" dan kelas yang memakainya.`}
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
        mode="edit"
        templateId={template.id}
        initialTemplate={{
          id: template.id,
          name: template.name,
          bgImagePath: template.bgImagePath,
          bgWidth: template.bgWidth,
          bgHeight: template.bgHeight,
          layoutConfig: parseCertificateLayoutConfig(template.layoutConfig),
          isDefault: template.isDefault,
          linkedCourseIds,
        }}
        courses={courses}
        initialCourseId={initialCourseId}
      />
    </div>
  );
}
