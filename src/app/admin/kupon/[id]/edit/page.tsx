import { connection } from "next/server";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin";
import { CouponForm } from "@/components/admin/CouponForm";
import { prisma } from "@/lib/db";

export const instant = false;

function parseTargetIds(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

export default async function AdminEditCouponPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const [coupon, courses, packages] = await Promise.all([
    prisma.coupon.findUnique({ where: { id } }),
    prisma.course.findMany({
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
    prisma.bundlePackage.findMany({
      orderBy: { title: "asc" },
      select: { id: true, title: true },
    }),
  ]);

  if (!coupon) {
    notFound();
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Kupon / Edit kupon"
        title="Edit kupon"
        description="Perbarui kode, nilai, dan masa berlaku kupon."
      />
      <CouponForm
        mode="edit"
        previewCode={coupon.code}
        courses={courses}
        packages={packages}
        initial={{
          id: coupon.id,
          code: coupon.code,
          promoCode: coupon.promoCode,
          type: coupon.type,
          value: coupon.value,
          scope: coupon.scope,
          targetIds: parseTargetIds(coupon.targetIds),
          minPurchase: coupon.minPurchase,
          validFrom: coupon.validFrom.toISOString(),
          validUntil: coupon.validUntil.toISOString(),
          maxUsage: coupon.maxUsage,
          usedCount: coupon.usedCount,
          isActive: coupon.isActive,
        }}
      />
    </div>
  );
}
