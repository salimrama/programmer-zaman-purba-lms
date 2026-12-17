"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  FileImage,
  Info,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import {
  buildFileUrl,
  formatDateTimeId,
  formatFileSize,
} from "@/lib/payment/order-utils";
import { formatRupiah } from "@/lib/utils";
import { PaymentConfirmation } from "./PaymentConfirmation";
import { PaymentNota } from "./PaymentNota";
import { TransferAccountCard } from "./TransferAccountCard";
import type { PaymentViewData } from "./types";

const MAX_PROOF_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_PROOF_EXTENSIONS = ["jpg", "jpeg", "png"];

interface PaymentClientProps {
  mode: "pay" | "reupload";
  payment: PaymentViewData;
}

interface ProofUploadResponse {
  error?: string;
  status?: string;
  proof?: {
    path?: string | null;
    name?: string | null;
    size?: number | null;
    transferredAt?: string | null;
  };
}

interface CancelOrderResponse {
  error?: string;
}

function validateProofFile(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_PROOF_EXTENSIONS.includes(extension)) {
    return "Format file tidak didukung. Gunakan JPG atau PNG.";
  }
  if (file.size <= 0) {
    return "Berkas bukti transfer kosong. Pilih foto lain.";
  }
  if (file.size > MAX_PROOF_SIZE_BYTES) {
    return "Ukuran file maksimal 2 MB.";
  }
  return null;
}

