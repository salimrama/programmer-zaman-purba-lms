"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button, Input, Modal, PasswordInput } from "@/components/ui";
import { getInitials } from "@/lib/utils";

export interface ProfileClientProps {
  admin: {
    id: string;
    code: string;
    name: string;
    email: string;
    phone: string | null;
    city: string | null;
    role: string;
    status: string;
    joinedLabel: string;
  };
  security: {
    passwordUpdatedLabel: string;
    sessionCount: number;
  };
}

export function ProfileClient({ admin, security }: ProfileClientProps) {
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [name, setName] = useState(admin.name);
  const [phone, setPhone] = useState(admin.phone ?? "");
  const [city, setCity] = useState(admin.city ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileFieldErrors, setProfileFieldErrors] = useState<
    Partial<Record<"name" | "phone" | "city" | "currentPassword", string>>
  >({});
  const [profileSaving, setProfileSaving] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<
    Partial<Record<"oldPassword" | "newPassword" | "confirmPassword", string>>
  >({});
  const [passwordSaving, setPasswordSaving] = useState(false);

  function clearProfileFieldError(
    field: keyof typeof profileFieldErrors,
  ) {
    setProfileFieldErrors((current) =>
      current[field] ? { ...current, [field]: undefined } : current,
    );
  }

  function clearPasswordFieldError(
    field: keyof typeof passwordFieldErrors,
  ) {
    setPasswordFieldErrors((current) =>
      current[field] ? { ...current, [field]: undefined } : current,
    );
  }

  function openProfileModal() {
    setName(admin.name);
    setPhone(admin.phone ?? "");
    setCity(admin.city ?? "");
    setCurrentPassword("");
    setProfileError(null);
    setProfileFieldErrors({});
    setProfileOpen(true);
  }

  function openPasswordModal() {
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError(null);
    setPasswordFieldErrors({});
    setPasswordOpen(true);
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileSaving) {
      return;
    }
    setProfileError(null);

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const trimmedCity = city.trim();
    const errors: typeof profileFieldErrors = {};
    if (trimmedName.length < 2) {
      errors.name = "Nama minimal 2 karakter";
    } else if (trimmedName.length > 120) {
      errors.name = "Nama terlalu panjang";
    }
    if (trimmedPhone.length > 30) {
      errors.phone = "Nomor telepon terlalu panjang";
    }
    if (trimmedCity.length > 80) {
      errors.city = "Kota terlalu panjang";
    }
    if (!currentPassword) {
      errors.currentPassword =
        "Masukkan kata sandi saat ini untuk menyimpan perubahan";
    }
    if (Object.values(errors).some(Boolean)) {
      setProfileFieldErrors(errors);
      return;
    }
    setProfileFieldErrors({});
    setProfileSaving(true);
    try {
      const response = await fetch("/api/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          phone: trimmedPhone,
          city: trimmedCity,
          currentPassword,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        const message = data?.error ?? "Gagal memperbarui profil";
        if (/sandi|password/i.test(message)) {
          setProfileFieldErrors({ currentPassword: message });
          return;
        }
        throw new Error(message);
      }
      toast.success("Profil diperbarui", { description: data?.message });
      setProfileOpen(false);
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setProfileError(message);
      toast.error("Gagal memperbarui profil", { description: message });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordSaving) {
      return;
    }
    setPasswordError(null);

    const errors: typeof passwordFieldErrors = {};
    if (!oldPassword) {
      errors.oldPassword = "Kata sandi saat ini wajib diisi";
    }
    if (!newPassword) {
      errors.newPassword = "Kata sandi baru wajib diisi";
    } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(newPassword)) {
      errors.newPassword =
        "Kata sandi minimal 8 karakter dengan huruf dan angka";
    }
    if (!confirmPassword) {
      errors.confirmPassword = "Konfirmasi kata sandi wajib diisi";
    } else if (newPassword !== confirmPassword) {
      errors.confirmPassword = "Konfirmasi kata sandi baru tidak sama";
    }
    if (Object.values(errors).some(Boolean)) {
      setPasswordFieldErrors(errors);
      return;
    }
    setPasswordFieldErrors({});
    setPasswordSaving(true);
    try {
      const response = await fetch("/api/admin/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: oldPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | {
            error?: string;
            message?: string;
            requiresReauth?: boolean;
            redirectTo?: string;
          }
        | null;
      if (!response.ok) {
        const message = data?.error ?? "Gagal mengganti kata sandi";
        if (/saat ini|current/i.test(message)) {
          setPasswordFieldErrors({ oldPassword: message });
          return;
        }
        throw new Error(message);
      }
      if (data?.requiresReauth) {
        const redirectUrl =
          typeof data.redirectTo === "string" &&
          data.redirectTo.startsWith("/admin/masuk")
            ? data.redirectTo
            : "/admin/masuk?alasan=password-diubah";
        setPasswordOpen(false);
        window.location.replace(redirectUrl);
        return;
      }
      toast.success("Kata sandi diperbarui", { description: data?.message });
      setPasswordOpen(false);
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setPasswordError(message);
      toast.error("Gagal mengganti kata sandi", { description: message });
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Akun / Profil"
        title="Profil admin"
        description="Informasi akun yang sedang dipakai."
        actions={
          <Button variant="secondary" onClick={openProfileModal}>
            Ubah profil
          </Button>
        }
      />

      <section className="rounded-2xl border border-subtle bg-surface p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden="true"
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-olive font-serif text-xl font-semibold text-surface"
            >
              {getInitials(admin.name)}
            </span>
            <div className="min-w-0">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                {admin.name}
              </h2>
              <p className="mt-0.5 break-words text-sm text-muted">
                {admin.email}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                <StatusBadge value={admin.role} />
                <span className="rounded-lg border border-subtle bg-cream px-2.5 py-1">
                  Bergabung {admin.joinedLabel}
                </span>
              </div>
            </div>
          </div>
          <StatusBadge value={admin.status} />
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
        <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Data profil
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Input
              containerClassName="sm:col-span-2"
              label="ID admin"
              value={admin.code}
              readOnly
              aria-readonly="true"
            />
            <Input
              label="Nama lengkap"
              value={admin.name}
              readOnly
              aria-readonly="true"
            />
            <Input
              label="Email"
              value={admin.email}
              readOnly
              aria-readonly="true"
            />
            <Input
              label="Nomor telepon"
              value={admin.phone || "Belum diisi"}
              readOnly
              aria-readonly="true"
            />
            <Input
              label="Kota"
              value={admin.city || "Belum diisi"}
              readOnly
              aria-readonly="true"
            />
            <Input
              containerClassName="sm:col-span-2"
              label="Peran"
              value={admin.role === "SUPER_ADMIN" ? "Admin utama" : "Admin"}
              readOnly
              aria-readonly="true"
            />
          </div>
          <div className="mt-5 flex justify-end">
            <Button variant="admin" onClick={openProfileModal}>
              Ubah profil
            </Button>
          </div>
        </section>

        <section className="rounded-2xl border border-subtle bg-surface p-5">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Keamanan akun
          </h2>
          <p className="mt-1 text-sm text-muted">
            Kata sandi terakhir diubah {security.passwordUpdatedLabel}.
          </p>
          <div className="mt-4 flex items-center justify-between gap-3 border-b border-subtle pb-4">
            <span className="text-sm font-medium text-ink">Password</span>
            <Button variant="secondary" size="sm" onClick={openPasswordModal}>
              Ganti password
            </Button>
          </div>
          <div className="mt-4">
            <p className="text-sm font-medium text-ink">Sesi aktif</p>
            <p className="mt-1 text-xs text-muted">
              {security.sessionCount.toLocaleString("id-ID")} sesi login
              tercatat untuk akun ini.
            </p>
          </div>
          <div className="mt-4 rounded-xl bg-sand px-3.5 py-3 text-xs text-ink">
            Hubungi admin utama jika email akun perlu diubah.
          </div>
        </section>
      </div>

      <Modal
        open={profileOpen}
        onOpenChange={(open) => {
          if (!profileSaving) {
            setProfileOpen(open);
          }
        }}
        title="Ubah profil"
        className="max-w-lg"
      >
        <form
          onSubmit={(event) => void handleProfileSubmit(event)}
          noValidate
        >
          <div className="space-y-4">
            <Input
              label="ID admin"
              value={admin.code}
              readOnly
              aria-readonly="true"
            />
            <Input
              label="Nama lengkap"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearProfileFieldError("name");
              }}
              error={profileFieldErrors.name}
              required
            />
            <Input
              label="Email"
              value={admin.email}
              readOnly
              aria-readonly="true"
              hint="Hubungi admin utama jika email akun perlu diubah."
            />
            <Input
              label="Nomor telepon"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                clearProfileFieldError("phone");
              }}
              placeholder="+62 812 3456 7890"
              error={profileFieldErrors.phone}
            />
            <Input
              label="Kota"
              value={city}
              onChange={(event) => {
                setCity(event.target.value);
                clearProfileFieldError("city");
              }}
              placeholder="Contoh: Bandung"
              error={profileFieldErrors.city}
            />
            <PasswordInput
              label="Password"
              value={currentPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                clearProfileFieldError("currentPassword");
              }}
              hint="Masukkan password akun untuk menyimpan perubahan."
              error={profileFieldErrors.currentPassword}
              required
              autoComplete="current-password"
            />
          </div>
          {profileError && (
            <p role="alert" className="mt-4 text-sm text-[#a6261e]">
              {profileError}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setProfileOpen(false)}
              disabled={profileSaving}
            >
              Batal
            </Button>
            <Button type="submit" variant="admin" disabled={profileSaving}>
              {profileSaving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={passwordOpen}
        onOpenChange={(open) => {
          if (!passwordSaving) {
            setPasswordOpen(open);
          }
        }}
        title="Ganti password"
      >
        <form
          onSubmit={(event) => void handlePasswordSubmit(event)}
          noValidate
        >
          <div className="space-y-4">
            <PasswordInput
              label="Password saat ini"
              value={oldPassword}
              onChange={(event) => {
                setOldPassword(event.target.value);
                clearPasswordFieldError("oldPassword");
              }}
              error={passwordFieldErrors.oldPassword}
              required
              autoComplete="current-password"
            />
            <PasswordInput
              label="Password baru"
              value={newPassword}
              onChange={(event) => {
                setNewPassword(event.target.value);
                clearPasswordFieldError("newPassword");
                clearPasswordFieldError("confirmPassword");
              }}
              error={passwordFieldErrors.newPassword}
              required
              minLength={8}
              autoComplete="new-password"
            />
            <PasswordInput
              label="Konfirmasi password baru"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                clearPasswordFieldError("confirmPassword");
              }}
              required
              minLength={8}
              autoComplete="new-password"
              hint="Minimal 8 karakter, kombinasi huruf dan angka."
              error={passwordFieldErrors.confirmPassword}
            />
          </div>
          {passwordError && (
            <p role="alert" className="mt-4 text-sm text-[#a6261e]">
              {passwordError}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setPasswordOpen(false)}
              disabled={passwordSaving}
            >
              Batal
            </Button>
            <Button type="submit" variant="admin" disabled={passwordSaving}>
              {passwordSaving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
