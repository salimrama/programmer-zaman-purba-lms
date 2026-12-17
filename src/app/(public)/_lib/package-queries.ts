import { prisma } from "@/lib/db";
import { parseStringArray, type PackageView } from "./packages";

export interface RawPackageCourse {
  course: {
    id: string;
    slug: string;
    title: string;
    price: number;
    discountPrice: number | null;
  };
}

export interface RawPackage {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  isFeatured: boolean;
  pricingMode: string;
  priceValue: number;
  finalPrice: number;
  cardTheme: string;
  requirements: unknown;
  packageCourses: RawPackageCourse[];
}

function normalizePricingMode(
  value: string,
): PackageView["pricingMode"] {
  if (value === "DISCOUNT_PERCENT" || value === "FIXED") {
    return value;
  }
  return "DISCOUNT_NOMINAL";
}

export function mapPackageView(raw: RawPackage): PackageView {
  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    tagline: raw.tagline,
    description: raw.description,
    isFeatured: raw.isFeatured,
    pricingMode: normalizePricingMode(raw.pricingMode),
    priceValue: raw.priceValue,
    finalPrice: raw.finalPrice,
    cardTheme: raw.cardTheme,
    requirements: parseStringArray(raw.requirements),
    courses: raw.packageCourses.map(({ course }) => ({
      id: course.id,
      slug: course.slug,
      title: course.title,
      price: course.price,
      discountPrice: course.discountPrice,
    })),
  };
}

export const PACKAGE_INCLUDE = {
  packageCourses: {
    orderBy: { order: "asc" as const },
    include: {
      course: {
        select: {
          id: true,
          slug: true,
          title: true,
          price: true,
          discountPrice: true,
        },
      },
    },
  },
} as const;

export async function getPublishedPackages(): Promise<PackageView[]> {
  const packages = await prisma.bundlePackage.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    include: PACKAGE_INCLUDE,
  });
  return packages.map(mapPackageView);
}

export async function getFeaturedPackage(): Promise<PackageView | null> {
  const packages = await prisma.bundlePackage.findMany({
    where: { status: "PUBLISHED" },
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    take: 1,
    include: PACKAGE_INCLUDE,
  });
  return packages[0] ? mapPackageView(packages[0]) : null;
}

export async function getPublishedPackageBySlug(
  slug: string,
): Promise<PackageView | null> {
  const pkg = await prisma.bundlePackage.findFirst({
    where: { slug, status: "PUBLISHED" },
    include: PACKAGE_INCLUDE,
  });
  return pkg ? mapPackageView(pkg) : null;
}
