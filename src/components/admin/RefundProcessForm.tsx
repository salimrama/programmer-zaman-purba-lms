"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, Modal, Textarea } from "@/components/ui";
import { formatRupiah } from "@/lib/utils";

export interface RefundProcessFormProps {
  refundId: string;
  totalAmount: number;
  recommendedPercent: number;
  initialApprovedPercent: number | null;
  initialNote: string;
  status: "PENDING_REVIEW" | "PROCESSING";
}

type ActionType = "PROCESS" | "COMPLETE" | "REJECT";

export function RefundProcessForm({
  refundId,
  totalAmount,
  recommendedPercent,
  initialApprovedPercent,
  initialNote,
  status,
}: RefundProcessFormProps) {
  const router = useRouter();
  const [percent, setPercent] = useState(
    String(initialApprovedPercent ?? recommendedPercent),
  );
  const [note, setNote] = useState(initialNote);
  const [confirmAction, setConfirmAction] = useState<ActionType | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const numericPercent = Number(percent);
  const validPercent =
    Number.isInteger(numericPercent) &&
    numericPercent >= 0 &&
    numericPercent <= 100;
  const previewAmount = validPercent
    ? Math.round((totalAmount * numericPercent) / 100)
    : 0;

  function requestAction(action: ActionType) {
    setErrorMessage(null);
    if (action !== "REJECT") {
      if (!validPercent) {
        setErrorMessage("Persentase pengembalian harus bilangan bulat 0 sampai 100");
        return;
      }
    }
    if (action === "REJECT" && note.trim().length < 3) {
      setErrorMessage("Tuliskan alasan penolakan minimal 3 karakter");
      return;
    }
    setConfirmAction(action);
  }

  async function submitAction() {
    if (!confirmAction || loading) {
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const response = await fetch(
        `/api/admin/refunds/${encodeURIComponent(refundId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: confirmAction,
            approvedPercent: confirmAction === "REJECT" ? null : numericPercent,
            adminNote: note.trim(),
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal memproses refund");
      }
      toast.success("Refund diperbarui", {
        description: data?.message,
      });
      setConfirmAction(null);
      router.refresh();
    } catch (error) {
      toast.error("Gagal memproses refund", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setLoading(false);
    }
  }

  const confirmCopy: Record<
    ActionType,
    { title: string; description: string; confirmLabel: string; buttonVariant: "coral" | "danger" | "admin" }
  > = {
    PROCESS: {
      title: "Proses pengajuan refund?",
      description: `Refund akan ditandai sedang diproses dengan persentase ${validPercent ? numericPercent : 0}% (${formatRupiah(previewAmount)}).`,
      confirmLabel: "Proses refund",
      buttonVariant: "coral",
    },
    COMPLETE: {
      title: "Selesaikan refund?",
      description: `Dana yang dikembalikan ${formatRupiah(previewAmount)} (${validPercent ? numericPercent : 0}%). Akses seluruh kelas pada pesanan ini akan dicabut otomatis.`,
      confirmLabel: "Selesaikan refund",
      buttonVariant: "coral",
    },
    REJECT: {
      title: "Tolak pengajuan refund?",
      description: "Siswa akan menerima notifikasi penolakan beserta catatan admin.",
      confirmLabel: "Tolak refund",
      buttonVariant: "danger",
    },
  };

  const activeConfirm = confirmAction ? confirmCopy[confirmAction] : null;

  return (
    <div className="space-y-4">
      {status === "PENDING_REVIEW" && (
        <p className="rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-4 py-3 text-sm text-[#a6261e]">
          Pengajuan masih menunggu review. Tetapkan persentase pengembalian lalu
          proses refund atau tolak bila tidak memenuhi kebijakan.
        </p>
      )}

      <Input
        label="Persentase pengembalian (%)"
        type="number"
        min={0}
        max={100}
        step={1}
        value={percent}
        onChange={(event) => setPercent(event.target.value)}
        hint={`Rekomendasi sistem ${recommendedPercent}%. Nominal akhir ${formatRupiah(previewAmount)}.`}
        error={
          percent !== "" && !validPercent
            ? "Persentase harus bilangan bulat 0 sampai 100"
            : undefined
        }
      />

      <Textarea
        label="Catatan admin (opsional)"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Catatan kebijakan refund atau alasan penolakan"
        rows={3}
        maxLength={1000}
      />

      {errorMessage && (
        <p role="alert" className="text-xs text-[#a6261e]">
          {errorMessage}
        </p>
      )}

      <div className="flex flex-col gap-2">
        {status === "PENDING_REVIEW" ? (
          <Button variant="coral" onClick={() => requestAction("PROCESS")}>
            Proses refund
          </Button>
        ) : (
          <Button variant="coral" onClick={() => requestAction("COMPLETE")}>
            Selesaikan refund
          </Button>
        )}
        <Button
          variant="secondary"
          className="border-[#a6261e] text-[#a6261e] hover:border-[#a6261e]"
          onClick={() => requestAction("REJECT")}
        >
          Tolak refund
        </Button>
      </div>

      <Modal
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open && !loading) {
            setConfirmAction(null);
          }
        }}
        title={activeConfirm?.title ?? ""}
        description={activeConfirm?.description}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmAction(null)}
              disabled={loading}
            >
              Batal
            </Button>
            <Button
              variant={activeConfirm?.buttonVariant ?? "coral"}
              onClick={() => void submitAction()}
              disabled={loading}
            >
              {loading
                ? "Memproses..."
                : (activeConfirm?.confirmLabel ?? "Lanjutkan")}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Tindakan ini akan tercatat di audit log dan mengirim notifikasi ke
          siswa.
        </p>
      </Modal>
    </div>
  );
}
