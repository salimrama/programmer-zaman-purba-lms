import { connection } from "next/server";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
  StatusBadge,
} from "@/components/admin";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";
import { formatShortDateId } from "@/app/admin/_lib/format";

export const instant = false;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function AdminAccountsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const role = firstParam(params.role) || "all";
  const status = firstParam(params.status) || "all";

  const where: Prisma.UserWhereInput = {
    role: { in: ["ADMIN", "SUPER_ADMIN"] },
  };
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { code: { contains: q, mode: "insensitive" } },
    ];
  }
  if (role === "ADMIN" || role === "SUPER_ADMIN") {
    where.role = role;
  }
  if (status === "ACTIVE" || status === "INACTIVE") {
    where.status = status;
  }

  const hasActiveFilter = Boolean(q) || role !== "all" || status !== "all";

  const now = new Date();
  const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [admins, totalAdmins, totalSuperAdmins, newAdmins] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        email: true,
        role: true,
        status: true,
        lastActiveAt: true,
        createdAt: true,
      },
    }),
    prisma.user.count({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] } } }),
    prisma.user.count({ where: { role: "SUPER_ADMIN" } }),
    prisma.user.count({
      where: {
        role: { in: ["ADMIN", "SUPER_ADMIN"] },
        createdAt: { gte: last30Days },
      },
    }),
  ]);

  const safeRole = ["all", "ADMIN", "SUPER_ADMIN"].includes(role)
    ? role
    : "all";
  const safeStatus = ["all", "ACTIVE", "INACTIVE"].includes(status)
    ? status
    : "all";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Admin"
        title="Kelola admin"
        description="Atur akun yang punya akses ke panel admin."
        actions={
          <Link
            href="/admin/admin/tambah"
            className={cn(buttonVariants({ variant: "admin", size: "md" }))}
          >
            Tambah admin
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total admin"
          value={totalAdmins.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Admin utama"
          value={totalSuperAdmins.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Baru (30 hari)"
          value={newAdmins.toLocaleString("id-ID")}
        />
      </div>

      <form
        method="get"
        action="/admin/admin"
        className="mt-5 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_180px_180px_auto] lg:items-end"
      >
        <Input
          label="Cari nama atau email"
          name="q"
          defaultValue={q}
          placeholder="Cari nama, email, atau kode admin..."
        />
        <Select
          label="Peran"
          name="role"
          defaultValue={safeRole}
          options={[
            { value: "all", label: "Semua peran" },
            { value: "ADMIN", label: "Admin" },
            { value: "SUPER_ADMIN", label: "Admin utama" },
          ]}
        />
        <Select
          label="Status"
          name="status"
          defaultValue={safeStatus}
          options={[
            { value: "all", label: "Semua status" },
            { value: "ACTIVE", label: "Aktif" },
            { value: "INACTIVE", label: "Nonaktif" },
          ]}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href="/admin/admin"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="mt-5">
        {admins.length === 0 ? (
          hasActiveFilter ? (
            <AdminEmpty
              title="Tidak ada admin yang cocok"
              description="Ubah kata kunci atau reset filter untuk melihat semua admin."
              action={
                <Link
                  href="/admin/admin"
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
              title="Belum ada admin"
              description="Tambahkan akun admin untuk membantu mengelola panel."
              action={
                <Link
                  href="/admin/admin/tambah"
                  className={cn(buttonVariants({ variant: "coral", size: "md" }))}
                >
                  Tambah admin
                </Link>
              }
            />
          )
        ) : (
          <AdminTable
            headers={[
              "Nama",
              "Email",
              "Peran",
              "Status",
              "Terakhir aktif",
              "Aksi",
            ]}
          >
            {admins.map((admin) => (
              <AdminTr key={admin.id}>
                <AdminTd>
                  <p className="font-medium">{admin.name}</p>
                  <p className="text-xs text-muted">{admin.code}</p>
                </AdminTd>
                <AdminTd className="text-muted">{admin.email}</AdminTd>
                <AdminTd>
                  <StatusBadge value={admin.role} />
                </AdminTd>
                <AdminTd>
                  <StatusBadge value={admin.status} />
                </AdminTd>
                <AdminTd className="whitespace-nowrap text-muted">
                  {admin.lastActiveAt
                    ? formatShortDateId(admin.lastActiveAt)
                    : "Belum pernah"}
                </AdminTd>
                <AdminTd>
                  <Link
                    href={`/admin/admin/${admin.id}/edit`}
                    className={buttonVariants({
                      variant: "surfaceAdmin",
                      size: "sm",
                      className: "whitespace-nowrap",
                    })}
                  >
                    Edit
                  </Link>
                </AdminTd>
              </AdminTr>
            ))}
          </AdminTable>
        )}
      </div>
    </div>
  );
}
