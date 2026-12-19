import { NextResponse } from "next/server";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import {
  fetchSupportMessageInbox,
  normalizeSupportMessageFilters,
  parseSupportMessagePage,
  parseSupportMessagePageSize,
} from "@/app/admin/_lib/support-messages";

export async function GET(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }

  const url = new URL(request.url);
  const filters = normalizeSupportMessageFilters({
    q: url.searchParams.get("q"),
    category: url.searchParams.get("category"),
    status: url.searchParams.get("status"),
  });
  const page = parseSupportMessagePage(url.searchParams.get("page"));
  const pageSize = parseSupportMessagePageSize(url.searchParams.get("limit"));

  try {
    const result = await fetchSupportMessageInbox({
      filters,
      page,
      pageSize,
    });

    return NextResponse.json({
      items: result.items,
      kpi: result.kpi,
      pagination: {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
      },
      filters,
    });
  } catch (error) {
    console.error("Gagal mengambil pesan kontak", error);
    return NextResponse.json(
      { error: "Gagal memuat pesan kontak. Coba lagi beberapa saat." },
      { status: 500 },
    );
  }
}
