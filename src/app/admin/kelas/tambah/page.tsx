import { connection } from "next/server";
import { AdminPageHeader } from "@/components/admin";
import { CourseForm } from "@/components/admin/CourseForm";
import { getSequencePreview } from "@/app/admin/_lib/format";

export const instant = false;

export default async function AdminCreateCoursePage() {
  await connection();
  const previewCode = await getSequencePreview("KLS");

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Kelas / Tambah kelas"
        title="Tambah kelas"
        description="Buat kelas baru beserta BAB dan materi."
      />
      <CourseForm mode="create" previewCode={previewCode} />
    </div>
  );
}
