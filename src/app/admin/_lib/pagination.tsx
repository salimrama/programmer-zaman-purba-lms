import Link from "next/link";
import { buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

export function parseAdminPageParam(
  value: string | string[] | undefined,
): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function resolveAdminPagination(
  totalItems: number,
  pageSize: number,
  requestedPage: number,
) {
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  return {
    page,
    totalPages,
    skip: (page - 1) * safePageSize,
  };
}

export function buildAdminListHref(
  basePath: string,
  filters: Record<string, string | undefined>,
  overrides: Record<string, string | number | undefined> = {},
): string {
  const query = new URLSearchParams();
  const merged = { ...filters, ...overrides };
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined) {
      continue;
    }
    const text = String(value);
    if (!text) {
      continue;
    }
    const isPageParam = key === "page" || key.endsWith("Page");
    if (isPageParam && text === "1") {
      continue;
    }
    query.set(key, text);
  }
  const queryString = query.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
}

export interface AdminPaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  basePath: string;
  filters?: Record<string, string | undefined>;
  pageParam?: string;
  itemLabel: string;
  className?: string;
}

export function AdminPagination({
  page,
  pageSize,
  totalItems,
  totalPages,
  basePath,
  filters = {},
  pageParam = "page",
  itemLabel,
  className,
}: AdminPaginationProps) {
  const startItem =
    totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, totalItems);
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;
  const previousHref = buildAdminListHref(basePath, filters, {
    [pageParam]: Math.max(1, page - 1),
  });
  const nextHref = buildAdminListHref(basePath, filters, {
    [pageParam]: Math.min(totalPages, page + 1),
  });

  return (
    <div
      className={cn(
        "mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <p className="text-xs text-muted">
        {totalItems === 0
          ? `Tidak ada ${itemLabel} untuk ditampilkan.`
          : `Menampilkan ${startItem.toLocaleString("id-ID")}-${endItem.toLocaleString("id-ID")} dari ${totalItems.toLocaleString("id-ID")} ${itemLabel}`}
      </p>
      {totalPages > 1 ? (
        <nav
          aria-label={`Navigasi halaman ${itemLabel}`}
          className="flex flex-wrap items-center gap-2"
        >
          {hasPrevious ? (
            <Link
              href={previousHref}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Sebelumnya
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-11 items-center rounded-xl border border-subtle bg-surface px-4 text-xs text-muted opacity-50"
            >
              Sebelumnya
            </span>
          )}
          <span className="text-xs text-muted">
            Halaman {page} dari {totalPages}
          </span>
          {hasNext ? (
            <Link
              href={nextHref}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Berikutnya
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-11 items-center rounded-xl border border-subtle bg-surface px-4 text-xs text-muted opacity-50"
            >
              Berikutnya
            </span>
          )}
        </nav>
      ) : null}
    </div>
  );
}
