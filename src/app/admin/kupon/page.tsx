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
} from "@/components/admin";
import { Badge, Button, Input, Select, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn, formatRupiah } from "@/lib/utils";
import { formatShortDateId } from "@/app/admin/_lib/format";
import {
  AdminPagination,
  parseAdminPageParam,
  resolveAdminPagination,
} from "@/app/admin/_lib/pagination";

export const instant = false;

const PAGE_SIZE = 20;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

function couponStatus(
  coupon: {
    isActive: boolean;
    validUntil: Date;
    usedCount: number;
    maxUsage: number;
  },
  now: Date,
) {
  if (!coupon.isActive) {
    return { key: "INACTIVE", label: "Nonaktif", variant: "neutral" as const };
  }
  if (coupon.validUntil.getTime() < now.getTime()) {
    return { key: "EXPIRED", label: "Kedaluwarsa", variant: "neutral" as const };
  }
  if (coupon.usedCount >= coupon.maxUsage) {
    return { key: "USED_UP", label: "Habis", variant: "warning" as const };
  }
  return { key: "ACTIVE", label: "Aktif", variant: "success" as const };
}

export default async function AdminCouponsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();
  const status = firstParam(params.status) || "all";
  const type = firstParam(params.type) || "all";
  const requestedPage = parseAdminPageParam(params.page);
  const now = new Date();
  const safeStatus = ["all", "ACTIVE", "INACTIVE", "EXPIRED", "USED_UP"].includes(
    status,
  )
    ? status
    : "all";
  const safeType = ["all", "PERCENT", "NOMINAL"].includes(type) ? type : "all";
  const hasActiveFilter =
    Boolean(q) || safeStatus !== "all" || safeType !== "all";

  const activeCondition: Prisma.CouponWhereInput = {
    isActive: true,
    validUntil: { gte: now },
    usedCount: { lt: prisma.coupon.fields.maxUsage },
  };
  const statusConditions: Record<string, Prisma.CouponWhereInput> = {
    ACTIVE: activeCondition,
    INACTIVE: { isActive: false },
    EXPIRED: { isActive: true, validUntil: { lt: now } },
    USED_UP: {
      isActive: true,
      validUntil: { gte: now },
      usedCount: { gte: prisma.coupon.fields.maxUsage },
    },
  };

  const where: Prisma.CouponWhereInput = {
    ...(q
      ? {
          OR: [
            { promoCode: { contains: q, mode: "insensitive" as const } },
            { code: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(safeType !== "all"
      ? { type: safeType as Prisma.CouponWhereInput["type"] }
      : {}),
    ...(safeStatus !== "all" ? statusConditions[safeStatus] : {}),
  };

  const [totalCoupons, activeCoupons, usageAggregate, filteredTotal] =
    await Promise.all([
      prisma.coupon.count(),
      prisma.coupon.count({ where: activeCondition }),
      prisma.coupon.aggregate({ _sum: { usedCount: true } }),
      prisma.coupon.count({ where }),
    ]);
  const totalUsage = usageAggregate._sum.usedCount ?? 0;

  const pagination = resolveAdminPagination(
    filteredTotal,
    PAGE_SIZE,
    requestedPage,
  );

  const coupons = await prisma.coupon.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: pagination.skip,
    take: PAGE_SIZE,
    select: {
      id: true,
      code: true,
      promoCode: true,
      type: true,
      value: true,
      scope: true,
      targetIds: true,
      validFrom: true,
      validUntil: true,
      maxUsage: true,
      usedCount: true,
      isActive: true,
    },
  });

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management"
        title="Kupon"
        description="Kelola kode diskon, nilai, dan masa berlakunya."
        actions={
          <Link
            href="/admin/kupon/tambah"
            className={cn(buttonVariants({ variant: "coral", size: "md" }))}
          >
            Tambah kupon
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total kupon"
          value={totalCoupons.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Kupon aktif"
          value={activeCoupons.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Total pemakaian"
          value={totalUsage.toLocaleString("id-ID")}
        />
      </div>

      <form
        method="get"
        action="/admin/kupon"
        className="mt-5 grid gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:grid-cols-2 lg:grid-cols-[1fr_180px_180px_auto] lg:items-end"
      >
        <Input
          label="Cari kode kupon"
          name="q"
          defaultValue={q}
          placeholder="Cari kode promo atau ID kupon..."
        />
        <Select
          label="Status"
          name="status"
          defaultValue={safeStatus}
          options={[
            { value: "all", label: "Semua status" },
            { value: "ACTIVE", label: "Aktif" },
            { value: "INACTIVE", label: "Nonaktif" },
            { value: "EXPIRED", label: "Kedaluwarsa" },
            { value: "USED_UP", label: "Habis" },
          ]}
        />
        <Select
          label="Jenis"
          name="type"
          defaultValue={safeType}
          options={[
            { value: "all", label: "Semua jenis" },
            { value: "PERCENT", label: "Persen" },
            { value: "NOMINAL", label: "Nominal" },
          ]}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Terapkan
          </Button>
          <Link
            href="/admin/kupon"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </Link>
        </div>
      </form>

      <div className="mt-5">
        {filteredTotal === 0 ? (
          hasActiveFilter ? (
            <AdminEmpty
              title="Tidak ada kupon yang cocok"
              description="Ubah kata kunci atau reset filter untuk melihat semua kupon."
              action={
                <Link
                  href="/admin/kupon"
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
              title="Belum ada kupon"
              description="Buat kode promo untuk memberikan potongan harga kepada siswa."
              action={
                <Link
                  href="/admin/kupon/tambah"
                  className={cn(buttonVariants({ variant: "coral", size: "md" }))}
                >
                  Tambah kupon
                </Link>
              }
            />
          )
        ) : (
          <AdminTable
            headers={[
              "Kode",
              "Jenis",
              "Nilai",
              "Cakupan",
              "Masa berlaku",
              "Pemakaian",
              "Status",
              "Aksi",
            ]}
          >
            {coupons.map((coupon) => {
              const statusInfo = couponStatus(coupon, now);
              const targetCount = Array.isArray(coupon.targetIds)
                ? coupon.targetIds.length
                : 0;
              const scopeLabel =
                coupon.scope === "ALL"
                  ? "Semua"
                  : coupon.scope === "SPECIFIC_COURSES"
                    ? `Kelas (${targetCount})`
                    : `Paket (${targetCount})`;
              const periodLabel =
                formatShortDateId(coupon.validFrom) ===
                formatShortDateId(coupon.validUntil)
                  ? formatShortDateId(coupon.validFrom)
                  : `${formatShortDateId(coupon.validFrom)} - ${formatShortDateId(coupon.validUntil)}`;
              return (
                <AdminTr key={coupon.id}>
                  <AdminTd>
                    <p className="font-semibold">{coupon.promoCode}</p>
                    <p className="text-xs text-muted">{coupon.code}</p>
                  </AdminTd>
                  <AdminTd>
                    {coupon.type === "PERCENT" ? "Persen" : "Nominal"}
                  </AdminTd>
                  <AdminTd className="whitespace-nowrap font-medium">
                    {coupon.type === "PERCENT"
                      ? `${coupon.value}%`
                      : formatRupiah(coupon.value)}
                  </AdminTd>
                  <AdminTd className="text-muted">{scopeLabel}</AdminTd>
                  <AdminTd className="whitespace-nowrap text-muted">
                    {periodLabel}
                  </AdminTd>
                  <AdminTd className="whitespace-nowrap">
                    {coupon.usedCount}/{coupon.maxUsage}
                  </AdminTd>
                  <AdminTd>
                    <Badge variant={statusInfo.variant}>
                      {statusInfo.label}
                    </Badge>
                  </AdminTd>
                  <AdminTd>
                    <Link
                      href={`/admin/kupon/${coupon.id}/edit`}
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
              );
            })}
          </AdminTable>
        )}
      </div>

      <AdminPagination
        page={pagination.page}
        pageSize={PAGE_SIZE}
        totalItems={filteredTotal}
        totalPages={pagination.totalPages}
        basePath="/admin/kupon"
        filters={{
          q: q || undefined,
          status: safeStatus === "all" ? undefined : safeStatus,
          type: safeType === "all" ? undefined : safeType,
        }}
        itemLabel="kupon"
      />
    </div>
  );
}
