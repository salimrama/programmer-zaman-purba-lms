"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { CertCoordValue } from "@/app/admin/_lib/format";

export interface CertificateFormProps {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  initialPrefix: string;
  initialConfig: CertCoordValue;
}

type PointKey = "name" | "course" | "date" | "code";

const POINT_LABELS: Record<PointKey, string> = {
  name: "Nama siswa",
  course: "Nama kelas",
  date: "Tanggal terbit",
  code: "Kode sertifikat",
};

const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;

interface PointDraft {
  x: string;
  y: string;
  size: string;
  bgWidth: string;
  bgHeight: string;
}

export function CertificateForm({
  courseId,
  courseCode,
  courseTitle,
  initialPrefix,
  initialConfig,
}: CertificateFormProps) {
  const router = useRouter();
  const [prefix, setPrefix] = useState(initialPrefix);
  const [points, setPoints] = useState<Record<PointKey, PointDraft>>({
    name: {
      x: String(initialConfig.name.x),
      y: String(initialConfig.name.y),
      size: String(initialConfig.name.size),
      bgWidth: initialConfig.name.bgWidth
        ? String(initialConfig.name.bgWidth)
        : "",
      bgHeight: initialConfig.name.bgHeight
        ? String(initialConfig.name.bgHeight)
        : "",
    },
    course: {
      x: String(initialConfig.course.x),
      y: String(initialConfig.course.y),
      size: String(initialConfig.course.size),
      bgWidth: initialConfig.course.bgWidth
        ? String(initialConfig.course.bgWidth)
        : "",
      bgHeight: initialConfig.course.bgHeight
        ? String(initialConfig.course.bgHeight)
        : "",
    },
    date: {
      x: String(initialConfig.date.x),
      y: String(initialConfig.date.y),
      size: String(initialConfig.date.size),
      bgWidth: initialConfig.date.bgWidth
        ? String(initialConfig.date.bgWidth)
        : "",
      bgHeight: initialConfig.date.bgHeight
        ? String(initialConfig.date.bgHeight)
        : "",
    },
    code: {
      x: String(initialConfig.code.x),
      y: String(initialConfig.code.y),
      size: String(initialConfig.code.size),
      bgWidth: initialConfig.code.bgWidth
        ? String(initialConfig.code.bgWidth)
        : "",
      bgHeight: initialConfig.code.bgHeight
        ? String(initialConfig.code.bgHeight)
        : "",
    },
  });
  const [saving, setSaving] = useState(false);

  const today = useMemo(
    () =>
      new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date()),
    [],
  );

  function updatePoint(key: PointKey, field: keyof PointDraft, value: string) {
    setPoints((current) => ({
      ...current,
      [key]: { ...current[key], [field]: value },
    }));
  }

  function buildField(key: PointKey) {
    const draft = points[key];
    const field: {
      x: number;
      y: number;
      size: number;
      bgWidth?: number;
      bgHeight?: number;
    } = {
      x: Number(draft.x),
      y: Number(draft.y),
      size: Number(draft.size),
    };
    if (draft.bgWidth.trim() !== "") {
      field.bgWidth = Number(draft.bgWidth);
    }
    if (draft.bgHeight.trim() !== "") {
      field.bgHeight = Number(draft.bgHeight);
    }
    return field;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      const payload = {
        certPrefix: prefix.trim(),
        name: buildField("name"),
        course: buildField("course"),
        date: buildField("date"),
        code: buildField("code"),
      };
      const response = await fetch(
        `/api/admin/courses/${courseId}/certificate`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error || "Gagal menyimpan sertifikat");
      }
      toast.success("Sertifikat kelas disimpan", {
        description: data?.message,
      });
      router.push(`/admin/kelas/${courseId}/edit`);
      router.refresh();
    } catch (error) {
      toast.error("Gagal menyimpan sertifikat", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setSaving(false);
    }
  }

  const previewSample: Record<PointKey, string> = {
    name: "Nama Siswa",
    course: courseTitle || "Nama Kelas",
    date: today,
    code: `${(prefix || "PZP-KLS").toUpperCase()}-0001`,
  };

  const previewStyle: Record<PointKey, string> = {
    name: "font-serif font-semibold",
    course: "font-serif",
    date: "",
    code: "",
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start"
    >
      <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Informasi sertifikat
        </h2>
        <p className="mt-1 text-sm text-muted">
          Nomor urut dibuat otomatis dari awalan kode sertifikat. Koordinat
          mengikuti lembar PDF dalam satuan poin (pt) dari sudut kiri atas.
          Ukuran kotak penutup opsional dipakai untuk menutup teks placeholder
          sebelum menulis teks baru.
        </p>

        <div className="mt-4 rounded-xl border border-subtle bg-cream p-3.5 text-sm">
          <p className="font-medium text-ink">
            {courseCode} · {courseTitle}
          </p>
          <p className="mt-1 text-xs text-muted">
            Template acuan: A4 lanskap 842 x 595 pt. Sesuaikan koordinat bila
            template memiliki ukuran berbeda. Isi lebar dan tinggi kotak
            penutup bila teks placeholder pada template berupa teks statis.
          </p>
        </div>

        <div className="mt-4">
          <Input
            label="Awalan kode sertifikat"
            value={prefix}
            onChange={(event) => setPrefix(event.target.value.toUpperCase())}
            placeholder="Contoh: PZP-GO-2026"
            hint="Huruf, angka, dan tanda hubung."
            required
          />
        </div>

        <div className="mt-5 space-y-4">
          {(Object.keys(POINT_LABELS) as PointKey[]).map((key) => (
            <fieldset
              key={key}
              className="rounded-xl border border-subtle bg-cream p-4"
            >
              <legend className="px-1 text-sm font-medium text-ink">
                {POINT_LABELS[key]}
              </legend>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <Input
                  label={`${POINT_LABELS[key]} X`}
                  type="number"
                  min={0}
                  step={1}
                  value={points[key].x}
                  onChange={(event) =>
                    updatePoint(key, "x", event.target.value)
                  }
                  required
                />
                <Input
                  label={`${POINT_LABELS[key]} Y`}
                  type="number"
                  min={0}
                  step={1}
                  value={points[key].y}
                  onChange={(event) =>
                    updatePoint(key, "y", event.target.value)
                  }
                  required
                />
                <Input
                  label={`${POINT_LABELS[key]} ukuran`}
                  type="number"
                  min={4}
                  max={200}
                  step={1}
                  value={points[key].size}
                  onChange={(event) =>
                    updatePoint(key, "size", event.target.value)
                  }
                  required
                />
                <Input
                  label={`Lebar kotak penutup ${POINT_LABELS[key]}`}
                  type="number"
                  min={0}
                  max={5000}
                  step={1}
                  value={points[key].bgWidth}
                  onChange={(event) =>
                    updatePoint(key, "bgWidth", event.target.value)
                  }
                  placeholder="Opsional"
                />
                <Input
                  label={`Tinggi kotak penutup ${POINT_LABELS[key]}`}
                  type="number"
                  min={0}
                  max={5000}
                  step={1}
                  value={points[key].bgHeight}
                  onChange={(event) =>
                    updatePoint(key, "bgHeight", event.target.value)
                  }
                  placeholder="Opsional"
                />
              </div>
            </fieldset>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Link
            href={`/admin/kelas/${courseId}/edit`}
            className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
          >
            Batal
          </Link>
          <Button type="submit" variant="admin" disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan sertifikat"}
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Pratinjau sertifikat
        </h2>
        <p className="mt-1 text-sm text-muted">
          Pratinjau skematis A4 lanskap. Posisi teks dan kotak penutup mengikuti
          koordinat yang diisi.
        </p>
        <div
          className="relative mt-4 w-full overflow-hidden rounded-lg border border-subtle bg-white"
          style={{ aspectRatio: `${PAGE_WIDTH} / ${PAGE_HEIGHT}` }}
        >
          {(Object.keys(POINT_LABELS) as PointKey[]).map((key) => {
            const draft = points[key];
            const x = Number(draft.x) || 0;
            const y = Number(draft.y) || 0;
            const size = Number(draft.size) || 12;
            const bgWidth = Number(draft.bgWidth);
            const bgHeight = Number(draft.bgHeight);
            const hasBox = bgWidth > 0 && bgHeight > 0;
            const left = `${Math.min(Math.max((x / PAGE_WIDTH) * 100, 0), 100)}%`;
            const top = `${Math.min(Math.max((y / PAGE_HEIGHT) * 100, 0), 100)}%`;
            if (hasBox) {
              return (
                <div
                  key={key}
                  className="absolute flex items-center overflow-hidden border border-dashed border-subtle bg-[#FAF9F5] px-1 text-ink"
                  style={{
                    left,
                    top,
                    width: `${Math.min((bgWidth / PAGE_WIDTH) * 100, 100)}%`,
                    height: `${Math.min((bgHeight / PAGE_HEIGHT) * 100, 100)}%`,
                  }}
                >
                  <span
                    className={cn(
                      "whitespace-nowrap leading-none",
                      previewStyle[key],
                    )}
                    style={{
                      fontSize: `${Math.min(Math.max(size * 0.42, 8), 28)}px`,
                    }}
                  >
                    {previewSample[key]}
                  </span>
                </div>
              );
            }
            return (
              <span
                key={key}
                className={cn(
                  "absolute max-w-[90%] whitespace-nowrap text-ink",
                  previewStyle[key],
                )}
                style={{
                  left,
                  top,
                  fontSize: `${Math.min(Math.max(size * 0.42, 8), 28)}px`,
                }}
              >
                {previewSample[key]}
              </span>
            );
          })}
        </div>
        <div className="mt-4 rounded-xl border border-subtle bg-cream p-3.5 text-xs text-muted">
          Nomor berurutan dari kode yang dimasukkan, mis.{" "}
          {prefix || "PZP-KLS"}-0001. Status Terbit kelas dapat dipilih setelah
          pengaturan ini disimpan.
        </div>
      </section>
    </form>
  );
}
