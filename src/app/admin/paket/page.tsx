import { connection } from "next/server";
import Link from "next/link";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
  StatusBadge,
} from "@/components/admin";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn, formatRupiah } from "@/lib/utils";
import {
  AdminPagination,
  parseAdminPageParam,
  resolveAdminPagination,
} from "@/app/admin/_lib/pagination";

export const instant = false;

const PAGE_SIZE = 10;

const PACKAGE_BUYER_STATUSES = [
  "APPROVED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUND_REJECTED",
] as const;

export default async function AdminPackagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const requestedPage = parseAdminPageParam(params.page);

  const [totalPackages, activePackages, totalCourseMemberships] =
    await Promise.all([
      prisma.bundlePackage.count(),
      prisma.bundlePackage.count({ where: { status: "PUBLISHED" } }),
      prisma.packageCourse.count(),
    ]);

  const pagination = resolveAdminPagination(
    totalPackages,
    PAGE_SIZE,
    requestedPage,
  );

  const packages = await prisma.bundlePackage.findMany({
    orderBy: { createdAt: "desc" },
    skip: pagination.skip,
    take: PAGE_SIZE,
    select: {
      id: true,
      code: true,
      slug: true,
      title: true,
      finalPrice: true,
      status: true,
      _count: { select: { packageCourses: true } },
    },
  });

  const packageIds = packages.map((bundle) => bundle.id);
  const buyerGroups =
    packageIds.length > 0
      ? await prisma.order.groupBy({
          by: ["packageId", "userId"],
          where: {
            packageId: { in: packageIds },
            status: { in: [...PACKAGE_BUYER_STATUSES] },
          },
          _count: { _all: true },
        })
      : [];
  const buyerCountByPackage = new Map<string, number>();
  for (const group of buyerGroups) {
    if (!group.packageId) {
      continue;
    }
    buyerCountByPackage.set(
      group.packageId,
      (buyerCountByPackage.get(group.packageId) ?? 0) + 1,
    );
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview"
        title="Paket"
        description="Kelola paket bundel kelas dan harganya."
        actions={
          <Link
            href="/admin/paket/tambah"
            className={cn(buttonVariants({ variant: "coral", size: "md" }))}
          >
            Tambah paket
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total paket"
          value={totalPackages.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard
          label="Paket aktif"
          value={activePackages.toLocaleString("id-ID")}
        />
        <KpiCard
          label="Total kelas"
          value={totalCourseMemberships.toLocaleString("id-ID")}
        />
      </div>

      <div className="mt-5">
        {totalPackages === 0 ? (
          <AdminEmpty
            title="Belum ada paket"
            description="Buat paket bundel dari beberapa kelas dengan harga khusus."
            action={
              <Link
                href="/admin/paket/tambah"
                className={cn(buttonVariants({ variant: "coral", size: "md" }))}
              >
                Tambah paket
              </Link>
            }
          />
        ) : (
          <AdminTable
            headers={[
              "Nama paket",
              "Harga",
              "Kelas",
              "Siswa",
              "Status",
              "Aksi",
            ]}
          >
            {packages.map((bundle) => {
              const buyerCount = buyerCountByPackage.get(bundle.id) ?? 0;
              return (
                <AdminTr key={bundle.id}>
                  <AdminTd>
                    <p className="font-medium">{bundle.title}</p>
                    <p className="text-xs text-muted">{bundle.code}</p>
                  </AdminTd>
                  <AdminTd className="whitespace-nowrap font-medium">
                    {formatRupiah(bundle.finalPrice)}
                  </AdminTd>
                  <AdminTd>{bundle._count.packageCourses} kelas</AdminTd>
                  <AdminTd>{buyerCount.toLocaleString("id-ID")}</AdminTd>
                  <AdminTd>
                    <StatusBadge value={bundle.status} />
                  </AdminTd>
                  <AdminTd>
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/admin/paket/${bundle.id}/edit`}
                        className={buttonVariants({
                          variant: "surfaceAdmin",
                          size: "sm",
                          className: "whitespace-nowrap",
                        })}
                      >
                        Edit paket
                      </Link>
                      <Link
                        href={`/paket/${bundle.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
                      >
                        Lihat
                      </Link>
                    </div>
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
        totalItems={totalPackages}
        totalPages={pagination.totalPages}
        basePath="/admin/paket"
        itemLabel="paket"
      />
    </div>
  );
}
