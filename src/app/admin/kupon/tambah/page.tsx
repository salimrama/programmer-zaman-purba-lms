import { connection } from "next/server";
import { AdminPageHeader } from "@/components/admin";
import { CouponForm } from "@/components/admin/CouponForm";
import { prisma } from "@/lib/db";
import { getSequencePreview } from "@/app/admin/_lib/format";

export const instant = false;

export default async function AdminCreateCouponPage() {
  await connection();
  const [previewCode, courses, packages] = await Promise.all([
    getSequencePreview("KPN"),
    prisma.course.findMany({
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
    prisma.bundlePackage.findMany({
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
  ]);

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Kupon / Tambah kupon"
        title="Tambah kupon"
        description="Buat kode diskon baru untuk katalog."
      />
      <CouponForm
        mode="create"
        previewCode={previewCode}
        courses={courses}
        packages={packages}
      />
    </div>
  );
}
