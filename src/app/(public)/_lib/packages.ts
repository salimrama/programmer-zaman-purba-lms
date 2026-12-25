import {
  computePackagePricing,
  type PackagePricingInput,
  type PackagePricingResult,
} from "@/lib/payment/package-pricing";

export { computePackagePricing };
export type { PackagePricingInput, PackagePricingResult };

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

export function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}