export function PaymentClient({ mode, payment }: PaymentClientProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(() =>
    mode === "reupload" ? buildFileUrl(payment.paymentProofPath) : null,
  );
  const [previewName, setPreviewName] = useState<string | null>(() =>
    mode === "reupload" ? payment.paymentProofName : null,
  );
  const [previewSize, setPreviewSize] = useState<number | null>(() =>
    mode === "reupload" ? payment.paymentProofSize : null,
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<PaymentViewData | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  function openFilePicker() {
    if (!inputRef.current) {
      return;
    }
    inputRef.current.value = "";
    inputRef.current.click();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const validationError = validateProofFile(file);
    if (validationError) {
      setFileError(validationError);
      event.target.value = "";
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    const objectUrl = URL.createObjectURL(file);
    objectUrlRef.current = objectUrl;
    setSelectedFile(file);
    setPreviewSrc(objectUrl);
    setPreviewName(file.name);
    setPreviewSize(file.size);
    setFileError(null);
    setSubmitError(null);
  }

  function handleRemoveFile() {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setSelectedFile(null);
    setPreviewSrc(null);
    setPreviewName(null);
    setPreviewSize(null);
    setFileError(null);
    setSubmitError(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  async function handleSubmitProof(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedFile) {
      setFileError(
        mode === "reupload"
          ? "Pilih foto bukti transfer baru terlebih dahulu."
          : "Pilih foto bukti transfer terlebih dahulu.",
      );
      return;
    }

    const validationError = validateProofFile(selectedFile);
    if (validationError) {
      setFileError(validationError);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const formData = new FormData();
      formData.append("proof", selectedFile);

      const response = await fetch(
        `/api/orders/${encodeURIComponent(payment.invoiceNumber)}/proof`,
        {
          method: "POST",
          body: formData,
        },
      );
      const payload = (await response
        .json()
        .catch(() => null)) as ProofUploadResponse | null;

      if (!response.ok) {
        setSubmitError(
          payload?.error ??
            "Bukti pembayaran gagal dikirim. Silakan coba lagi.",
        );
        return;
      }

      setSubmitted({
        ...payment,
        status: payload?.status ?? "PENDING_VERIFICATION",
        transferredAt:
          payload?.proof?.transferredAt ?? new Date().toISOString(),
        paymentProofPath:
          payload?.proof?.path ?? payment.paymentProofPath,
        paymentProofName:
          payload?.proof?.name ?? selectedFile.name,
        paymentProofSize:
          payload?.proof?.size ?? selectedFile.size,
        rejectionReason: null,
      });
      toast.success("Bukti pembayaran terkirim");
    } catch {
      setSubmitError(
        "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelOrder() {
    setCancelling(true);
    setCancelError(null);

    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(payment.invoiceNumber)}/cancel`,
        { method: "POST" },
      );
      const payload = (await response
        .json()
        .catch(() => null)) as CancelOrderResponse | null;

      if (!response.ok) {
        setCancelError(
          payload?.error ?? "Pesanan gagal dibatalkan. Silakan coba lagi.",
        );
        return;
      }

      setCancelOpen(false);
      toast.success("Pesanan dibatalkan");
      router.refresh();
    } catch {
      setCancelError(
        "Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setCancelling(false);
    }
  }

  if (submitted) {
    return <PaymentConfirmation payment={submitted} />;
  }

  const backHref = payment.productType === "package" ? "/paket" : "/kelas";
  const backLabel =
    payment.productType === "package"
      ? "Kembali ke daftar paket"
      : "Kembali ke daftar kelas";

  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        PEMBAYARAN
      </p>
      <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
        Selesaikan pembayaran
      </h1>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className={buttonVariants({
            variant: "primary",
            size: "sm",
            className: "px-5",
          })}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          {backLabel}
        </Link>

        {mode === "pay" ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            className="rounded-full px-5"
            onClick={() => setCancelOpen(true)}
          >
            Batalkan pesanan
          </Button>
        ) : (
          <Badge variant="danger">Pembayaran ditolak</Badge>
        )}
      </div>

      {mode === "reupload" && (
        <div
          role="alert"
          className="mt-6 rounded-2xl border-[1.5px] border-[#f3c6c1] bg-[#fbe9e7] p-5 text-sm text-[#a6261e]"
        >
          <p className="font-semibold">Pembayaran sebelumnya ditolak</p>
          <p className="mt-1 leading-relaxed">
            {payment.rejectionReason
              ? `Alasan dari admin: ${payment.rejectionReason}`
              : "Admin menolak bukti pembayaran sebelumnya. Periksa kembali nominal dan tujuan transfer."}
          </p>
          <p className="mt-2 text-xs">
            Unggah foto bukti transfer yang baru agar pesanan bisa diverifikasi
            ulang.
          </p>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <Card className="p-6 sm:p-8">
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
            Upload bukti transaksi
          </h2>
          <p className="mt-1 text-sm text-muted">
            Format JPG atau PNG, maks 2 MB.
          </p>

          <form
            id="proof-form"
            onSubmit={(event) => void handleSubmitProof(event)}
            className="mt-5"
            noValidate
          >
            <input
              ref={inputRef}
              id="proof-file"
              name="proof"
              type="file"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              onChange={handleFileChange}
              aria-label="Pilih file bukti transfer"
              className="sr-only"
            />

            {previewSrc ? (
              <>
                <div className="rounded-xl border border-subtle bg-sand/40 p-3 sm:p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewSrc}
                    alt={`Pratinjau bukti transfer ${previewName ?? payment.invoiceNumber}`}
                    width={1200}
                    height={900}
                    className="mx-auto max-h-[540px] w-auto max-w-full rounded-lg border border-subtle bg-surface object-contain"
                  />
                </div>

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-xs text-muted">
                    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-medium text-ink">
                      <FileImage
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="break-all">
                        {previewName ?? "bukti-transfer"}
                      </span>
                      {previewSize ? (
                        <span className="text-muted">
                          · {formatFileSize(previewSize)}
                        </span>
                      ) : null}
                    </p>
                    {mode === "reupload" && !selectedFile && (
                      <p className="mt-1 text-[#8a5a19]">
                        Ini bukti sebelumnya. Pilih foto baru untuk mengirim
                        ulang.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={openFilePicker}
                    >
                      <Upload aria-hidden="true" className="h-4 w-4" />
                      Ganti foto
                    </Button>
                    <Button
                      type="button"
                      variant="coral"
                      size="sm"
                      onClick={handleRemoveFile}
                    >
                      <Trash2 aria-hidden="true" className="h-4 w-4" />
                      Hapus bukti
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openFilePicker}
                  className="flex min-h-72 w-full flex-col items-center justify-center gap-3 rounded-xl border border-subtle bg-surface px-6 py-12 text-center transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-subtle bg-surface text-ink"
                  >
                    <Upload className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-semibold text-ink">
                    Belum ada file dipilih
                  </span>
                  <span className="text-xs text-muted">
                    Pratinjau bukti transfer akan muncul di sini.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openFilePicker}
                  className="mt-3 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-subtle bg-surface px-3.5 py-2.5 text-left text-sm text-muted transition-colors hover:border-ink"
                >
                  <span>Pilih file bukti transaksi</span>
                  <span className="shrink-0 text-xs font-semibold text-ink">
                    Pilih file
                  </span>
                </button>
              </>
            )}

            {fileError && (
              <p role="alert" className="mt-2 text-xs text-[#a6261e]">
                {fileError}
              </p>
            )}

            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
              <Info aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              Bukti akan diverifikasi admin dalam 1×24 jam.
            </p>

            {submitError && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-3.5 py-2.5 text-sm text-[#a6261e]"
              >
                {submitError}
              </p>
            )}

            <div className="mt-4 lg:hidden">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={!selectedFile || submitting}
              >
                {submitting ? "Mengunggah bukti..." : "Selesaikan pembayaran"}
                {!submitting && (
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                )}
              </Button>
            </div>
          </form>
        </Card>

        <div className="space-y-5">
          <TransferAccountCard
            payment={payment}
            instruction={payment.instructions[0]}
          />

          <PaymentNota payment={payment}>
            {submitError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-3.5 py-2.5 text-xs text-[#a6261e]"
              >
                {submitError}
              </p>
            )}
            <p className="mt-3 text-xs text-muted">
              Selesaikan pembayaran sebelum{" "}
              {formatDateTimeId(payment.expiresAt)}.
            </p>
            <div className="mt-3 hidden lg:block">
              <Button
                type="submit"
                form="proof-form"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={!selectedFile || submitting}
              >
                {submitting ? "Mengunggah bukti..." : "Selesaikan pembayaran"}
                {!submitting && (
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                )}
              </Button>
            </div>
          </PaymentNota>
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onOpenChange={(open) => {
          setCancelOpen(open);
          if (!open) {
            setCancelError(null);
          }
        }}
        title="Batalkan pesanan?"
        description="Tindakan ini tidak bisa diurungkan."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={cancelling}
              onClick={() => setCancelOpen(false)}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="danger"
              className="rounded-full px-5"
              disabled={cancelling}
              onClick={() => void handleCancelOrder()}
            >
              {cancelling ? "Membatalkan..." : "Ya, batalkan pesanan"}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-muted">
          Pesanan {payment.invoiceNumber} untuk {payment.productTitle} akan
          dibatalkan. Kalau berubah pikiran, kelas ini harus dipesan ulang.
        </p>

        <div className="mt-4 rounded-xl border border-subtle bg-cream p-4 text-sm">
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium text-ink">{payment.productTitle}</p>
            <p className="shrink-0 font-semibold text-ink">
              {formatRupiah(payment.totalAmount)}
            </p>
          </div>
          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">No. pesanan</dt>
              <dd className="font-medium text-ink">{payment.invoiceNumber}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Status</dt>
              <dd className="font-medium text-[#8a5a19]">
                Menunggu pembayaran
              </dd>
            </div>
          </dl>
        </div>

        {cancelError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-3.5 py-2.5 text-sm text-[#a6261e]"
          >
            {cancelError}
          </p>
        )}
      </Modal>
    </>
  );
}
