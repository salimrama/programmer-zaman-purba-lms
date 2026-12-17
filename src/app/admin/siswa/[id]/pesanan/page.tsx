import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  StatusBadge,
} from "@/components/admin";
import { StudentSummaryCard } from "@/components/admin/StudentSummaryCard";
import { buttonVariants } from "@/components/ui";
import { cn, formatRupiah } from "@/lib/utils";
import { getStudentOverview } from "@/app/admin/siswa/_lib/student-data";
import { formatShortDateId } from "@/app/admin/_lib/format";

export const instant = false;

export default async function AdminStudentOrdersPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const overview = await getStudentOverview(id);
  if (!overview) {
    notFound();
  }
  const { student, orders } = overview;

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Siswa / Detail siswa / Pesanan"
        title="Pesanan siswa"
        description={`${student.name} · ${student.email} · ${orders.length} pesanan`}
        actions={
          <Link
            href={`/admin/siswa/${student.id}`}
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Kembali ke detail
          </Link>
        }
      />

      <StudentSummaryCard student={student} />

      <div className="mt-5">
        {orders.length === 0 ? (
          <AdminEmpty
            title="Belum ada pesanan"
            description="Siswa ini belum pernah membuat pesanan kelas atau paket."
          />
        ) : (
          <AdminTable
            headers={[
              "Invoice",
              "Produk",
              "Status",
              "Total",
              "Tanggal",
              "Aksi",
            ]}
          >
            {orders.map((order) => (
              <AdminTr key={order.id}>
                <AdminTd className="font-semibold">
                  {order.invoiceNumber}
                </AdminTd>
                <AdminTd>{order.productTitle}</AdminTd>
                <AdminTd>
                  <StatusBadge value={order.status} />
                </AdminTd>
                <AdminTd className="whitespace-nowrap font-medium">
                  {formatRupiah(order.totalAmount)}
                </AdminTd>
                <AdminTd className="whitespace-nowrap text-muted">
                  {formatShortDateId(order.createdAt)}
                </AdminTd>
                <AdminTd>
                  <Link
                    href={`/admin/pesanan/${encodeURIComponent(order.invoiceNumber)}`}
                    className="inline-flex min-h-11 items-center text-sm font-medium text-[#265c2b] underline underline-offset-4 hover:text-ink"
                  >
                    Lihat detail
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
