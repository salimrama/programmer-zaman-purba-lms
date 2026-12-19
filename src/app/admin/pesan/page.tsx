import { connection } from "next/server";
import Link from "next/link";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
} from "@/components/admin";
import { ContactMessageDetail } from "@/components/admin/ContactMessageDetail";
import { Badge, Button, Input, Select, buttonVariants } from "@/components/ui";
import { getSessionAdmin } from "@/app/admin/_lib/auth";
import {
  SUPPORT_MESSAGE_CATEGORY_FILTERS,
  fetchSupportMessageInbox,
  firstQueryValue,
  normalizeSupportMessageFilters,
  parseSupportMessagePage,
} from "@/app/admin/_lib/support-messages";
import { cn } from "@/lib/utils";

export const instant = false;

export default async function AdminSupportMessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const filters = normalizeSupportMessageFilters({
    q: firstQueryValue(params.q),
    category: firstQueryValue(params.category),
    status: firstQueryValue(params.status),
  });
  const page = parseSupportMessagePage(firstQueryValue(params.page));

  const [inbox, admin] = await Promise.all([
    fetchSupportMessageInbox({ filters, page }),
    getSessionAdmin(),
  ]);
  const canDelete = admin?.role === "SUPER_ADMIN";

  const hasActiveFilter =
    Boolean(filters.q) ||
    filters.category !== "all" ||
    filters.status !== "all";

  function buildQuery(overrides: Record<string, string>) {
    const query = new URLSearchParams();
    const values: Record<string, string> = {
      q: filters.q,
      category: filters.category,
      status: filters.status,
      ...overrides,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value && value !== "all" && !(key === "page" && value === "1")) {
        query.set(key, value);
      }
    }
    const text = query.toString();
    return text ? `?${text}` : "";
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Pesan"
        title="Pesan masuk"
        description="Pesan dan kendala dari pengunjung maupun siswa melalui halaman kontak."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total pesan"
          value={inbox.kpi.total.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Belum selesai"
          value={inbox.kpi.unresolvedCount.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Sudah selesai"
          value={inbox.kpi.resolvedCount.toLocaleString("id-ID")}
        />
      </div>

      <form
        method="get"
        action="/admin/pesan"
        className="mt-5 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_180px_auto] lg:items-end"
      >
        <Input
          label="Cari pesan"
          name="q"
          defaultValue={filters.q}
          placeholder="Cari nama, email, atau isi pesan..."
        />
        <Select
          label="Kategori"
          name="category"
          defaultValue={filters.category}
          options={SUPPORT_MESSAGE_CATEGORY_FILTERS.map((item) => ({
            value: item,
            label: item === "all" ? "Semua kategori" : item,
          }))}
        />
        <Select
          label="Status"
          name="status"
          defaultValue={filters.status}
          options={[
            { value: "all", label: "Semua status" },
            { value: "open", label: "Belum selesai" },
            { value: "resolved", label: "Sudah selesai" },
          ]}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href="/admin/pesan"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="mt-5">
        {inbox.items.length === 0 ? (
          hasActiveFilter ? (
            <AdminEmpty
              title="Tidak ada pesan yang cocok"
              description="Ubah kata kunci atau reset filter untuk melihat semua pesan masuk."
              action={
                <Link
                  href="/admin/pesan"
                  className={cn(
                    buttonVariants({ variant: "secondary", size: "sm" }),
                  )}
                >
                  Reset filter
                </Link>
              }
            />
          ) : (
            <AdminEmpty
              title="Belum ada pesan masuk"
              description="Pesan yang dikirim melalui halaman kontak akan tampil di sini."
            />
          )
        ) : (
          <AdminTable
            headers={[
              "Waktu",
              "Pengirim",
              "Kategori",
              "Cuplikan pesan",
              "Status",
              "Aksi",
            ]}
            label="Tabel pesan masuk"
            minWidthClass="min-w-[860px]"
          >
            {inbox.items.map((message) => (
              <AdminTr key={message.id}>
                <AdminTd className="whitespace-nowrap text-muted">
                  {message.createdAtLabel}
                </AdminTd>
                <AdminTd>
                  <p className="font-medium text-ink">{message.senderName}</p>
                  <p className="break-all text-xs text-muted">
                    {message.senderEmail}
                  </p>
                  <div className="mt-1.5">
                    <Badge
                      variant={message.userId ? "success" : "neutral"}
                      className="text-[10px]"
                    >
                      {message.userId ? "Siswa" : "Tamu"}
                    </Badge>
                  </div>
                </AdminTd>
                <AdminTd>
                  <span className="inline-flex whitespace-nowrap rounded-lg bg-sand px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                    {message.category}
                  </span>
                </AdminTd>
                <AdminTd className="max-w-[280px] text-muted">
                  <p className="line-clamp-2 break-words">{message.message}</p>
                </AdminTd>
                <AdminTd>
                  <Badge
                    variant={message.isResolved ? "neutral" : "warning"}
                    className="whitespace-nowrap"
                  >
                    {message.isResolved ? "Selesai" : "Belum selesai"}
                  </Badge>
                </AdminTd>
                <AdminTd>
                  <ContactMessageDetail
                    message={message}
                    canDelete={canDelete}
                  />
                </AdminTd>
              </AdminTr>
            ))}
          </AdminTable>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">
          {inbox.total.toLocaleString("id-ID")} pesan sesuai filter
        </p>
        {inbox.total > inbox.pageSize && (
          <div className="flex items-center gap-2">
            {inbox.page > 1 ? (
              <Link
                href={`/admin/pesan${buildQuery({
                  page: String(Math.max(1, inbox.page - 1)),
                })}`}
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
              Halaman {inbox.page} dari {inbox.totalPages}
            </span>
            {inbox.page < inbox.totalPages ? (
              <Link
                href={`/admin/pesan${buildQuery({
                  page: String(Math.min(inbox.totalPages, inbox.page + 1)),
                })}`}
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
          </div>
        )}
      </div>
    </div>
  );
}
