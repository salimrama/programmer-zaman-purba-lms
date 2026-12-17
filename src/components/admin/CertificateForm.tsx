"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CertificateTemplate } from "@/components/certificate/CertificateTemplate";
import { Button, Input, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface CertificateFormProps {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  initialPrefix: string;
}

export function CertificateForm({
  courseId,
  courseCode,
  courseTitle,
  initialPrefix,
}: CertificateFormProps) {
  const router = useRouter();
  const [prefix, setPrefix] = useState(initialPrefix);
  const [saving, setSaving] = useState(false);

  const today = useMemo(
    () =>
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date()),
    [],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      const payload = {
        certPrefix: prefix.trim(),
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

  const previewCode = `${(prefix || "PZP-KLS").toUpperCase()}-0001`;

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)] xl:items-start"
    >
      <section className="min-w-0 rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Informasi sertifikat
        </h2>
        <p className="mt-1 text-sm text-muted">
          Nomor urut dibuat otomatis dari awalan kode sertifikat. Template
          sertifikat menggunakan desain HTML/SVG A4 lanskap resmi Programmer
          Zaman Purba.
        </p>

        <div className="mt-4 rounded-xl border border-subtle bg-cream p-3.5 text-sm">
          <p className="font-medium text-ink">
            {courseCode} · {courseTitle}
          </p>
          <p className="mt-1 text-xs text-muted">
            Nama siswa, nama kelas, tanggal terbit, dan kode sertifikat akan
            diisi otomatis saat siswa menyelesaikan seluruh materi kelas.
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

        <div className="mt-4 rounded-xl border border-subtle bg-cream p-3.5 text-xs text-muted">
          Nomor berurutan dari kode yang dimasukkan, mis.{" "}
          <span className="font-medium text-ink">{previewCode}</span>. Status
          Terbit kelas dapat dipilih setelah pengaturan ini disimpan.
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

      <section className="min-w-0 rounded-2xl border border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Pratinjau sertifikat
        </h2>
        <p className="mt-1 text-sm text-muted">
          Pratinjau langsung template A4 lanskap yang akan diunduh siswa.
        </p>
        <div className="mt-4 min-w-0">
          <CertificateTemplate
            studentName="Nama Siswa"
            courseName={courseTitle || "Nama Kelas"}
            issueDate={today}
            certificateCode={previewCode}
          />
        </div>
      </section>
    </form>
  );
}
