import { connection } from "next/server";
import { AdminPageHeader } from "@/components/admin";
import { StudentCreateForm } from "@/components/admin/StudentCreateForm";
import { getSequencePreview } from "@/app/admin/_lib/format";

export const instant = false;

export default async function AdminCreateStudentPage() {
  await connection();
  const previewCode = await getSequencePreview("SIS");
  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Siswa / Tambah siswa"
        title="Tambah siswa"
        description="Buat akun siswa baru secara manual."
      />
      <StudentCreateForm previewCode={previewCode} />
    </div>
  );
}
