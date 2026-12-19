"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AdminConfirmButton,
} from "@/components/admin";
import { Badge, Button, Input, Select, Textarea, buttonVariants } from "@/components/ui";
import { cn, formatRupiah } from "@/lib/utils";
import {
  CARD_THEME_OPTIONS,
  COURSE_CATEGORY_OPTIONS,
  COURSE_LEVEL_OPTIONS,
  PUBLISH_STATUS_OPTIONS,
} from "@/app/admin/_lib/constants";

export interface CourseFormInitial {
  id: string;
  code: string;
  title: string;
  category: string;
  level: string;
  price: number;
  discountPrice: number | null;
  status: string;
  description: string;
  cardTheme: string;
  hasCertificateTemplate: boolean;
  certPrefix: string;
  slug: string;
}

export interface CourseFormProps {
  mode: "create" | "edit";
  previewCode: string;
  initial?: CourseFormInitial;
}

type CourseDiscountMode =
  | "NONE"
  | "DISCOUNT_NOMINAL"
  | "DISCOUNT_PERCENT"
  | "FIXED";

const DISCOUNT_MODE_OPTIONS: ReadonlyArray<{
  value: CourseDiscountMode;
  label: string;
}> = [
  { value: "NONE", label: "Tanpa diskon" },
  { value: "DISCOUNT_NOMINAL", label: "Potongan nominal (Rp)" },
  { value: "DISCOUNT_PERCENT", label: "Potongan persen (%)" },
  { value: "FIXED", label: "Harga langsung (Rp)" },
];

function calculateDiscountPrice(
  mode: Exclude<CourseDiscountMode, "NONE">,
  value: number,
  price: number,
) {
  if (mode === "DISCOUNT_NOMINAL") {
    return Math.max(0, price - value);
  }
  if (mode === "DISCOUNT_PERCENT") {
    const percent = Math.min(Math.max(value, 0), 100);
    return Math.round(price * (1 - percent / 100));
  }
  return Math.round(value);
}

