export type PackagePricingMode =
  | "DISCOUNT_NOMINAL"
  | "DISCOUNT_PERCENT"
  | "FIXED";

export interface PackagePricingCourse {
  price: number;
  discountPrice: number | null;
}

export interface PackagePricingInput {
  pricingMode?: PackagePricingMode;
  priceValue?: number;
  finalPrice: number;
  courses: PackagePricingCourse[];
}

export interface PackagePricingResult {
  originalPrice: number;
  finalPrice: number;
  savings: number;
}

export function effectiveCoursePrice(course: PackagePricingCourse): number {
  const regularPrice = Math.max(course.price, 0);
  const discountPrice = course.discountPrice;
  if (discountPrice === null || discountPrice === undefined) {
    return regularPrice;
  }
  if (
    !Number.isFinite(discountPrice) ||
    discountPrice < 0 ||
    discountPrice >= regularPrice
  ) {
    return regularPrice;
  }
  return discountPrice;
}

export function computePackagePricing(
  input: PackagePricingInput,
): PackagePricingResult {
  const finalPrice = Math.max(0, input.finalPrice);
  const normalPrice = input.courses.reduce(
    (total, course) => total + effectiveCoursePrice(course),
    0,
  );
  const originalPrice = Math.max(normalPrice, finalPrice);

  return {
    originalPrice,
    finalPrice,
    savings: Math.max(originalPrice - finalPrice, 0),
  };
}
