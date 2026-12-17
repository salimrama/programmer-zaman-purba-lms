"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AdminConfirmButton,
} from "@/components/admin";
import {
  Button,
  Input,
  Modal,
  Select,
  Switch,
  Textarea,
  buttonVariants,
} from "@/components/ui";
import { cn, formatRupiah } from "@/lib/utils";
import {
  CARD_THEME_OPTIONS,
  PRICING_MODE_OPTIONS,
  PUBLISH_STATUS_OPTIONS,
} from "@/app/admin/_lib/constants";

export interface PackageCourseOption {
  id: string;
  title: string;
  price: number;
  discountPrice: number | null;
}

export interface PackageFormInitial {
  id: string;
  code: string;
  title: string;
  tagline: string;
  description: string;
  isFeatured: boolean;
  pricingMode: string;
  priceValue: number;
  cardTheme: string;
  status: string;
  requirements: string[];
  courseIds: string[];
}

export interface PackageFormProps {
  mode: "create" | "edit";
  previewCode: string;
  courses: PackageCourseOption[];
  initial?: PackageFormInitial;
}

function calcFinalPrice(mode: string, priceValue: number, normalPrice: number) {
  if (mode === "FIXED") {
    return Math.max(0, Math.round(priceValue));
  }
  if (mode === "DISCOUNT_PERCENT") {
    const percent = Math.min(Math.max(priceValue, 0), 100);
    return Math.max(0, Math.round(normalPrice * (1 - percent / 100)));
  }
  return Math.max(0, Math.round(normalPrice - priceValue));
}