export function CourseForm({ mode, previewCode, initial }: CourseFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState(initial?.category ?? "");
  const [level, setLevel] = useState(initial?.level ?? "PEMULA");
  const [price, setPrice] = useState(
    initial?.price !== undefined ? String(initial.price) : "",
  );
  const hasInitialDiscount =
    initial?.discountPrice !== null && initial?.discountPrice !== undefined;
  const [discountMode, setDiscountMode] = useState<CourseDiscountMode>(
    hasInitialDiscount ? "FIXED" : "NONE",
  );
  const [discountValue, setDiscountValue] = useState(
    hasInitialDiscount ? String(initial?.discountPrice) : "",
  );
  const [status, setStatus] = useState(initial?.status ?? "DRAFT");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [cardTheme, setCardTheme] = useState(initial?.cardTheme ?? "CORAL");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<
      Record<
        | "title"
        | "category"
        | "level"
        | "price"
        | "discountPrice"
        | "status"
        | "description",
        string
      >
    >
  >({});
  const [saving, setSaving] = useState(false);

  const hasCertificate = initial?.hasCertificateTemplate ?? false;

  function clearFieldError(field: keyof typeof fieldErrors) {
    setFieldErrors((current) =>
      current[field] ? { ...current, [field]: undefined } : current,
    );
  }

  function handleDiscountModeChange(nextMode: CourseDiscountMode) {
    if (nextMode === discountMode) {
      return;
    }
    setDiscountMode(nextMode);
    setDiscountValue("");
    clearFieldError("discountPrice");
  }

  const previewPriceNumber = Number(price);
  const hasPreviewPrice =
    price.trim() !== "" &&
    Number.isFinite(previewPriceNumber) &&
    previewPriceNumber >= 0;
  const previewValueNumber = Number(discountValue);
  const hasPreviewValue =
    discountValue.trim() !== "" && Number.isFinite(previewValueNumber);
  let previewFinalPrice = hasPreviewPrice ? previewPriceNumber : 0;
  if (discountMode !== "NONE" && hasPreviewPrice && hasPreviewValue) {
    previewFinalPrice = Math.max(
      0,
      calculateDiscountPrice(
        discountMode,
        previewValueNumber,
        previewPriceNumber,
      ),
    );
  }
  const previewSavings = hasPreviewPrice
    ? Math.max(0, previewPriceNumber - previewFinalPrice)
    : 0;
  const previewPercent =
    hasPreviewPrice && previewPriceNumber > 0
      ? Math.round((previewSavings / previewPriceNumber) * 100)
      : 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    const numericPrice = Number(price);
    const errors: typeof fieldErrors = {};
    let resolvedDiscountPrice: number | null = null;

    if (trimmedTitle.length < 3) {
      errors.title = "Nama kelas minimal 3 karakter";
    } else if (trimmedTitle.length > 140) {
      errors.title = "Nama kelas terlalu panjang";
    }
    if (!category) {
      errors.category = "Pilih kategori kelas";
    }
    if (!["PEMULA", "MENENGAH", "MAHIR"].includes(level)) {
      errors.level = "Pilih level kelas";
    }
    if (!Number.isInteger(numericPrice) || numericPrice < 0) {
      errors.price = "Harga harus bilangan bulat dan tidak boleh negatif";
    }
    if (discountMode !== "NONE") {
      const hasDiscountValue = discountValue.trim() !== "";
      const numericDiscountValue = Number(discountValue);
      if (!hasDiscountValue || !Number.isInteger(numericDiscountValue)) {
        errors.discountPrice = "Nilai diskon harus bilangan bulat";
      } else if (
        discountMode === "DISCOUNT_PERCENT" &&
        (numericDiscountValue < 0 || numericDiscountValue > 100)
      ) {
        errors.discountPrice = "Potongan persen harus antara 0 dan 100";
      } else if (
        discountMode === "DISCOUNT_NOMINAL" &&
        (numericDiscountValue < 0 || numericDiscountValue > numericPrice)
      ) {
        errors.discountPrice =
          "Potongan nominal harus antara 0 dan harga normal";
      } else if (Number.isInteger(numericPrice) && numericPrice >= 0) {
        const candidate = calculateDiscountPrice(
          discountMode,
          numericDiscountValue,
          numericPrice,
        );
        if (candidate < 0 || candidate >= numericPrice) {
          errors.discountPrice =
            "Harga akhir diskon harus antara 0 dan lebih kecil dari harga normal";
        } else {
          resolvedDiscountPrice = candidate;
        }
      }
    }
    if (status === "PUBLISHED" && !hasCertificate) {
      errors.status =
        "Status Terbit baru bisa dipilih setelah sertifikat kelas dibuat";
    }
    if (trimmedDescription.length < 10) {
      errors.description = "Deskripsi minimal 10 karakter";
    } else if (trimmedDescription.length > 5000) {
      errors.description = "Deskripsi terlalu panjang";
    }

    if (Object.values(errors).some(Boolean)) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const payload = {
        title: trimmedTitle,
        category,
        level,
        price: numericPrice,
        discountPrice: resolvedDiscountPrice,
        status,
        description: trimmedDescription,
        cardTheme,
      };
      const endpoint =
        mode === "create"
          ? "/api/admin/courses"
          : `/api/admin/courses/${initial?.id}`;
      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string; id?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menyimpan kelas");
      }
      toast.success(
        mode === "create" ? "Kelas berhasil dibuat" : "Perubahan disimpan",
        { description: data?.message },
      );
      if (mode === "create" && data?.id) {
        router.push(`/admin/kelas/${data.id}/edit`);
      }
      router.refresh();
    } catch (error) {
      toast.error("Gagal menyimpan kelas", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="space-y-6"
      noValidate
    >
      <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
          <Input
            label="ID kelas"
            value={initial?.code ?? previewCode}
            readOnly
            aria-readonly="true"
          />
          <Input
            label="Nama kelas"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              clearFieldError("title");
            }}
            placeholder="Contoh: Kelas Golang Dasar"
            error={fieldErrors.title}
            required
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Select
            label="Kategori"
            placeholder="Pilih kategori"
            value={category || undefined}
            onValueChange={(value) => {
              setCategory(value);
              clearFieldError("category");
            }}
            error={fieldErrors.category}
            options={COURSE_CATEGORY_OPTIONS.map((item) => ({
              value: item,
              label: item,
            }))}
          />
          <Select
            label="Level"
            value={level}
            onValueChange={(value) => {
              setLevel(value);
              clearFieldError("level");
            }}
            error={fieldErrors.level}
            options={COURSE_LEVEL_OPTIONS.map((item) => ({ ...item }))}
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input
            label="Harga (Rp)"
            type="number"
            min={0}
            step={1000}
            value={price}
            onChange={(event) => {
              setPrice(event.target.value);
              clearFieldError("price");
              clearFieldError("discountPrice");
            }}
            placeholder="150000"
            error={fieldErrors.price}
            required
          />
          <Select
            label="Tema kartu"
            value={cardTheme}
            onValueChange={setCardTheme}
            options={CARD_THEME_OPTIONS.map((item) => ({ ...item }))}
          />
        </div>

        <div className="mt-4 rounded-xl border border-subtle bg-cream p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
            Diskon (Opsional)
          </p>
          <div className="mt-3">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Metode diskon
            </p>
            <div
              role="group"
              aria-label="Metode diskon"
              className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
            >
              {DISCOUNT_MODE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={discountMode === option.value}
                  onClick={() => handleDiscountModeChange(option.value)}
                  className={cn(
                    "min-h-11 rounded-xl border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                    discountMode === option.value
                      ? "border-ink bg-olive text-surface"
                      : "border-subtle bg-surface text-ink hover:border-ink",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {discountMode !== "NONE" && (
            <div className="mt-4 grid items-start gap-4 sm:grid-cols-2">
              <Input
                label={
                  discountMode === "DISCOUNT_NOMINAL"
                    ? "Nilai potongan (Rp)"
                    : discountMode === "DISCOUNT_PERCENT"
                      ? "Nilai potongan (%)"
                      : "Nilai harga langsung (Rp)"
                }
                type="number"
                min={0}
                max={
                  discountMode === "DISCOUNT_PERCENT"
                    ? 100
                    : discountMode === "DISCOUNT_NOMINAL"
                      ? hasPreviewPrice
                        ? previewPriceNumber
                        : undefined
                      : hasPreviewPrice
                        ? Math.max(previewPriceNumber - 1, 0)
                        : undefined
                }
                step={1}
                value={discountValue}
                onChange={(event) => {
                  setDiscountValue(event.target.value);
                  clearFieldError("discountPrice");
                }}
                required
                placeholder={
                  discountMode === "DISCOUNT_PERCENT"
                    ? "Contoh: 20"
                    : discountMode === "DISCOUNT_NOMINAL"
                      ? "Contoh: 50000"
                      : "Contoh: 229000"
                }
                hint={
                  discountMode === "DISCOUNT_PERCENT"
                    ? "Persentase 0 sampai 100."
                    : discountMode === "DISCOUNT_NOMINAL"
                      ? "Potongan nominal 0 sampai harga normal."
                      : "Harga akhir 0 sampai lebih kecil dari harga normal."
                }
                error={fieldErrors.discountPrice}
              />

              <div className="space-y-1.5">
                <p className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                  Pratinjau harga akhir
                </p>
                <div className="flex min-h-[42px] items-center rounded-xl border border-subtle bg-surface px-3.5 py-2.5 text-sm text-ink">
                  {hasPreviewPrice && hasPreviewValue ? (
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>
                          Harga normal: {formatRupiah(previewPriceNumber)} →
                        </span>
                        {previewFinalPrice === 0 ? (
                          <Badge variant="lime">Gratis (Rp0)</Badge>
                        ) : (
                          <span>
                            Harga akhir:{" "}
                            <span className="font-semibold">
                              {formatRupiah(previewFinalPrice)}
                            </span>
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Hemat {formatRupiah(previewSavings)} ({previewPercent}%)
                      </p>
                    </div>
                  ) : (
                    <span className="text-xs text-muted">
                      Isi nilai untuk melihat pratinjau harga akhir.
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted">
                  Dihitung otomatis dari harga normal dan metode diskon.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Select
            label="Status"
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              clearFieldError("status");
            }}
            error={fieldErrors.status}
            options={PUBLISH_STATUS_OPTIONS.map((item) => ({
              value: item.value,
              label: item.label,
              disabled:
                item.value === "PUBLISHED" && !hasCertificate,
            }))}
            hint="Status Terbit baru bisa dipilih setelah sertifikat dibuat."
          />
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Sertifikat kelas
            </p>
            <div className="flex flex-col gap-3 rounded-xl border border-subtle bg-cream p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink">
                  Sertifikat Kelulusan
                </span>
                <Badge variant={hasCertificate ? "success" : "warning"}>
                  {hasCertificate ? "Dibuat" : "Belum dibuat"}
                </Badge>
                <span className="text-xs text-muted">
                  {hasCertificate
                    ? `Awalan ${initial?.certPrefix}`
                    : "Dibagikan otomatis setelah seluruh materi selesai."}
                </span>
              </div>
              {initial ? (
                <Link
                  href={`/admin/kelas/${initial.id}/sertifikat`}
                  className={cn(
                    buttonVariants({ variant: "secondary", size: "sm" }),
                    "whitespace-nowrap",
                  )}
                >
                  {hasCertificate ? "Edit sertifikat" : "Buat sertifikat"}
                </Link>
              ) : (
                <Button variant="secondary" size="sm" disabled>
                  Buat sertifikat
                </Button>
              )}
            </div>
            {!initial && (
              <p className="text-xs text-muted">
                Simpan kelas terlebih dahulu untuk mengatur sertifikat.
              </p>
            )}
          </div>
        </div>

        <Textarea
          containerClassName="mt-4"
          label="Deskripsi singkat"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            clearFieldError("description");
          }}
          placeholder="Jelaskan apa yang dipelajari di kelas ini"
          error={fieldErrors.description}
          required
          rows={4}
        />
      </section>

      {mode === "edit" && initial && (
        <section className="rounded-2xl border border-[#f3c6c1] bg-[#fbe9e7] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#a6261e]">
                Hapus kelas
              </h2>
              <p className="mt-1 text-sm text-[#7a2b25]">
                Kelas dan seluruh materi di dalamnya akan dihapus permanen.
                Tindakan ini tidak bisa dibatalkan.
              </p>
            </div>
            <AdminConfirmButton
              label="Hapus kelas"
              confirmTitle="Hapus kelas ini?"
              confirmDescription={`Kelas "${initial.title}" beserta seluruh bab dan materinya akan dihapus permanen.`}
              confirmLabel="Hapus kelas"
              endpoint={`/api/admin/courses/${initial.id}`}
              method="DELETE"
              successMessage="Kelas berhasil dihapus"
              redirectTo="/admin/kelas"
              variant="danger"
              confirmVariant="danger"
              size="md"
            />
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/admin/kelas"
          className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
        >
          Batal
        </Link>
        <Button type="submit" variant="coral" disabled={saving}>
          {saving
            ? "Menyimpan..."
            : mode === "create"
              ? "Simpan kelas"
              : "Simpan perubahan"}
        </Button>
      </div>
    </form>
  );
}
