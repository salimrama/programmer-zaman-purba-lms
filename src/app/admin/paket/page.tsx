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

export const instant = false;

export default async function AdminPackagesPage() {
  await connection();
  const [packages, totalPackages, activePackages, totalCourseMemberships] =
    await Promise.all([
      prisma.bundlePackage.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          code: true,
          slug: true,
          title: true,
          finalPrice: true,
          status: true,
          _count: { select: { packageCourses: true } },
          orders: {
            where: {
              status: {
                in: [
                  "APPROVED",
                  "REFUND_REQUESTED",
                  "REFUND_PROCESSING",
                  "REFUND_REJECTED",
                ],
              },
            },
            select: { userId: true },
          },
        },
      }),
      prisma.bundlePackage.count(),
      prisma.bundlePackage.count({ where: { status: "PUBLISHED" } }),
      prisma.packageCourse.count(),
    ]);

  return (
    <div>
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
        {packages.length === 0 ? (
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
              const buyerCount = new Set(
                bundle.orders.map((order) => order.userId),
              ).size;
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
                        className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border-[1.5px] border-ink bg-surface px-4 text-xs font-medium shadow-[2px_2px_0px_#182218] transition-all hover:bg-sand active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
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
    </div>
  );
}
