import { NextResponse } from "next/server";
import { searchCatalog } from "@/app/(public)/_lib/catalog-search";
import { isCatalogCategory } from "@/app/(public)/_lib/catalog";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const rate = checkRateLimit({
    key: `search:${getClientIp(request)}`,
    limit: 60,
    windowMs: 60 * 1000,
  });
  if (!rate.allowed) {
    const limited = rateLimitResponse(rate.retryAfterSeconds);
    limited.headers.set("Cache-Control", "no-store");
    return limited;
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim().slice(0, 100);
  const categoryParam = searchParams.get("category")?.trim() ?? "";
  const category =
    isCatalogCategory(categoryParam) && categoryParam !== "Semua"
      ? categoryParam
      : null;

  if (!query) {
    return NextResponse.json(
      {
        query: "",
        isFuzzyMatch: false,
        categories: [],
        courses: [],
        packages: [],
        totalCourses: 0,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await searchCatalog({
    query,
    category,
    courseLimit: 6,
    packageLimit: 3,
  });

  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
