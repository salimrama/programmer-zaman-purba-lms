import { prisma } from "@/lib/db";
import {
  isFuzzyOrAliasMatch,
  searchCourses,
  searchPackages,
  suggestCategories,
  type MatchType,
} from "@/lib/fuzzy-search";
import { mapPackageView } from "./package-queries";
import type { PackageView } from "./packages";

export interface CatalogSearchCourse {
  id: string;
  slug: string;
  title: string;
  category: string;
  level: string;
  price: number;
  discountPrice: number | null;
  cardTheme: string;
  score: number;
  matchType: MatchType;
  matchReason: string;
}

export interface CatalogSearchPackage extends PackageView {
  score: number;
  matchType: MatchType;
  matchReason: string;
}

export interface CatalogSearchResult {
  query: string;
  isFuzzyMatch: boolean;
  categories: string[];
  courses: CatalogSearchCourse[];
  packages: CatalogSearchPackage[];
  totalCourses: number;
}

export interface CatalogSearchOptions {
  query: string;
  category?: string | null;
  courseLimit?: number | null;
  packageLimit?: number | null;
}

const emptyResult = (query: string): CatalogSearchResult => ({
  query,
  isFuzzyMatch: false,
  categories: [],
  courses: [],
  packages: [],
  totalCourses: 0,
});

export async function searchCatalog(
  options: CatalogSearchOptions,
): Promise<CatalogSearchResult> {
  const query = options.query.trim().slice(0, 100);
  if (!query) {
    return emptyResult("");
  }

  const category =
    options.category && options.category !== "Semua" ? options.category : null;

  const [rawCourses, rawPackages] = await Promise.all([
    prisma.course.findMany({
      where: {
        status: "PUBLISHED",
        ...(category ? { category } : {}),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        code: true,
        slug: true,
        title: true,
        category: true,
        description: true,
        level: true,
        price: true,
        discountPrice: true,
        cardTheme: true,
        chapters: {
          orderBy: { order: "asc" },
          select: {
            title: true,
            materials: {
              orderBy: { order: "asc" },
              select: { title: true },
            },
          },
        },
      },
    }),
    prisma.bundlePackage.findMany({
      where: { status: "PUBLISHED" },
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        slug: true,
        title: true,
        tagline: true,
        description: true,
        isFeatured: true,
        pricingMode: true,
        priceValue: true,
        finalPrice: true,
        cardTheme: true,
        requirements: true,
        packageCourses: {
          orderBy: { order: "asc" },
          select: {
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
      },
    }),
  ]);

  const rankedCourses = searchCourses(query, rawCourses);
  const rankedPackages = searchPackages(query, rawPackages);

  const courseLimit =
    options.courseLimit === undefined ? 6 : options.courseLimit;
  const packageLimit =
    options.packageLimit === undefined ? 3 : options.packageLimit;

  const visibleCourses = (
    courseLimit === null ? rankedCourses : rankedCourses.slice(0, courseLimit)
  ).map((course) => ({
    id: course.id,
    slug: course.slug,
    title: course.title,
    category: course.category,
    level: course.level,
    price: course.price,
    discountPrice: course.discountPrice,
    cardTheme: course.cardTheme,
    score: course.score,
    matchType: course.matchType,
    matchReason: course.matchReason,
  }));

  const visiblePackages = (
    packageLimit === null ? rankedPackages : rankedPackages.slice(0, packageLimit)
  ).map((pkg) => {
    const view = mapPackageView(pkg);
    return {
      ...view,
      score: pkg.score,
      matchType: pkg.matchType,
      matchReason: pkg.matchReason,
    };
  });

  const categoryList: string[] = [];
  const topCourseScore = rankedCourses[0]?.score ?? 0;
  for (const course of rankedCourses) {
    if (
      categoryList.length > 0 &&
      course.score < topCourseScore * 0.5
    ) {
      continue;
    }
    if (!categoryList.includes(course.category)) {
      categoryList.push(course.category);
    }
    if (categoryList.length >= 3) {
      break;
    }
  }
  for (const suggested of suggestCategories(query)) {
    if (categoryList.length >= 3) {
      break;
    }
    if (!categoryList.includes(suggested)) {
      categoryList.push(suggested);
    }
  }

  const topCourse = rankedCourses[0];
  const topPackage = rankedPackages[0];
  let topMatchType: MatchType | null = null;
  if (topCourse && topPackage) {
    topMatchType =
      topCourse.score >= topPackage.score
        ? topCourse.matchType
        : topPackage.matchType;
  } else if (topCourse) {
    topMatchType = topCourse.matchType;
  } else if (topPackage) {
    topMatchType = topPackage.matchType;
  }

  return {
    query,
    isFuzzyMatch: topMatchType ? isFuzzyOrAliasMatch(topMatchType) : false,
    categories: categoryList.slice(0, 3),
    courses: visibleCourses,
    packages: visiblePackages,
    totalCourses: rankedCourses.length,
  };
}
