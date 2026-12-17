import { connection } from "next/server";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin";
import { PackageForm } from "@/components/admin/PackageForm";
import { prisma } from "@/lib/db";

export const instant = false;

function parseRequirements(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

export default async function AdminEditPackagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const [bundle, courses] = await Promise.all([
    prisma.bundlePackage.findUnique({
      where: { id },
      include: {
        packageCourses: {
          orderBy: { order: "asc" },
          select: { courseId: true },
        },
      },
    }),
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

  if (!bundle) {
    notFound();
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Paket / Edit paket"
        title="Edit paket"
        description="Perbarui detail paket, kelas, dan harga."
      />
      <PackageForm
        mode="edit"
        previewCode={bundle.code}
        courses={courses}
        initial={{
          id: bundle.id,
          code: bundle.code,
          title: bundle.title,
          tagline: bundle.tagline,
          description: bundle.description,
          isFeatured: bundle.isFeatured,
          pricingMode: bundle.pricingMode,
          priceValue: bundle.priceValue,
          cardTheme: bundle.cardTheme,
          status: bundle.status,
          requirements: parseRequirements(bundle.requirements),
          courseIds: bundle.packageCourses.map((item) => item.courseId),
        }}
      />
    </div>
  );
}
