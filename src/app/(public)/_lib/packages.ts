export interface PackageCourseSummary {
  id: string;
  slug: string;
  title: string;
  price: number;
  discountPrice: number | null;
}

export interface PackageView {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  isFeatured: boolean;
  pricingMode: "DISCOUNT_NOMINAL" | "DISCOUNT_PERCENT" | "FIXED";
  priceValue: number;
  finalPrice: number;
  cardTheme: string;
  requirements: string[];
  courses: PackageCourseSummary[];
}

export interface PackagePricingInput {
  pricingMode: "DISCOUNT_NOMINAL" | "DISCOUNT_PERCENT" | "FIXED";
  priceValue: number;
  finalPrice: number;
  courses: Array<{ price: number; discountPrice: number | null }>;
}

export interface PackagePricingResult {
  originalPrice: number;
  finalPrice: number;
  savings: number;
}

export function computePackagePricing(
  input: PackagePricingInput,
): PackagePricingResult {
  const finalPrice = Math.max(0, input.finalPrice);
  const sumCoursePrices = input.courses.reduce(
    (total, course) => total + course.price,
    0,
  );

  let originalPrice = finalPrice;

  if (input.pricingMode === "DISCOUNT_NOMINAL") {
    originalPrice = finalPrice + Math.max(0, input.priceValue);
  } else if (input.pricingMode === "DISCOUNT_PERCENT") {
    if (input.priceValue > 0 && input.priceValue < 100) {
      originalPrice = Math.round(finalPrice / (1 - input.priceValue / 100));
    } else if (sumCoursePrices > finalPrice) {
      originalPrice = sumCoursePrices;
    }
  } else if (sumCoursePrices > finalPrice) {
    originalPrice = sumCoursePrices;
  }

  return {
    originalPrice,
    finalPrice,
    savings: Math.max(originalPrice - finalPrice, 0),
  };
}

export function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}
