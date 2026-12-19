"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, ExternalLink, Mail, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Modal, buttonVariants } from "@/components/ui";
import { copyToClipboard } from "@/lib/payment/clipboard";
import { cn } from "@/lib/utils";

export interface ContactMessageDetailData {
  id: string;
  userId: string | null;
  senderName: string;
  senderEmail: string;
  category: string;
  message: string;
  isResolved: boolean;
  createdAtLabel: string;
}

export interface ContactMessageDetailProps {
  message: ContactMessageDetailData;
  canDelete?: boolean;
}

export function ContactMessageDetail({
  message,
  canDelete = false,
}: ContactMessageDetailProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [resolved, setResolved] = useState(message.isResolved);
  const [updating, setUpdating] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const safeEmail = message.senderEmail.replace(/[\r\n]/g, "").trim();
  const mailtoHref = `mailto:${safeEmail}?subject=${encodeURIComponent(
    `Balasan pesan kontak: ${message.category} - Programmer Zaman Purba`,
  )}`;
  const isStudent = Boolean(message.userId);

  async function handleCopyEmail() {
    try {
      await copyToClipboard(safeEmail);
      toast.success("Email disalin", { description: safeEmail });
    } catch {
      toast.error("Gagal menyalin email", {
        description: "Salin email secara manual dari detail pesan.",
      });
    }
  }

  async function handleToggleResolved() {
    if (updating) {
      return;
    }
    const nextResolved = !resolved;
    setUpdating(true);
    try {
      const response = await fetch(
        `/api/admin/support-messages/${encodeURIComponent(message.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isResolved: nextResolved }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string; isResolved?: boolean }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal memperbarui status pesan");
      }
      const updatedStatus =
        typeof data?.isResolved === "boolean"
          ? data.isResolved
          : nextResolved;
      setResolved(updatedStatus);
      toast.success(
        updatedStatus ? "Pesan ditandai selesai" : "Pesan dibuka kembali",
        { description: data?.message },
      );
      router.refresh();
    } catch (error) {
      toast.error("Gagal memperbarui status pesan", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setUpdating(false);
    }
  }

  async function handleDelete() {
    if (deleting) {
      return;
    }
    setDeleting(true);
    try {
      const response = await fetch(
        `/api/admin/support-messages/${encodeURIComponent(message.id)}`,
        { method: "DELETE" },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menghapus pesan kontak");
      }
      toast.success("Pesan kontak dihapus", { description: data?.message });
      setDeleteOpen(false);
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error("Gagal menghapus pesan kontak", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Button
        variant="surfaceAdmin"
        size="sm"
        onClick={() => setOpen(true)}
        className="whitespace-nowrap"
      >
        Lihat detail
      </Button>

      <Modal
        open={open}
        onOpenChange={(nextOpen) => {
          if (!updating) {
            setOpen(nextOpen);
          }
        }}
        title="Detail pesan"
        description={`Dikirim pada ${message.createdAtLabel}`}
        className="max-w-2xl"
        footer={
          <>
            {canDelete ? (
              <Button
                variant="secondary"
                size="sm"
                className="border-[#a6261e] text-[#a6261e] hover:border-[#a6261e]"
                onClick={() => {
                  setOpen(false);
                  setDeleteOpen(true);
                }}
                disabled={updating}
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                Hapus pesan
              </Button>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={updating}
            >
              Tutup
            </Button>
            <Button
              variant={resolved ? "secondary" : "admin"}
              size="sm"
              onClick={() => void handleToggleResolved()}
              disabled={updating}
            >
              {updating
                ? "Memproses..."
                : resolved
                  ? "Buka kembali"
                  : "Tandai selesai"}
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-serif text-lg font-semibold tracking-tight text-ink">
            {message.senderName}
          </h3>
          <Badge variant={isStudent ? "success" : "neutral"}>
            {isStudent ? "Siswa" : "Tamu"}
          </Badge>
          <Badge variant={resolved ? "neutral" : "warning"}>
            {resolved ? "Selesai" : "Belum selesai"}
          </Badge>
        </div>

        <dl className="mt-4 grid gap-3 rounded-xl border border-subtle bg-cream p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Pengirim
            </dt>
            <dd className="mt-1 font-medium text-ink">{message.senderName}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Email
            </dt>
            <dd className="mt-1 break-all font-medium text-ink">
              {message.senderEmail}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Kategori
            </dt>
            <dd className="mt-1">
              <span className="inline-flex rounded-lg bg-sand px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                {message.category}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Waktu kirim
            </dt>
            <dd className="mt-1 font-medium text-ink">
              {message.createdAtLabel}
            </dd>
          </div>
          {message.userId ? (
            <div className="sm:col-span-2">
              <Link
                href={`/admin/siswa/${encodeURIComponent(message.userId)}`}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink underline underline-offset-4 hover:text-ink"
              >
                Lihat profil siswa
                <ExternalLink aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          ) : null}
        </dl>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleCopyEmail()}
          >
            <Copy aria-hidden="true" className="h-4 w-4" />
            Salin email
          </Button>
          <a
            href={mailtoHref}
            className={cn(buttonVariants({ variant: "admin", size: "sm" }))}
          >
            <Mail aria-hidden="true" className="h-4 w-4" />
            Balas via email
          </a>
        </div>

        <div className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Isi pesan
          </p>
          <div className="mt-2 whitespace-pre-wrap break-words rounded-xl border border-ink bg-surface p-4 text-sm leading-relaxed text-ink">
            {message.message}
          </div>
        </div>
      </Modal>

      {canDelete ? (
        <Modal
          open={deleteOpen}
          onOpenChange={(nextOpen) => {
            if (!deleting) {
              setDeleteOpen(nextOpen);
            }
          }}
          title="Hapus pesan kontak?"
          description={`Pesan dari ${message.senderName} (${message.senderEmail}) akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
          footer={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDeleteOpen(false)}
                disabled={deleting}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => void handleDelete()}
                disabled={deleting}
              >
                {deleting ? "Menghapus..." : "Hapus pesan"}
              </Button>
            </>
          }
        >
          <p className="text-sm text-muted">
            Tindakan ini akan tercatat di audit log.
          </p>
        </Modal>
      ) : null}
    </>
  );
}
