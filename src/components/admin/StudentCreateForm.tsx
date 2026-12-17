"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Input, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface StudentCreateFormProps {
  previewCode: string;
}

export function StudentCreateForm({ previewCode }: StudentCreateFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setErrorMessage(null);
    if (password !== confirmPassword) {
      setErrorMessage("Konfirmasi kata sandi tidak sama");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          city: city.trim(),
          password,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string; id?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menambahkan siswa");
      }
      toast.success("Siswa berhasil ditambahkan", {
        description: data?.message,
      });
      if (data?.id) {
        router.push(`/admin/siswa/${data.id}`);
      } else {
        router.push("/admin/siswa");
      }
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setErrorMessage(message);
      toast.error("Gagal menambahkan siswa", { description: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="max-w-2xl space-y-6"
    >
      <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Informasi siswa
        </h2>
        <p className="mt-1 text-sm text-muted">
          Kode siswa dibuat otomatis dan akun langsung aktif setelah disimpan.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input
            label="Kode siswa"
            value={previewCode}
            readOnly
            aria-readonly="true"
          />
          <Input
            label="Nama lengkap"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Rina Pratama"
            required
          />
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nama@email.com"
            required
          />
          <Input
            label="Nomor WhatsApp (opsional)"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+62 812 3456 7890"
          />
          <Input
            label="Kota (opsional)"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Contoh: Bandung"
            containerClassName="sm:col-span-2"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Akun masuk siswa
        </h2>
        <p className="mt-1 text-sm text-muted">
          Minimal 8 karakter dengan kombinasi huruf dan angka.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Input
            label="Kata sandi"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
          <Input
            label="Konfirmasi kata sandi"
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </div>
        {errorMessage && (
          <p role="alert" className="mt-3 text-sm text-[#a6261e]">
            {errorMessage}
          </p>
        )}
      </section>

      <div className="flex flex-wrap justify-end gap-3">
        <Link
          href="/admin/siswa"
          className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
        >
          Batal
        </Link>
        <Button type="submit" variant="coral" disabled={saving}>
          {saving ? "Menyimpan..." : "Simpan siswa"}
        </Button>
      </div>
    </form>
  );
}
