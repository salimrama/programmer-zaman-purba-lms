import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AdminEmpty,
  AdminPageHeader,
  KpiCard,
  RefundProcessForm,
  StatusBadge,
} from "@/components/admin";
import { buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { cn, formatRupiah } from "@/lib/utils";
import {
  calculateRecommendedRefundPercent,
  formatDateTimeId,
  formatShortDateId,
  parseTimeline,
} from "@/app/admin/_lib/format";

export const instant = false;

export default async function AdminRefundDetailPage({
  params,
}: {
  params: Promise<{ invoice: string }>;
}) {
  await connection();
  const { invoice } = await params;
  const order = await prisma.order.findUnique({
    where: { invoiceNumber: decodeURIComponent(invoice) },
    include: {
      user: { select: { name: true, email: true } },
      course: { select: { title: true } },
      package: { select: { title: true } },
      bankAccount: true,
      refundRequest: {
        include: {
          processedBy: { select: { name: true } },
        },
      },
      enrollments: {
        include: {
          course: { select: { id: true, title: true } },
          materialProgresses: {
            where: { isCompleted: true },
            select: { id: true },
          },
        },
      },
    },
  });

  if (!order) {
    notFound();
  }

  const refund = order.refundRequest;
  const productLabel =
    order.course?.title ?? order.package?.title ?? "Produk tidak tersedia";

  if (!refund) {
    return (
      <div>
        <AdminPageHeader
          eyebrow="Overview / Pesanan / Refund / Detail"
          title="Detail refund"
          description={`${order.invoiceNumber} · ${order.user.name}`}
        />
        <AdminEmpty
          title="Belum ada pengajuan refund"
          description="Pesanan ini belum memiliki permintaan pengembalian dana dari siswa."
          action={
            <Link
              href={`/admin/pesanan/${encodeURIComponent(order.invoiceNumber)}`}
              className={cn(
                buttonVariants({ variant: "secondary", size: "sm" }),
              )}
            >
              Kembali ke detail pesanan
            </Link>
          }
        />
      </div>
    );
  }

  const enrollmentRows = await Promise.all(
    order.enrollments.map(async (enrollment) => {
      const totalMaterials = await prisma.material.count({
        where: { chapter: { courseId: enrollment.courseId } },
      });
      return {
        id: enrollment.id,
        courseTitle: enrollment.course.title,
        status: enrollment.status,
        progressPercent: enrollment.progressPercent,
        completedMaterials: enrollment.materialProgresses.length,
        totalMaterials,
      };
    }),
  );

  const averageProgress =
    enrollmentRows.length > 0
      ? Math.round(
          enrollmentRows.reduce((sum, row) => sum + row.progressPercent, 0) /
            enrollmentRows.length,
        )
      : Math.round(refund.progressAtRequest);
  const computedRecommendation =
    calculateRecommendedRefundPercent(refund.progressAtRequest);

  const timelineEntries = parseTimeline(order.timelineLogs);
  if (timelineEntries.length === 0) {
    timelineEntries.push({
      event: "Pesanan dibuat",
      timestamp: order.createdAt.toISOString(),
    });
    if (order.verifiedAt) {
      timelineEntries.push({
        event: "Pembayaran disetujui",
        timestamp: order.verifiedAt.toISOString(),
      });
    }
    timelineEntries.push({
      event: "Refund diajukan",
      timestamp: refund.createdAt.toISOString(),
    });
  }
  if (refund.processedAt) {
    timelineEntries.push({
      event:
        refund.status === "COMPLETED"
          ? "Refund selesai"
          : refund.status === "REJECTED"
            ? "Refund ditolak"
            : "Refund diproses",
      timestamp: refund.processedAt.toISOString(),
      ...(refund.adminNote ? { note: refund.adminNote } : {}),
    });
  }
  timelineEntries.sort(
    (a, b) =>
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  const canProcess =
    refund.status === "PENDING_REVIEW" || refund.status === "PROCESSING";
  const showApproval =
    refund.status === "COMPLETED" || refund.status === "PROCESSING";

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Overview / Pesanan / Refund / Detail"
        title="Detail refund"
        description={`${order.invoiceNumber} · ${formatShortDateId(refund.createdAt)} · ${order.user.name}`}
        actions={<StatusBadge value={refund.status} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label="Total pembayaran"
          value={formatRupiah(order.totalAmount)}
          highlight
        />
        <KpiCard label="Metode" value="Transfer bank" />
        <KpiCard label="Produk" value={productLabel} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-subtle bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Informasi permintaan refund
            </h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Invoice
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {order.invoiceNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Siswa
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {order.user.name}
                  <span className="block text-muted">{order.user.email}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Tanggal pengajuan
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {formatDateTimeId(refund.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Status pesanan
                </dt>
                <dd className="mt-1">
                  <StatusBadge value={order.status} />
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Alasan refund
                </dt>
                <dd className="mt-1 text-ink">{refund.reason}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Rekening tujuan pengembalian
                </dt>
                <dd className="mt-1 break-words rounded-xl border border-subtle bg-cream px-3.5 py-2.5 text-ink">
                  {refund.studentBankInfo}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-subtle bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                  Progres belajar siswa
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Progres saat refund diajukan {refund.progressAtRequest}% ·
                  Rata-rata progres saat ini {averageProgress}%
                </p>
              </div>
              <div className="rounded-xl border-[1.5px] border-ink bg-lime px-4 py-2 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-ink">
                  Rekomendasi sistem
                </p>
                <p className="font-serif text-2xl font-semibold text-ink">
                  {refund.recommendedPercent}%
                </p>
                {computedRecommendation !== refund.recommendedPercent && (
                  <p className="text-[10px] text-ink">
                    Hitung ulang: {computedRecommendation}%
                  </p>
                )}
              </div>
            </div>

            <ul className="mt-4 grid gap-2 text-xs text-muted sm:grid-cols-3">
              <li className="rounded-lg bg-cream px-3 py-2">
                Progres 0%: rekomendasi 100%
              </li>
              <li className="rounded-lg bg-cream px-3 py-2">
                Progres 1% sampai 20%: rekomendasi 50%
              </li>
              <li className="rounded-lg bg-cream px-3 py-2">
                Progres di atas 20%: rekomendasi 0%
              </li>
            </ul>

            {enrollmentRows.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-subtle px-4 py-6 text-center text-sm text-muted">
                Belum ada data enrollment yang terhubung dengan pesanan ini.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {enrollmentRows.map((row) => (
                  <li
                    key={row.id}
                    className="rounded-xl border border-subtle bg-cream p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-ink">
                        {row.courseTitle}
                      </p>
                      <StatusBadge value={row.status} />
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div
                        className="h-2 flex-1 overflow-hidden rounded-full bg-sand"
                        role="progressbar"
                        aria-label={`Progres ${row.courseTitle}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={row.progressPercent}
                      >
                        <div
                          className="h-full rounded-full bg-olive"
                          style={{ width: `${Math.min(Math.max(row.progressPercent, 0), 100)}%` }}
                        />
                      </div>
                      <span className="shrink-0 text-xs font-medium text-ink">
                        {row.completedMaterials}/{row.totalMaterials} materi
                        ({row.progressPercent}%)
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-subtle bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Riwayat status
            </h2>
            <ol className="mt-4 space-y-4">
              {timelineEntries.map((entry, index) => (
                <li key={`${entry.timestamp}-${index}`} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-olive"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">
                      {entry.event}
                    </p>
                    <p className="text-xs text-muted">
                      {formatDateTimeId(entry.timestamp)}
                    </p>
                    {entry.note && (
                      <p className="mt-1 text-xs text-muted">{entry.note}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border border-subtle bg-surface p-5">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Keputusan refund
            </h2>
            {canProcess ? (
              <div className="mt-4">
                <RefundProcessForm
                  refundId={refund.id}
                  totalAmount={order.totalAmount}
                  recommendedPercent={refund.recommendedPercent}
                  initialApprovedPercent={refund.approvedPercent}
                  initialNote={refund.adminNote ?? ""}
                  status={
                    refund.status === "PROCESSING"
                      ? "PROCESSING"
                      : "PENDING_REVIEW"
                  }
                />
              </div>
            ) : (
              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="text-xs text-muted">Status akhir</dt>
                  <dd className="mt-1">
                    <StatusBadge value={refund.status} />
                  </dd>
                </div>
                {showApproval ? (
                  <>
                    <div>
                      <dt className="text-xs text-muted">Persentase disetujui</dt>
                      <dd className="mt-1 font-medium text-ink">
                        {refund.approvedPercent !== null
                          ? `${refund.approvedPercent}%`
                          : "Belum ditetapkan"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Nominal refund</dt>
                      <dd className="mt-1 font-medium text-ink">
                        {refund.refundedAmount !== null
                          ? formatRupiah(refund.refundedAmount)
                          : "Belum dihitung"}
                      </dd>
                    </div>
                  </>
                ) : (
                  <div>
                    <dt className="text-xs text-muted">Pengembalian dana</dt>
                    <dd className="mt-1 font-medium text-ink">
                      Tidak ada pengembalian dana karena pengajuan ditolak
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted">Catatan admin</dt>
                  <dd className="mt-1 text-ink">
                    {refund.adminNote || "Tidak ada catatan"}
                  </dd>
                </div>
                {refund.processedAt && (
                  <div>
                    <dt className="text-xs text-muted">Diproses</dt>
                    <dd className="mt-1 text-ink">
                      {formatDateTimeId(refund.processedAt)}
                      {refund.processedBy
                        ? ` oleh ${refund.processedBy.name}`
                        : ""}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </section>

          <Link
            href={`/admin/pesanan/${encodeURIComponent(order.invoiceNumber)}`}
            className={cn(
              buttonVariants({ variant: "secondary", size: "sm" }),
              "w-full",
            )}
          >
            Kembali ke detail pesanan
          </Link>
        </div>
      </div>
    </div>
  );
}
