"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AdminConfirmButton } from "@/components/admin";
import { Badge, Button, Input, Select, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import { BANK_NAME_SUGGESTIONS } from "@/app/admin/_lib/constants";

export interface BankAccountInitial {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  isActive: boolean;
  orderCount: number;
}

export interface BankAccountFormProps {
  mode: "create" | "edit";
  initial?: BankAccountInitial;
}

export function BankAccountForm({ mode, initial }: BankAccountFormProps) {
  const router = useRouter();
  const [bankName, setBankName] = useState(initial?.bankName ?? "");
  const [accountNumber, setAccountNumber] = useState(
    initial?.accountNumber ?? "",
  );
  const [accountHolder, setAccountHolder] = useState(
    initial?.accountHolder ?? "",
  );
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"bankName" | "accountNumber" | "accountHolder", string>>
  >({});
  const [saving, setSaving] = useState(false);

  function clearFieldError(field: keyof typeof fieldErrors) {
    setFieldErrors((current) =>
      current[field] ? { ...current, [field]: undefined } : current,
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setErrorMessage(null);

    const trimmedBankName = bankName.trim();
    const trimmedAccountNumber = accountNumber.trim();
    const trimmedAccountHolder = accountHolder.trim();
    const errors: typeof fieldErrors = {};

    if (trimmedBankName.length < 2) {
      errors.bankName = "Nama bank minimal 2 karakter";
    } else if (trimmedBankName.length > 50) {
      errors.bankName = "Nama bank terlalu panjang";
    }
    if (trimmedAccountNumber.length < 3) {
      errors.accountNumber = "Nomor rekening minimal 3 karakter";
    } else if (trimmedAccountNumber.length > 40) {
      errors.accountNumber = "Nomor rekening terlalu panjang";
    } else if (!/^[0-9\s-]+$/.test(trimmedAccountNumber)) {
      errors.accountNumber =
        "Nomor rekening hanya boleh berisi angka, spasi, dan tanda hubung";
    }
    if (trimmedAccountHolder.length < 2) {
      errors.accountHolder = "Atas nama minimal 2 karakter";
    } else if (trimmedAccountHolder.length > 120) {
      errors.accountHolder = "Atas nama terlalu panjang";
    }

    if (Object.values(errors).some(Boolean)) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const payload = {
        bankName: trimmedBankName,
        accountNumber: trimmedAccountNumber,
        accountHolder: trimmedAccountHolder,
        isActive,
      };
      const endpoint =
        mode === "create"
          ? "/api/admin/bank-accounts"
          : `/api/admin/bank-accounts/${initial?.id}`;
      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menyimpan rekening");
      }
      toast.success(
        mode === "create" ? "Rekening ditambahkan" : "Rekening diperbarui",
        { description: data?.message },
      );
      router.push("/admin/rekening");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setErrorMessage(message);
      toast.error("Gagal menyimpan rekening", { description: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
      <div className="space-y-5">
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
          noValidate
        >
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Informasi rekening
          </h2>
          <p className="mt-1 text-sm text-muted">
            Rekening ini dipakai sebagai tujuan transfer saat pembayaran manual.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-1">
              <Input
                label="Bank"
                value={bankName}
                onChange={(event) => {
                  setBankName(event.target.value);
                  clearFieldError("bankName");
                }}
                placeholder="Contoh: BCA"
                list="bank-name-options"
                hint="Pilih bank dari daftar atau ketik nama bank lain."
                error={fieldErrors.bankName}
                required
              />
              <datalist id="bank-name-options">
                {BANK_NAME_SUGGESTIONS.map((bank) => (
                  <option key={bank} value={bank} />
                ))}
              </datalist>
            </div>
            <Select
              label="Status"
              value={isActive ? "ACTIVE" : "INACTIVE"}
              onValueChange={(next) => setIsActive(next === "ACTIVE")}
              options={[
                { value: "ACTIVE", label: "Aktif" },
                { value: "INACTIVE", label: "Nonaktif" },
              ]}
            />
          </div>

          <div className="mt-4 space-y-4">
            <Input
              label="Nomor rekening"
              value={accountNumber}
              onChange={(event) => {
                setAccountNumber(event.target.value);
                clearFieldError("accountNumber");
              }}
              placeholder="Contoh: 1234567890"
              inputMode="numeric"
              error={fieldErrors.accountNumber}
              required
            />
            <Input
              label="Atas nama"
              value={accountHolder}
              onChange={(event) => {
                setAccountHolder(event.target.value);
                clearFieldError("accountHolder");
              }}
              placeholder="Nama pemilik rekening"
              error={fieldErrors.accountHolder}
              required
            />
          </div>

          {errorMessage && (
            <p role="alert" className="mt-3 text-sm text-[#a6261e]">
              {errorMessage}
            </p>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Link
              href="/admin/rekening"
              className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
            >
              Batal
            </Link>
            <Button type="submit" variant="admin" disabled={saving}>
              {saving
                ? "Menyimpan..."
                : mode === "create"
                  ? "Simpan rekening"
                  : "Simpan perubahan"}
            </Button>
          </div>
        </form>

        {mode === "edit" && initial && (
          <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Hapus rekening
            </h2>
            {initial.orderCount > 0 ? (
              <p className="mt-2 text-sm text-muted">
                Rekening ini sudah dipakai pada {initial.orderCount} pesanan
                sehingga tidak dapat dihapus. Nonaktifkan saja bila tidak ingin
                ditampilkan di halaman checkout siswa.
              </p>
            ) : (
              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">
                  Rekening belum dipakai transaksi apa pun. Penghapusan bersifat
                  permanen.
                </p>
                <AdminConfirmButton
                  label="Hapus rekening"
                  confirmTitle="Hapus rekening ini?"
                  confirmDescription={`Rekening ${initial.bankName} ${initial.accountNumber} akan dihapus permanen.`}
                  confirmLabel="Hapus rekening"
                  endpoint={`/api/admin/bank-accounts/${initial.id}`}
                  method="DELETE"
                  successMessage="Rekening dihapus"
                  redirectTo="/admin/rekening"
                  variant="danger"
                  confirmVariant="danger"
                  size="md"
                />
              </div>
            )}
          </section>
        )}
      </div>

      <aside className="rounded-2xl border border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Pratinjau
        </h2>
        <div className="mt-4 rounded-xl border border-subtle bg-surface p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Transfer bank
          </p>
          <p className="mt-1 text-sm font-medium text-ink">
            {bankName.trim() || "Nama bank"}
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-ink">
            {accountNumber.trim() || "0000000000"}
          </p>
          <p className="mt-1 text-sm text-muted">
            a.n. {accountHolder.trim() || "Nama pemilik rekening"}
          </p>
          <div className="mt-3">
            <Badge variant={isActive ? "success" : "neutral"}>
              {isActive ? "Aktif" : "Nonaktif"}
            </Badge>
          </div>
        </div>
        <div className="mt-4 rounded-xl bg-sand px-3.5 py-3 text-xs text-ink">
          Rekening aktif akan tampil di halaman checkout siswa.
        </div>
      </aside>
    </div>
  );
}
