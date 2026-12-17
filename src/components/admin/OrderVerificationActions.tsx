"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Modal, Textarea } from "@/components/ui";

export interface OrderApproveButtonProps {
  invoice: string;
}

export function OrderApproveButton({ invoice }: OrderApproveButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleApprove() {
    if (loading) {
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(invoice)}/approve`,
        { method: "POST" },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menyetujui pembayaran");
      }
      toast.success("Pembayaran disetujui", {
        description: data?.message,
      });
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error("Gagal menyetujui pembayaran", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        variant="coral"
        className="w-full"
        onClick={() => setOpen(true)}
      >
        Setujui pembayaran
      </Button>
      <Modal
        open={open}
        onOpenChange={(next) => {
          if (!loading) {
            setOpen(next);
          }
        }}
        title="Setujui pembayaran?"
        description={`Pesanan ${invoice} akan dianggap lunas dan akses kelas siswa langsung aktif.`}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Batal
            </Button>
            <Button
              variant="coral"
              onClick={() => void handleApprove()}
              disabled={loading}
            >
              {loading ? "Memproses..." : "Setujui pembayaran"}
            </Button>
          </>
        }
      >
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Enrollment kelas atau paket diaktifkan untuk siswa.</li>
          <li>Kuota kupon bertambah bila pesanan memakai kupon.</li>
          <li>Notifikasi dan email akses kelas dikirim ke siswa.</li>
        </ul>
      </Modal>
    </>
  );
}

export interface OrderRejectButtonProps {
  invoice: string;
}

export function OrderRejectButton({ invoice }: OrderRejectButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleReject() {
    if (loading) {
      return;
    }
    if (reason.trim().length < 3) {
      setError("Alasan penolakan minimal 3 karakter");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(invoice)}/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reason.trim() }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menolak pembayaran");
      }
      toast.success("Pembayaran ditolak", {
        description: data?.message,
      });
      setOpen(false);
      setReason("");
      router.refresh();
    } catch (err) {
      toast.error("Gagal menolak pembayaran", {
        description:
          err instanceof Error ? err.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        className="w-full border-[#a6261e] text-[#a6261e] hover:border-[#a6261e]"
        onClick={() => setOpen(true)}
      >
        Tolak pembayaran
      </Button>
      <Modal
        open={open}
        onOpenChange={(next) => {
          if (!loading) {
            setOpen(next);
          }
        }}
        title="Tolak pembayaran"
        description={`Siswa akan menerima notifikasi alasan penolakan untuk pesanan ${invoice}.`}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={() => void handleReject()}
              disabled={loading}
            >
              {loading ? "Memproses..." : "Tolak pembayaran"}
            </Button>
          </>
        }
      >
        <Textarea
          label="Alasan penolakan"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Contoh: Nominal transfer tidak sesuai dengan total tagihan"
          error={error ?? undefined}
          required
          maxLength={500}
        />
      </Modal>
    </>
  );
}
