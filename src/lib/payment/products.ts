import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import {
  computePackagePricing,
  effectiveCoursePrice,
} from "@/lib/payment/package-pricing";

type DbClient = Prisma.TransactionClient | typeof prisma;

export type ProductType = "course" | "package";

export interface ProductCourseSnapshot {
  courseId: string;
  title: string;
  price: number;
  effectivePrice: number;
}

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
  courses: ProductCourseSnapshot[];
}

export interface CourseProductLookup {
  id?: string;
  slug?: string;
}

export interface PackageProductLookup {
  id?: string;
  slug?: string;
}

function resolveEffectivePrice(price: number, discountPrice: number | null) {
  const regularPrice = Math.max(price, 0);
  const effectivePrice = effectiveCoursePrice({
    price: regularPrice,
    discountPrice,
  });
  return {
    regularPrice,
    effectivePrice,
  };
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
  const { regularPrice, effectivePrice } = resolveEffectivePrice(
    course.price,
    course.discountPrice,
  );
  const courses: ProductCourseSnapshot[] = [
    {
      courseId: course.id,
      title: course.title,
      price: regularPrice,
      effectivePrice,
    },
  ];

  return {
    productType: "course",
    productId: course.id,
    slug: course.slug,
    title: course.title,
    meta: `${materialCount} materi · akses selamanya`,
    regularPrice,
    productDiscount: regularPrice - effectivePrice,
    basePrice: effectivePrice,
    discountLabel: "Diskon kelas",
    courseIds: [course.id],
    courses,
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
          course: {
            select: {
              id: true,
              title: true,
              price: true,
              discountPrice: true,
            },
          },
        },
      },
    },
  });

  if (!bundlePackage) {
    return null;
  }

  const courseMap = new Map<string, ProductCourseSnapshot>();
  for (const item of bundlePackage.packageCourses) {
    if (!item.courseId || courseMap.has(item.courseId)) {
      continue;
    }
    const { regularPrice, effectivePrice } = resolveEffectivePrice(
      item.course.price,
      item.course.discountPrice,
    );
    courseMap.set(item.courseId, {
      courseId: item.courseId,
      title: item.course.title,
      price: regularPrice,
      effectivePrice,
    });
  }
  const courses = Array.from(courseMap.values());
  const courseIds = courses.map((course) => course.courseId);
  const basePrice = Math.max(bundlePackage.finalPrice, 0);
  const pricing = computePackagePricing({
    finalPrice: basePrice,
    courses: courses.map((course) => ({
      price: course.price,
      discountPrice:
        course.effectivePrice < course.price ? course.effectivePrice : null,
    })),
  });
  const regularPrice = pricing.originalPrice;

  return {
    productType: "package",
    productId: bundlePackage.id,
    slug: bundlePackage.slug,
    title: bundlePackage.title,
    meta: `${courseIds.length} kelas · akses selamanya`,
    regularPrice,
    productDiscount: pricing.savings,
    basePrice,
    discountLabel: "Diskon paket",
    courseIds,
    courses,
  };
}
