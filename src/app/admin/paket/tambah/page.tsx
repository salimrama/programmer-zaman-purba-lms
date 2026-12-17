import { connection } from "next/server";
import { AdminPageHeader } from "@/components/admin";
import { PackageForm } from "@/components/admin/PackageForm";
import { prisma } from "@/lib/db";
import { getSequencePreview } from "@/app/admin/_lib/format";

export const instant = false;

export default async function AdminCreatePackagePage() {
  await connection();
  const [previewCode, courses] = await Promise.all([
    getSequencePreview("PKT"),
    prisma.course.findMany({
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        price: true,
        discountPrice: true,
      },
    }),
  ]);

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Paket / Tambah paket"
        title="Tambah paket"
        description="Buat paket bundel dari beberapa kelas."
      />
      <PackageForm mode="create" previewCode={previewCode} courses={courses} />
    </div>
  );
}
