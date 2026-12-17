"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Modal, type ButtonSize, type ButtonVariant } from "@/components/ui";

export interface AdminConfirmButtonProps {
  label: string;
  confirmTitle: string;
  confirmDescription?: string;
  confirmLabel: string;
  endpoint: string;
  method?: "POST" | "PATCH" | "PUT" | "DELETE";
  body?: Record<string, unknown>;
  successMessage: string;
  redirectTo?: string;
  variant?: ButtonVariant;
  confirmVariant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  disabled?: boolean;
}

export function AdminConfirmButton({
  label,
  confirmTitle,
  confirmDescription,
  confirmLabel,
  endpoint,
  method = "PATCH",
  body,
  successMessage,
  redirectTo,
  variant = "secondary",
  confirmVariant = "danger",
  size = "sm",
  className,
  disabled,
}: AdminConfirmButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleConfirm() {
    if (loading) {
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Permintaan gagal diproses");
      }
      toast.success(successMessage, {
        description: data?.message ?? undefined,
      });
      setOpen(false);
      if (redirectTo) {
        router.push(redirectTo);
      }
      router.refresh();
    } catch (error) {
      toast.error("Terjadi kesalahan", {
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
        variant={variant}
        size={size}
        className={className}
        disabled={disabled || loading}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <Modal
        open={open}
        onOpenChange={(nextOpen) => {
          if (!loading) {
            setOpen(nextOpen);
          }
        }}
        title={confirmTitle}
        description={confirmDescription}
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
              variant={confirmVariant}
              onClick={() => void handleConfirm()}
              disabled={loading}
            >
              {loading ? "Memproses..." : confirmLabel}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Pastikan tindakan ini sesuai dengan data yang sedang kamu tinjau.
        </p>
      </Modal>
    </>
  );
}
