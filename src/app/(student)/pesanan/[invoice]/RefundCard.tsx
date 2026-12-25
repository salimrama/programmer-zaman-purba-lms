"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Textarea";
import {
  formatDateShortId,
  getRefundStatusMeta,
} from "@/lib/payment/order-utils";
import { formatRupiah } from "@/lib/utils";

export interface RefundEligibilityView {
  eligible: boolean;
  reason: string | null;
  deadline: string | null;
  hoursRemaining: number | null;
}

export interface RefundRecordView {
  id: string;
  status: string;
  reason: string;
  studentBankInfo: string;
  progressAtRequest: number;
  recommendedPercent: number;
  approvedPercent: number | null;
  refundedAmount: number | null;
  adminNote: string | null;
  createdAt: string;
}

interface RefundCardProps {
  invoiceNumber: string;
  totalAmount: number;
  eligibility: RefundEligibilityView;
  initialRefund: RefundRecordView | null;
}

interface RefundResponse {
  error?: string;
  status?: string;
  refund?: {
    id?: string;
    status?: string;
    reason?: string;
    studentBankInfo?: string;
    progressAtRequest?: number;
    recommendedPercent?: number;
    approvedPercent?: number | null;
    refundedAmount?: number | null;
    adminNote?: string | null;
    createdAt?: string;
  };
}

function formatProgress(value: number) {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value);
}

