import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";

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
      certificateTemplateId: true,
    },
  });

  if (!course) {
    notFound();
  }

  const target = course.certificateTemplateId
    ? `/admin/sertifikat/template/${course.certificateTemplateId}?courseId=${encodeURIComponent(course.id)}`
    : `/admin/sertifikat/template/baru?courseId=${encodeURIComponent(course.id)}`;
  redirect(target);
}