export function PackageForm({
  mode,
  previewCode,
  courses,
  initial,
}: PackageFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [tagline, setTagline] = useState(initial?.tagline ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [status, setStatus] = useState(initial?.status ?? "DRAFT");
  const [cardTheme, setCardTheme] = useState(initial?.cardTheme ?? "LIME");
  const [isFeatured, setIsFeatured] = useState(initial?.isFeatured ?? false);
  const [pricingMode, setPricingMode] = useState(
    initial?.pricingMode ?? "DISCOUNT_NOMINAL",
  );
  const [priceValue, setPriceValue] = useState(
    initial?.priceValue !== undefined ? String(initial.priceValue) : "",
  );
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>(
    initial?.courseIds ?? [],
  );
  const [requirements, setRequirements] = useState<string[]>(
    initial?.requirements && initial.requirements.length > 0
      ? initial.requirements
      : [""],
  );
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<
      Record<"title" | "tagline" | "description" | "priceValue" | "courses", string>
    >
  >({});
  const [saving, setSaving] = useState(false);

  function clearFieldError(field: keyof typeof fieldErrors) {
    setFieldErrors((current) =>
      current[field] ? { ...current, [field]: undefined } : current,
    );
  }

  const normalPrice = useMemo(
    () =>
      selectedCourseIds.reduce((sum, courseId) => {
        const course = courses.find((item) => item.id === courseId);
        if (!course) {
          return sum;
        }
        return sum + (course.discountPrice ?? course.price);
      }, 0),
    [selectedCourseIds, courses],
  );

  const numericValue = Number(priceValue) || 0;
  const finalPrice = calcFinalPrice(pricingMode, numericValue, normalPrice);
  const availableCourses = courses.filter(
    (course) => !selectedCourseIds.includes(course.id),
  );

  function addCourse(courseId: string) {
    clearFieldError("courses");
    setSelectedCourseIds((current) =>
      current.includes(courseId) ? current : [...current, courseId],
    );
  }

  function removeCourse(courseId: string) {
    setSelectedCourseIds((current) =>
      current.filter((item) => item !== courseId),
    );
  }

  function updateRequirement(index: number, value: string) {
    setRequirements((current) =>
      current.map((item, currentIndex) =>
        currentIndex === index ? value : item,
      ),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    const trimmedTitle = title.trim();
    const trimmedTagline = tagline.trim();
    const trimmedDescription = description.trim();
    const numericValue = Number(priceValue);
    const errors: typeof fieldErrors = {};

    if (trimmedTitle.length < 3) {
      errors.title = "Nama paket minimal 3 karakter";
    } else if (trimmedTitle.length > 140) {
      errors.title = "Nama paket terlalu panjang";
    }
    if (trimmedTagline.length < 5) {
      errors.tagline = "Ringkasan minimal 5 karakter";
    } else if (trimmedTagline.length > 200) {
      errors.tagline = "Ringkasan terlalu panjang";
    }
    if (trimmedDescription.length < 10) {
      errors.description = "Deskripsi minimal 10 karakter";
    } else if (trimmedDescription.length > 5000) {
      errors.description = "Deskripsi terlalu panjang";
    }
    if (!Number.isInteger(numericValue) || numericValue < 0) {
      errors.priceValue = "Nilai harga harus bilangan bulat dan tidak negatif";
    } else if (
      pricingMode === "DISCOUNT_PERCENT" &&
      (numericValue < 1 || numericValue > 100)
    ) {
      errors.priceValue = "Persentase diskon harus 1 sampai 100";
    }
    if (selectedCourseIds.length === 0) {
      errors.courses = "Pilih minimal satu kelas dalam paket";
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
        tagline: trimmedTagline,
        description: trimmedDescription,
        isFeatured,
        pricingMode,
        priceValue: numericValue,
        cardTheme,
        status,
        requirements: requirements
          .map((item) => item.trim())
          .filter(Boolean),
        courseIds: selectedCourseIds,
      };
      const endpoint =
        mode === "create"
          ? "/api/admin/packages"
          : `/api/admin/packages/${initial?.id}`;
      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menyimpan paket");
      }
      toast.success(
        mode === "create" ? "Paket berhasil dibuat" : "Perubahan disimpan",
        { description: data?.message },
      );
      router.push("/admin/paket");
      router.refresh();
    } catch (error) {
      toast.error("Gagal menyimpan paket", {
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
            label="ID paket"
            value={initial?.code ?? previewCode}
            readOnly
            aria-readonly="true"
          />
          <Input
            label="Nama paket"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              clearFieldError("title");
            }}
            placeholder="Contoh: Paket Web Dasar"
            error={fieldErrors.title}
            required
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input
            label="Harga normal"
            value={formatRupiah(normalPrice)}
            readOnly
            hint={`Otomatis dari total harga ${selectedCourseIds.length} kelas terpilih.`}
          />
          <Select
            label="Status"
            value={status}
            onValueChange={setStatus}
            options={PUBLISH_STATUS_OPTIONS.map((item) => ({ ...item }))}
          />
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
            Mode penyesuaian harga
          </p>
          <div
            role="group"
            aria-label="Mode penyesuaian harga"
            className="mt-2 grid gap-2 sm:grid-cols-3"
          >
            {PRICING_MODE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={pricingMode === option.value}
                onClick={() => setPricingMode(option.value)}
                className={cn(
                  "min-h-11 rounded-xl border px-3 py-2 text-sm font-medium transition-colors",
                  pricingMode === option.value
                    ? "border-ink bg-olive text-surface"
                    : "border-subtle bg-surface text-ink hover:border-ink",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted">
            Pilih Diskon (%) untuk potongan persen, atau Harga langsung untuk
            menetapkan harga paket.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input
            label={
              pricingMode === "DISCOUNT_NOMINAL"
                ? "Nilai potongan (Rp)"
                : pricingMode === "DISCOUNT_PERCENT"
                  ? "Diskon (%)"
                  : "Harga paket (Rp)"
            }
            type="number"
            min={pricingMode === "DISCOUNT_PERCENT" ? 1 : 1}
            max={pricingMode === "DISCOUNT_PERCENT" ? 100 : undefined}
            step={1}
            value={priceValue}
            onChange={(event) => {
              setPriceValue(event.target.value);
              clearFieldError("priceValue");
            }}
            required
            error={fieldErrors.priceValue}
            hint={
              pricingMode === "DISCOUNT_NOMINAL"
                ? "Mengurangi harga normal."
                : pricingMode === "DISCOUNT_PERCENT"
                  ? "Persentase 1 sampai 100."
                  : "Harga akhir yang dibayar siswa."
            }
          />
          <Input
            label="Harga paket akhir"
            value={formatRupiah(finalPrice)}
            readOnly
            hint="Dihitung otomatis dari mode harga dan nilai yang diisi."
          />
        </div>

        <Input
          containerClassName="mt-4"
          label="Ringkasan"
          value={tagline}
          onChange={(event) => {
            setTagline(event.target.value);
            clearFieldError("tagline");
          }}
          placeholder="Ringkasan singkat paket untuk katalog."
          error={fieldErrors.tagline}
          required
        />

        <Textarea
          containerClassName="mt-4"
          label="Deskripsi"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            clearFieldError("description");
          }}
          placeholder="Jelaskan isi dan keunggulan paket ini"
          error={fieldErrors.description}
          required
          rows={4}
        />

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Select
            label="Tema kartu"
            value={cardTheme}
            onValueChange={setCardTheme}
            options={CARD_THEME_OPTIONS.map((item) => ({ ...item }))}
          />
          <div className="flex items-center rounded-xl border border-subtle bg-cream px-4 py-3">
            <Switch
              className="w-full"
              checked={isFeatured}
              onCheckedChange={setIsFeatured}
              label="Tandai sebagai paket paling lengkap"
              description="Menampilkan badge PALING LENGKAP di katalog paket."
            />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Kelas dalam paket
            </h2>
            <p className="mt-1 text-sm text-muted">
              Kelas yang dipilih otomatis tersedia untuk pembeli paket.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setCourseModalOpen(true)}
          >
            + Tambah kelas
          </Button>
        </div>
        {fieldErrors.courses ? (
          <p role="alert" className="mt-3 text-xs text-[#a6261e]">
            {fieldErrors.courses}
          </p>
        ) : null}
        {selectedCourseIds.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-subtle px-4 py-6 text-center text-sm text-muted">
            Belum ada kelas dalam paket ini.
          </p>
        ) : (
          <ol className="mt-4 space-y-2">
            {selectedCourseIds.map((courseId, index) => {
              const course = courses.find((item) => item.id === courseId);
              return (
                <li
                  key={courseId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-cream px-4 py-2.5"
                >
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">
                    <span className="mr-2 text-muted">{index + 1}.</span>
                    {course?.title ?? "Kelas tidak ditemukan"}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeCourse(courseId)}
                    className="min-h-11 rounded-lg px-3 text-sm font-medium text-[#a6261e] underline underline-offset-4 hover:text-ink"
                  >
                    Hapus
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-3 text-xs text-muted">
          Harga normal dihitung dari harga efektif kelas yang dipilih. Potongan
          mengurangi harga normal, sedangkan harga paket adalah harga akhir
          yang dibayar siswa.
        </p>
      </section>

      <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Persyaratan
        </h2>
        <p className="mt-1 text-sm text-muted">
          Tampilkan persiapan yang perlu dimiliki siswa sebelum mengambil paket.
        </p>
        <div className="mt-4 space-y-2">
          {requirements.map((requirement, index) => (
            <div key={index} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <Input
                containerClassName="flex-1"
                label={`Syarat ${index + 1}`}
                value={requirement}
                onChange={(event) =>
                  updateRequirement(index, event.target.value)
                }
                placeholder="Contoh: Belum perlu pengalaman coding sebelumnya"
              />
              {requirements.length > 1 && (
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label={`Hapus syarat ${index + 1}`}
                  onClick={() =>
                    setRequirements((current) =>
                      current.filter((_, currentIndex) => currentIndex !== index),
                    )
                  }
                >
                  ×
                </Button>
              )}
            </div>
          ))}
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          onClick={() => setRequirements((current) => [...current, ""])}
        >
          + Tambah syarat
        </Button>
      </section>

      {mode === "edit" && initial && (
        <section className="rounded-2xl border border-[#f3c6c1] bg-[#fbe9e7] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#a6261e]">
                Hapus paket
              </h2>
              <p className="mt-1 text-sm text-[#7a2b25]">
                Tindakan ini permanen dan tidak bisa dibatalkan.
              </p>
            </div>
            <AdminConfirmButton
              label="Hapus paket"
              confirmTitle="Hapus paket ini?"
              confirmDescription={`Paket "${initial.title}" akan dihapus permanen.`}
              confirmLabel="Hapus paket"
              endpoint={`/api/admin/packages/${initial.id}`}
              method="DELETE"
              successMessage="Paket dihapus"
              redirectTo="/admin/paket"
              variant="danger"
              confirmVariant="danger"
              size="md"
            />
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/admin/paket"
          className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
        >
          Batal
        </Link>
        <Button type="submit" variant="coral" disabled={saving}>
          {saving
            ? "Menyimpan..."
            : mode === "create"
              ? "Simpan paket"
              : "Simpan perubahan"}
        </Button>
      </div>

      <Modal
        open={courseModalOpen}
        onOpenChange={setCourseModalOpen}
        title="Pilih kelas untuk paket"
        description="Klik Tambah untuk memasukkan kelas ke dalam paket."
        className="max-w-xl"
        footer={
          <Button variant="secondary" onClick={() => setCourseModalOpen(false)}>
            Selesai
          </Button>
        }
      >
        {availableCourses.length === 0 ? (
          <p className="rounded-xl border border-dashed border-subtle px-4 py-6 text-center text-sm text-muted">
            Semua kelas sudah masuk ke paket ini.
          </p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {availableCourses.map((course) => (
              <li
                key={course.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-cream px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {course.title}
                  </p>
                  <p className="text-xs text-muted">
                    {formatRupiah(course.discountPrice ?? course.price)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => addCourse(course.id)}
                >
                  Tambah
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </form>
  );
}
