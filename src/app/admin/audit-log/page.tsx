import { connection } from "next/server";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
} from "@/components/admin";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";
import { formatDateTimeId } from "@/app/admin/_lib/format";

export const instant = false;

const PAGE_SIZE = 40;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function AdminAuditLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const actorId = firstParam(params.actorId) || "all";
  const action = firstParam(params.action) || "all";
  const rawPage = Number(firstParam(params.page));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const where: Prisma.AuditLogWhereInput = {};
  if (q) {
    where.OR = [
      { action: { contains: q, mode: "insensitive" } },
      { target: { contains: q, mode: "insensitive" } },
      { detail: { contains: q, mode: "insensitive" } },
      { actor: { name: { contains: q, mode: "insensitive" } } },
      { actor: { email: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (actorId !== "all") {
    where.actorId = actorId;
  }
  if (action !== "all") {
    where.action = action;
  }

  const hasActiveFilter = Boolean(q) || actorId !== "all" || action !== "all";

  const [actors, actionGroups, total, logs] = await Promise.all([
    prisma.user.findMany({
      where: { auditLogs: { some: {} } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.auditLog.findMany({
      distinct: ["action"],
      orderBy: { action: "asc" },
      select: { action: true },
    }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { actor: { select: { name: true, email: true } } },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const safeActorId =
    actorId === "all" || actors.some((actor) => actor.id === actorId)
      ? actorId
      : "all";
  const safeAction =
    action === "all" ||
    actionGroups.some((item) => item.action === action)
      ? action
      : "all";

  function buildQuery(overrides: Record<string, string>) {
    const query = new URLSearchParams();
    const values: Record<string, string> = {
      q,
      actorId: safeActorId,
      action: safeAction,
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

  const exportQuery = buildQuery({ page: "1" });

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Audit log"
        title="Audit log"
        description="Rekam jejak aksi admin di panel."
        actions={
          <a
            href={`/api/admin/audit-log/export${exportQuery}`}
            className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
          >
            Ekspor CSV
          </a>
        }
      />

      <form
        method="get"
        action="/admin/audit-log"
        className="grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_200px_220px_auto] lg:items-end"
      >
        <Input
          label="Cari aksi, admin, atau target"
          name="q"
          defaultValue={q}
          placeholder="Cari aksi, admin, atau target..."
        />
        <Select
          label="Admin"
          name="actorId"
          defaultValue={safeActorId}
          options={[
            { value: "all", label: "Semua admin" },
            ...actors.map((actor) => ({
              value: actor.id,
              label: actor.name,
            })),
          ]}
        />
        <Select
          label="Jenis aksi"
          name="action"
          defaultValue={safeAction}
          options={[
            { value: "all", label: "Semua aksi" },
            ...actionGroups.map((item) => ({
              value: item.action,
              label: item.action,
            })),
          ]}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href="/admin/audit-log"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="mt-5">
        {logs.length === 0 ? (
          hasActiveFilter ? (
            <AdminEmpty
              title="Tidak ada audit log yang cocok"
              description="Ubah kata kunci atau reset filter untuk melihat semua catatan."
              action={
                <Link
                  href="/admin/audit-log"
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
              title="Belum ada audit log"
              description="Setiap aksi perubahan data oleh admin akan tercatat di sini."
            />
          )
        ) : (
          <AdminTable
            headers={["Waktu", "Admin", "Aksi", "Target", "Detail"]}
          >
            {logs.map((log) => (
              <AdminTr key={log.id}>
                <AdminTd className="whitespace-nowrap text-muted">
                  {formatDateTimeId(log.createdAt)}
                </AdminTd>
                <AdminTd>
                  <p className="font-medium">{log.actor.name}</p>
                  <p className="text-xs text-muted">{log.actor.email}</p>
                </AdminTd>
                <AdminTd>{log.action}</AdminTd>
                <AdminTd className="font-medium">{log.target}</AdminTd>
                <AdminTd className="max-w-[320px] text-muted">
                  {log.detail}
                </AdminTd>
              </AdminTr>
            ))}
          </AdminTable>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">
          Log disimpan 90 hari. Ekspor CSV untuk arsip lebih lama.
        </p>
        {total > PAGE_SIZE && (
          <div className="flex items-center gap-2">
            {currentPage > 1 ? (
              <Link
                href={`/admin/audit-log${buildQuery({ page: String(Math.max(1, currentPage - 1)) })}`}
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
              Halaman {currentPage} dari {totalPages}
            </span>
            {currentPage < totalPages ? (
              <Link
                href={`/admin/audit-log${buildQuery({ page: String(Math.min(totalPages, currentPage + 1)) })}`}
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
