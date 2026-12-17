import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

type DbClient = Prisma.TransactionClient | typeof prisma;

export type ProductType = "course" | "package";

export interface ProductSummary {
  productType: ProductType;
  productId: string;
  slug: string;
  title: string;
  meta: string;
  regularPrice: number;
  productDiscount: number;
  basePrice: number;
  discountLabel: string;
  courseIds: string[];
}

export interface CourseProductLookup {
  id?: string;
  slug?: string;
}

export interface PackageProductLookup {
  id?: string;
  slug?: string;
}

export async function loadCourseProduct(
  where: CourseProductLookup,
  client: DbClient = prisma,
): Promise<ProductSummary | null> {
  if (!where.id && !where.slug) {
    return null;
  }

  const filters: Prisma.CourseWhereInput = { status: "PUBLISHED" };
  if (where.id) {
    filters.id = where.id;
  }
  if (where.slug) {
    filters.slug = where.slug;
  }

  const course = await client.course.findFirst({
    where: filters,
    select: {
      id: true,
      slug: true,
      title: true,
      price: true,
      discountPrice: true,
      chapters: {
        select: {
          _count: { select: { materials: true } },
        },
      },
    },
  });

  if (!course) {
    return null;
  }

  const materialCount = course.chapters.reduce(
    (total, chapter) => total + chapter._count.materials,
    0,
  );
  const regularPrice = Math.max(course.price, 0);
  const hasDiscount =
    course.discountPrice !== null &&
    course.discountPrice >= 0 &&
    course.discountPrice < regularPrice;
  const basePrice = hasDiscount ? (course.discountPrice as number) : regularPrice;

  return {
    productType: "course",
    productId: course.id,
    slug: course.slug,
    title: course.title,
    meta: `${materialCount} materi · akses selamanya`,
    regularPrice,
    productDiscount: regularPrice - basePrice,
    basePrice,
    discountLabel: "Diskon kelas",
    courseIds: [course.id],
  };
}

export async function loadPackageProduct(
  where: PackageProductLookup,
  client: DbClient = prisma,
): Promise<ProductSummary | null> {
  if (!where.id && !where.slug) {
    return null;
  }

  const filters: Prisma.BundlePackageWhereInput = { status: "PUBLISHED" };
  if (where.id) {
    filters.id = where.id;
  }
  if (where.slug) {
    filters.slug = where.slug;
  }

  const bundlePackage = await client.bundlePackage.findFirst({
    where: filters,
    select: {
      id: true,
      slug: true,
      title: true,
      finalPrice: true,
      packageCourses: {
        orderBy: { order: "asc" },
        select: {
          courseId: true,
          course: { select: { price: true } },
        },
      },
    },
  });

  if (!bundlePackage) {
    return null;
  }

  const courseIds = bundlePackage.packageCourses.map((item) => item.courseId);
  const basePrice = Math.max(bundlePackage.finalPrice, 0);
  const sumRegularPrice = bundlePackage.packageCourses.reduce(
    (total, item) => total + Math.max(item.course.price, 0),
    0,
  );
  const regularPrice = Math.max(sumRegularPrice, basePrice);

  return {
    productType: "package",
    productId: bundlePackage.id,
    slug: bundlePackage.slug,
    title: bundlePackage.title,
    meta: `${courseIds.length} kelas · akses selamanya`,
    regularPrice,
    productDiscount: regularPrice - basePrice,
    basePrice,
    discountLabel: "Diskon paket",
    courseIds,
  };
}
