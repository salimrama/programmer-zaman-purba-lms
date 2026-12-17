import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin";
import { CertificateForm } from "@/components/admin/CertificateForm";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";

export const instant = false;

export default async function AdminCourseCertificatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const course = await prisma.course.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      title: true,
      certPrefix: true,
      hasCertificateTemplate: true,
    },
  });

  if (!course) {
    notFound();
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Kelas / Sertifikat"
        title={
          course.hasCertificateTemplate ? "Edit sertifikat" : "Buat sertifikat"
        }
        description={`Atur awalan kode dan pratinjau template sertifikat untuk kelas ${course.title}.`}
        actions={
          <Link
            href={`/admin/kelas/${course.id}/edit`}
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke kelas
          </Link>
        }
      />
      <CertificateForm
        courseId={course.id}
        courseCode={course.code}
        courseTitle={course.title}
        initialPrefix={course.certPrefix}
      />
    </div>
  );
}
