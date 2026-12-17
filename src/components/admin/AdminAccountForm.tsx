"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AdminConfirmButton } from "@/components/admin";
import { Button, Input, Select, buttonVariants } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface AdminAccountInitial {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  status: string;
}

export interface AdminAccountFormProps {
  mode: "create" | "edit";
  previewCode?: string;
  initial?: AdminAccountInitial;
  isSelf?: boolean;
}

export function AdminAccountForm({
  mode,
  previewCode,
  initial,
  isSelf = false,
}: AdminAccountFormProps) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [role, setRole] = useState(initial?.role ?? "ADMIN");
  const [status, setStatus] = useState(initial?.status ?? "ACTIVE");
  const [password, setPassword] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"name" | "email" | "phone" | "password", string>>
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

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const errors: typeof fieldErrors = {};

    if (trimmedName.length < 2) {
      errors.name = "Nama minimal 2 karakter";
    } else if (trimmedName.length > 120) {
      errors.name = "Nama terlalu panjang";
    }
    if (!trimmedEmail) {
      errors.email = "Email wajib diisi";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Format email tidak valid";
    }
    if (trimmedPhone.length > 30) {
      errors.phone = "Nomor telepon terlalu panjang";
    }
    if (mode === "create" && !password) {
      errors.password = "Kata sandi wajib diisi";
    } else if (
      (mode === "create" || password) &&
      !/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)
    ) {
      errors.password = "Kata sandi minimal 8 karakter dengan huruf dan angka";
    }

    if (Object.values(errors).some(Boolean)) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      const payload =
        mode === "create"
          ? {
              name: name.trim(),
              email: email.trim(),
              phone: phone.trim(),
              role,
              password,
              sendEmail,
            }
          : {
              name: name.trim(),
              email: email.trim(),
              phone: phone.trim(),
              role,
              status,
              password,
              sendEmail,
            };
      const endpoint =
        mode === "create" ? "/api/admin/admins" : `/api/admin/admins/${initial?.id}`;
      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menyimpan admin");
      }
      toast.success(
        mode === "create" ? "Admin berhasil ditambahkan" : "Perubahan disimpan",
        { description: data?.message },
      );
      router.push("/admin/admin");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setErrorMessage(message);
      toast.error("Gagal menyimpan admin", { description: message });
    } finally {
      setSaving(false);
    }
  }

  const nextStatus = status === "ACTIVE" ? "INACTIVE" : "ACTIVE";

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
      <div className="space-y-5">
        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6"
          noValidate
        >
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Informasi admin
          </h2>
          <p className="mt-1 text-sm text-muted">
            {mode === "create"
              ? "Buat akun admin baru untuk tim Anda. Perubahan langsung berlaku setelah disimpan."
              : "Ubah data admin. Perubahan langsung berlaku setelah disimpan."}
          </p>

          {initial && (
            <Input
              containerClassName="mt-4"
              label="ID admin"
              value={initial.code}
              readOnly
              aria-readonly="true"
            />
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Input
              label="Nama lengkap"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearFieldError("name");
              }}
              placeholder="Contoh: Admin Demo"
              error={fieldErrors.name}
              required
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearFieldError("email");
              }}
              placeholder="nama@perusahaan.com"
              error={fieldErrors.email}
              required
            />
            <Input
              label="Nomor telepon"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                clearFieldError("phone");
              }}
              placeholder="+62 812 3456 7890"
              error={fieldErrors.phone}
            />
            <Select
              label="Peran"
              value={role}
              onValueChange={setRole}
              disabled={isSelf}
              options={[
                { value: "ADMIN", label: "Admin" },
                { value: "SUPER_ADMIN", label: "Admin utama" },
              ]}
              hint={
                isSelf
                  ? "Peran akun sendiri tidak dapat diubah."
                  : undefined
              }
            />
            {mode === "edit" && (
              <Select
                label="Status"
                value={status === "ACTIVE" ? "ACTIVE" : "INACTIVE"}
                onValueChange={setStatus}
                disabled={isSelf}
                options={[
                  { value: "ACTIVE", label: "Aktif" },
                  { value: "INACTIVE", label: "Nonaktif" },
                ]}
              />
            )}
            <Input
              containerClassName={mode === "edit" ? "" : "sm:col-span-2"}
              label={
                mode === "create"
                  ? "Kata sandi awal"
                  : "Kata sandi baru (opsional)"
              }
              type="password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError("password");
              }}
              error={fieldErrors.password}
              required={mode === "create"}
              minLength={8}
              autoComplete="new-password"
              hint="Minimal 8 karakter, kombinasi huruf dan angka."
            />
          </div>

          <label className="mt-4 flex min-h-11 items-start gap-3 rounded-xl border border-subtle bg-cream px-3.5 py-3">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(event) => setSendEmail(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#182218]"
            />
            <span className="text-sm text-ink">
              {mode === "create"
                ? "Kirim email pemberitahuan akun"
                : "Kirim email pemberitahuan perubahan"}
            </span>
          </label>

          {errorMessage && (
            <p role="alert" className="mt-3 text-sm text-[#a6261e]">
              {errorMessage}
            </p>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Link
              href="/admin/admin"
              className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
            >
              Batal
            </Link>
            <Button type="submit" variant="admin" disabled={saving}>
              {saving
                ? "Menyimpan..."
                : mode === "create"
                  ? "Simpan admin"
                  : "Simpan perubahan"}
            </Button>
          </div>
        </form>

        {mode === "edit" && initial && (
          <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Nonaktifkan atau hapus admin
            </h2>
            <p className="mt-1 text-sm text-muted">
              Menonaktifkan menghentikan akses admin tanpa menghapus data.
              Menghapus admin bersifat permanen.
            </p>
            {isSelf ? (
              <p className="mt-4 rounded-xl border border-subtle bg-cream px-3.5 py-3 text-sm text-muted">
                Kamu tidak dapat menonaktifkan atau menghapus akun sendiri.
              </p>
            ) : (
              <div className="mt-4 flex flex-wrap gap-3">
                <AdminConfirmButton
                  label={status === "ACTIVE" ? "Nonaktifkan" : "Aktifkan"}
                  confirmTitle={
                    status === "ACTIVE"
                      ? "Nonaktifkan akun admin?"
                      : "Aktifkan akun admin?"
                  }
                  confirmDescription={
                    status === "ACTIVE"
                      ? "Admin tidak bisa mengakses panel admin sampai diaktifkan kembali."
                      : "Admin akan bisa kembali mengakses panel admin."
                  }
                  confirmLabel={
                    status === "ACTIVE" ? "Nonaktifkan" : "Aktifkan"
                  }
                  endpoint={`/api/admin/admins/${initial.id}`}
                  method="PATCH"
                  body={{
                    name: name.trim() || initial.name,
                    email: email.trim() || initial.email,
                    phone: phone.trim(),
                    role,
                    status: nextStatus,
                    password: "",
                    sendEmail: false,
                  }}
                  successMessage={
                    status === "ACTIVE"
                      ? "Admin dinonaktifkan"
                      : "Admin diaktifkan"
                  }
                  variant="secondary"
                  confirmVariant={status === "ACTIVE" ? "danger" : "admin"}
                  size="md"
                  className="border-[#8a5a19] text-[#8a5a19]"
                />
                <AdminConfirmButton
                  label="Hapus admin"
                  confirmTitle="Hapus akun admin ini?"
                  confirmDescription={`Akun admin "${initial.name}" akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.`}
                  confirmLabel="Hapus admin"
                  endpoint={`/api/admin/admins/${initial.id}`}
                  method="DELETE"
                  successMessage="Admin berhasil dihapus"
                  redirectTo="/admin/admin"
                  variant="secondary"
                  confirmVariant="danger"
                  size="md"
                  className="border-[#a6261e] text-[#a6261e] hover:border-[#a6261e]"
                />
              </div>
            )}
          </section>
        )}
      </div>

      <aside className="rounded-2xl border border-subtle bg-surface p-5">
        <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
          Peran &amp; akses
        </h2>
        <p className="mt-2 text-sm text-muted">
          Admin bisa mengakses seluruh menu panel, kecuali mengatur admin lain.
        </p>
        <ul className="mt-4 space-y-2.5 text-sm text-ink">
          {[
            "Kelola siswa & pesanan",
            "Kelola kelas & paket",
            "Kelola kupon & sertifikat",
            "Lihat audit log",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-lime text-xs font-bold text-ink"
              >
                ✓
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 rounded-xl bg-sand px-3.5 py-3 text-xs text-ink">
          Hanya admin utama yang bisa menambah atau menonaktifkan admin lain.
        </div>
        {previewCode && mode === "create" && (
          <p className="mt-3 text-xs text-muted">
            Kode admin baru akan dibuat otomatis dengan format {previewCode.slice(0, 7)}XXXX.
          </p>
        )}
      </aside>
    </div>
  );
}
