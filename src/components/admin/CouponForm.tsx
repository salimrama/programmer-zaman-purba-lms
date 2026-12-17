"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AdminConfirmButton } from "@/components/admin";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  COUPON_SCOPE_OPTIONS,
  COUPON_TYPE_OPTIONS,
} from "@/app/admin/_lib/constants";

export interface CouponTargetOption {
  id: string;
  title: string;
}

export interface CouponFormInitial {
  id: string;
  code: string;
  promoCode: string;
  type: string;
  value: number;
  scope: string;
  targetIds: string[];
  minPurchase: number;
  validFrom: string;
  validUntil: string;
  maxUsage: number;
  usedCount: number;
  isActive: boolean;
}

export interface CouponFormProps {
  mode: "create" | "edit";
  previewCode: string;
  courses: CouponTargetOption[];
  packages: CouponTargetOption[];
  initial?: CouponFormInitial;
}

function toDateTimeLocal(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CouponForm({
  mode,
  previewCode,
  courses,
  packages,
  initial,
}: CouponFormProps) {
  const router = useRouter();
  const [promoCode, setPromoCode] = useState(initial?.promoCode ?? "");
  const [type, setType] = useState(initial?.type ?? "PERCENT");
  const [value, setValue] = useState(
    initial?.value !== undefined ? String(initial.value) : "",
  );
  const [scope, setScope] = useState(initial?.scope ?? "ALL");
  const [targetIds, setTargetIds] = useState<string[]>(
    initial?.targetIds ?? [],
  );
  const [minPurchase, setMinPurchase] = useState(
    String(initial?.minPurchase ?? 0),
  );
  const [validFrom, setValidFrom] = useState(
    initial?.validFrom ? toDateTimeLocal(initial.validFrom) : "",
  );
  const [validUntil, setValidUntil] = useState(
    initial?.validUntil ? toDateTimeLocal(initial.validUntil) : "",
  );
  const [maxUsage, setMaxUsage] = useState(
    initial?.maxUsage !== undefined ? String(initial.maxUsage) : "100",
  );
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<
      Record<
        | "promoCode"
        | "value"
        | "minPurchase"
        | "validFrom"
        | "validUntil"
        | "maxUsage"
        | "targets",
        string
      >
    >
  >({});
  const [saving, setSaving] = useState(false);

  function clearFieldError(field: keyof typeof fieldErrors) {
    setFieldErrors((current) =>
      current[field] ? { ...current, [field]: undefined } : current,
    );
  }

  function toggleTarget(id: string) {
    clearFieldError("targets");
    setTargetIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function buildPayload(overrideIsActive?: boolean) {
    return {
      promoCode: promoCode.trim().toUpperCase(),
      type,
      value: Number(value),
      scope,
      targetIds: scope === "ALL" ? [] : targetIds,
      minPurchase: Number(minPurchase),
      validFrom: new Date(validFrom).toISOString(),
      validUntil: new Date(validUntil).toISOString(),
      maxUsage: Number(maxUsage),
      isActive: overrideIsActive ?? isActive,
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setErrorMessage(null);
    const trimmedCode = promoCode.trim().toUpperCase();
    const numericValue = Number(value);
    const numericMinPurchase = Number(minPurchase);
    const numericMaxUsage = Number(maxUsage);
    const errors: typeof fieldErrors = {};

    if (trimmedCode.length < 3) {
      errors.promoCode = "Kode promo minimal 3 karakter";
    } else if (trimmedCode.length > 24) {
      errors.promoCode = "Kode promo maksimal 24 karakter";
    } else if (!/^[A-Za-z0-9]+$/.test(trimmedCode)) {
      errors.promoCode = "Kode promo hanya boleh berisi huruf dan angka";
    }
    if (!Number.isInteger(numericValue) || numericValue < 1) {
      errors.value = "Nilai kupon harus bilangan bulat minimal 1";
    } else if (type === "PERCENT" && numericValue > 100) {
      errors.value = "Persentase kupon maksimal 100";
    }
    if (!Number.isInteger(numericMinPurchase) || numericMinPurchase < 0) {
      errors.minPurchase = "Minimal belanja tidak boleh negatif";
    }
    if (!validFrom) {
      errors.validFrom = "Tanggal berlaku dari wajib diisi";
    }
    if (!validUntil) {
      errors.validUntil = "Tanggal berlaku sampai wajib diisi";
    } else if (
      validFrom &&
      new Date(validUntil).getTime() <= new Date(validFrom).getTime()
    ) {
      errors.validUntil =
        "Tanggal berlaku sampai harus setelah tanggal mulai";
    }
    const minimumQuota = initial?.usedCount ? initial.usedCount : 1;
    if (!Number.isInteger(numericMaxUsage) || numericMaxUsage < minimumQuota) {
      errors.maxUsage = `Maksimal pemakaian minimal ${minimumQuota}`;
    }
    if (scope !== "ALL" && targetIds.length === 0) {
      errors.targets =
        scope === "SPECIFIC_COURSES"
          ? "Pilih minimal satu kelas target"
          : "Pilih minimal satu paket target";
    }
    if (Object.values(errors).some(Boolean)) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const endpoint =
        mode === "create" ? "/api/admin/coupons" : `/api/admin/coupons/${initial?.id}`;
      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menyimpan kupon");
      }
      toast.success(
        mode === "create" ? "Kupon berhasil dibuat" : "Perubahan disimpan",
        { description: data?.message },
      );
      router.push("/admin/kupon");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setErrorMessage(message);
      toast.error("Gagal menyimpan kupon", { description: message });
    } finally {
      setSaving(false);
    }
  }

  const targetOptions = scope === "SPECIFIC_COURSES" ? courses : packages;
  const targetLabel =
    scope === "SPECIFIC_COURSES" ? "Pilih kelas target" : "Pilih paket target";

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-6"
      noValidate
    >
      <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
          <Input
            label="ID kupon"
            value={initial?.code ?? previewCode}
            readOnly
            aria-readonly="true"
          />
          <Input
            label="Kode kupon"
            value={promoCode}
            onChange={(event) => {
              setPromoCode(event.target.value.toUpperCase().replace(/\s+/g, ""));
              clearFieldError("promoCode");
            }}
            placeholder="Contoh: AURORA25"
            hint="Huruf kapital dan angka tanpa spasi."
            error={fieldErrors.promoCode}
            required
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Select
            label="Jenis"
            value={type}
            onValueChange={setType}
            options={COUPON_TYPE_OPTIONS.map((item) => ({ ...item }))}
          />
          <Input
            label={type === "PERCENT" ? "Nilai (%)" : "Nilai (Rp)"}
            type="number"
            min={1}
            max={type === "PERCENT" ? 100 : undefined}
            step={1}
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              clearFieldError("value");
            }}
            required
            error={fieldErrors.value}
            hint={
              type === "PERCENT"
                ? "Persentase potongan 1 sampai 100."
                : "Nominal potongan dalam Rupiah."
            }
          />
          <Select
            label="Cakupan"
            value={scope}
            onValueChange={(nextScope) => {
              setScope(nextScope);
              setTargetIds([]);
              clearFieldError("targets");
            }}
            options={COUPON_SCOPE_OPTIONS.map((item) => ({ ...item }))}
          />
          <Input
            label="Minimal belanja (Rp)"
            type="number"
            min={0}
            step={1000}
            value={minPurchase}
            onChange={(event) => {
              setMinPurchase(event.target.value);
              clearFieldError("minPurchase");
            }}
            required
            error={fieldErrors.minPurchase}
          />
          <Input
            label="Berlaku dari"
            type="datetime-local"
            value={validFrom}
            onChange={(event) => {
              setValidFrom(event.target.value);
              clearFieldError("validFrom");
            }}
            required
            error={fieldErrors.validFrom}
          />
          <Input
            label="Berlaku sampai"
            type="datetime-local"
            value={validUntil}
            onChange={(event) => {
              setValidUntil(event.target.value);
              clearFieldError("validUntil");
            }}
            required
            error={fieldErrors.validUntil}
          />
          <Input
            label="Maksimal pemakaian"
            type="number"
            min={initial?.usedCount ? initial.usedCount : 1}
            step={1}
            value={maxUsage}
            onChange={(event) => {
              setMaxUsage(event.target.value);
              clearFieldError("maxUsage");
            }}
            hint={
              initial
                ? `Sudah dipakai ${initial.usedCount} kali.`
                : undefined
            }
            error={fieldErrors.maxUsage}
            required
          />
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

        {scope !== "ALL" && (
          <fieldset className="mt-4 rounded-xl border border-subtle bg-cream p-4">
            <legend className="px-1 text-sm font-medium text-ink">
              {targetLabel}
            </legend>
            {fieldErrors.targets ? (
              <p className="mb-2 text-xs text-[#a6261e]">
                {fieldErrors.targets}
              </p>
            ) : null}
            {targetOptions.length === 0 ? (
              <p className="text-sm text-muted">
                Belum ada data yang bisa dipilih.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {targetOptions.map((option) => {
                  const checked = targetIds.includes(option.id);
                  return (
                    <label
                      key={option.id}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 text-sm",
                        checked
                          ? "border-ink bg-lime text-ink"
                          : "border-subtle bg-surface text-ink",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTarget(option.id)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#182218]"
                      />
                      <span>{option.title}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
        )}

        {errorMessage && (
          <p role="alert" className="mt-3 text-sm text-[#a6261e]">
            {errorMessage}
          </p>
        )}
      </section>

      {mode === "edit" && initial && (
        <section className="rounded-2xl border border-[#f3c6c1] bg-[#fbe9e7] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#a6261e]">
                Nonaktifkan atau hapus kupon
              </h2>
              <p className="mt-1 text-sm text-[#7a2b25]">
                Nonaktifkan untuk menghentikan pemakaian tanpa menghapus data.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <AdminConfirmButton
                label={isActive ? "Nonaktifkan" : "Aktifkan"}
                confirmTitle={
                  isActive ? "Nonaktifkan kupon ini?" : "Aktifkan kupon ini?"
                }
                confirmDescription={
                  isActive
                    ? `Kupon ${initial.promoCode} tidak bisa dipakai siswa sampai diaktifkan kembali.`
                    : `Kupon ${initial.promoCode} akan bisa dipakai sesuai masa berlaku.`
                }
                confirmLabel={isActive ? "Nonaktifkan" : "Aktifkan"}
                endpoint={`/api/admin/coupons/${initial.id}`}
                method="PATCH"
                body={buildPayload(!isActive)}
                successMessage={
                  isActive ? "Kupon dinonaktifkan" : "Kupon diaktifkan"
                }
                variant="secondary"
                confirmVariant={isActive ? "danger" : "admin"}
                size="md"
                className="border-[#a6261e] text-[#a6261e] hover:border-[#a6261e]"
              />
              <AdminConfirmButton
                label="Hapus kupon"
                confirmTitle="Hapus kupon ini?"
                confirmDescription={`Kupon ${initial.promoCode} akan dihapus permanen.`}
                confirmLabel="Hapus kupon"
                endpoint={`/api/admin/coupons/${initial.id}`}
                method="DELETE"
                successMessage="Kupon dihapus"
                redirectTo="/admin/kupon"
                variant="danger"
                confirmVariant="danger"
                size="md"
              />
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/admin/kupon"
          className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
        >
          Batal
        </Link>
        <Button type="submit" variant="coral" disabled={saving}>
          {saving
            ? "Menyimpan..."
            : mode === "create"
              ? "Simpan kupon"
              : "Simpan perubahan"}
        </Button>
      </div>
    </form>
  );
}