export function RefundCard({
  invoiceNumber,
  totalAmount,
  eligibility,
  initialRefund,
}: RefundCardProps) {
  const router = useRouter();
  const [refund, setRefund] = useState<RefundRecordView | null>(initialRefund);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [bankInfo, setBankInfo] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);
  const [bankInfoError, setBankInfoError] = useState<string | undefined>(
    undefined,
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedReason = reason.trim();
    const trimmedBank = bankInfo.trim();
    let hasError = false;

    if (!trimmedReason) {
      setReasonError("Alasan pengajuan refund wajib diisi.");
      hasError = true;
    } else {
      setReasonError(undefined);
    }

    if (!trimmedBank) {
      setBankInfoError("Informasi rekening bank wajib diisi.");
      hasError = true;
    } else {
      setBankInfoError(undefined);
    }

    if (hasError) {
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(invoiceNumber)}/refund`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: trimmedReason,
            studentBankInfo: trimmedBank,
          }),
        },
      );
      const payload = (await response
        .json()
        .catch(() => null)) as RefundResponse | null;

      if (!response.ok || !payload?.refund) {
        setSubmitError(
          payload?.error ?? "Pengajuan refund gagal dikirim. Silakan coba lagi.",
        );
        return;
      }

      setRefund({
        id: payload.refund.id ?? `refund-${Date.now()}`,
        status: payload.refund.status ?? "PENDING_REVIEW",
        reason: payload.refund.reason ?? trimmedReason,
        studentBankInfo: payload.refund.studentBankInfo ?? trimmedBank,
        progressAtRequest: payload.refund.progressAtRequest ?? 0,
        recommendedPercent: payload.refund.recommendedPercent ?? 0,
        approvedPercent: payload.refund.approvedPercent ?? null,
        refundedAmount: payload.refund.refundedAmount ?? null,
        adminNote: payload.refund.adminNote ?? null,
        createdAt: payload.refund.createdAt ?? new Date().toISOString(),
      });
      setOpen(false);
      setReason("");
      setBankInfo("");
      toast.success("Pengajuan refund terkirim", {
        description: "Tim admin akan meninjau pengajuanmu.",
      });
      router.refresh();
    } catch {
      setSubmitError(
        "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const refundMeta = refund ? getRefundStatusMeta(refund.status) : null;
  const showApproval =
    refund?.status === "COMPLETED" || refund?.status === "PROCESSING";

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Refund
        </h2>
        {!refund && eligibility.eligible && eligibility.hoursRemaining ? (
          <Badge variant="warning" className="whitespace-nowrap">
            Sisa {eligibility.hoursRemaining} jam
          </Badge>
        ) : null}
      </div>

      {refund && refundMeta ? (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted">Status refund</span>
            <Badge variant={refundMeta.badgeVariant}>{refundMeta.label}</Badge>
          </div>

          <dl className="space-y-1.5 border-t border-subtle pt-3 text-xs">
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted">Diajukan</dt>
              <dd className="text-right font-medium text-ink">
                {formatDateShortId(refund.createdAt)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted">Progres saat diajukan</dt>
              <dd className="text-right font-medium text-ink">
                {formatProgress(refund.progressAtRequest)}%
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted">Rekomendasi sistem</dt>
              <dd className="text-right font-medium text-ink">
                {refund.recommendedPercent}%
              </dd>
            </div>
            {showApproval && refund.approvedPercent !== null && (
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">Disetujui admin</dt>
                <dd className="text-right font-medium text-ink">
                  {refund.approvedPercent}%
                </dd>
              </div>
            )}
            {showApproval && refund.refundedAmount !== null && (
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">Nominal refund</dt>
                <dd className="text-right font-medium text-ink">
                  {formatRupiah(refund.refundedAmount)}
                </dd>
              </div>
            )}
            <div className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-muted">Rekening tujuan</dt>
              <dd className="min-w-0 break-words text-right font-medium text-ink">
                {refund.studentBankInfo}
              </dd>
            </div>
          </dl>

          {refund.adminNote && (
            <p className="rounded-xl border border-subtle bg-cream p-3 text-xs leading-relaxed text-muted">
              Catatan admin: {refund.adminNote}
            </p>
          )}

          <p className="text-xs leading-relaxed text-muted">
            {refund.status === "PENDING_REVIEW"
              ? "Pengajuan sedang menunggu review admin. Kamu akan menerima notifikasi saat status refund berubah."
              : refund.status === "PROCESSING"
                ? "Admin sedang memproses pengembalian dana ke rekening tujuan."
                : refund.status === "COMPLETED"
                  ? "Pengembalian dana sudah selesai diproses dan akses kelas telah dicabut."
                  : "Pengajuan refund ini ditolak admin."}
          </p>

          <Link
            href="/kebijakan-refund"
            className="inline-flex min-h-11 items-center text-xs font-semibold text-ink underline underline-offset-2"
          >
            Kebijakan refund
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {eligibility.eligible
              ? "Pengajuan refund bisa dilakukan maksimal 1×24 jam setelah pembayaran diverifikasi. Rekomendasi persentase pengembalian dihitung dari progres belajar."
              : (eligibility.reason ??
                "Refund belum dapat diajukan untuk pesanan ini.")}
          </p>

          {eligibility.deadline && (
            <dl className="mt-4 space-y-2 border-t border-subtle pt-4 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">Batas pengajuan</dt>
                <dd className="text-right font-medium text-ink">
                  {formatDateShortId(eligibility.deadline)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">Total pesanan</dt>
                <dd className="text-right font-medium text-ink">
                  {formatRupiah(totalAmount)}
                </dd>
              </div>
            </dl>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="dark"
              size="sm"
              className="px-5"
              disabled={!eligibility.eligible}
              onClick={() => {
                setSubmitError(null);
                setOpen(true);
              }}
            >
              Ajukan refund
            </Button>
            <Link
              href="/kebijakan-refund"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-ink underline underline-offset-2"
            >
              Kebijakan refund
            </Link>
          </div>
        </>
      )}

      <Modal
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            setSubmitError(null);
          }
        }}
        title="Ajukan refund"
        description="Isi alasan dan rekening tujuan pengembalian dana."
      >
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="space-y-4"
          noValidate
        >
          <div className="rounded-xl border border-subtle bg-cream p-3 text-xs leading-relaxed text-muted">
            Rekomendasi pengembalian dihitung dari progres belajar saat
            pengajuan: progres 0% mendapat rekomendasi 100%, progres 1% sampai
            20% mendapat 50%, dan di atas 20% mendapat 0%. Keputusan akhir
            tetap ditinjau admin.
          </div>

          <Textarea
            id="refund-reason"
            label="Alasan pengajuan"
            required
            rows={4}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (reasonError) {
                setReasonError(undefined);
              }
            }}
            error={reasonError}
            placeholder="Ceritakan alasan kamu mengajukan refund."
            maxLength={1000}
          />

          <Input
            id="refund-bank"
            label="Informasi rekening bank"
            required
            value={bankInfo}
            onChange={(event) => {
              setBankInfo(event.target.value);
              if (bankInfoError) {
                setBankInfoError(undefined);
              }
            }}
            error={bankInfoError}
            hint="Tulis nama bank, nomor rekening, dan nama pemilik rekening."
            placeholder="Contoh: BCA 1234567890 a.n. Nama Pemilik"
            maxLength={300}
          />

          {submitError && (
            <p
              role="alert"
              className="rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-3.5 py-2.5 text-sm text-[#a6261e]"
            >
              {submitError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-3 pt-1">
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => setOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={submitting}
            >
              {submitting ? "Mengirim pengajuan..." : "Kirim pengajuan refund"}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
