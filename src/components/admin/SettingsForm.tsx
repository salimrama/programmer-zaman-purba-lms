"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Button, PasswordInput } from "@/components/ui";

export interface SettingsFormProps {
  initial: {
    prefAdminNewOrder: boolean;
    prefAdminPaymentReceived: boolean;
    prefAdminDailySummary: boolean;
  };
}

export function SettingsForm({ initial }: SettingsFormProps) {
  const router = useRouter();
  const [prefNewOrder, setPrefNewOrder] = useState(initial.prefAdminNewOrder);
  const [prefPaymentReceived, setPrefPaymentReceived] = useState(
    initial.prefAdminPaymentReceived,
  );
  const [prefDailySummary, setPrefDailySummary] = useState(
    initial.prefAdminDailySummary,
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [passwordErrors, setPasswordErrors] = useState<
    Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", string>>
  >({});
  const [saving, setSaving] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  function clearPasswordError(
    field: keyof typeof passwordErrors,
  ) {
    setPasswordErrors((current) =>
      current[field] ? { ...current, [field]: undefined } : current,
    );
  }

  async function saveNotificationPreferences() {
    const settingsResponse = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prefAdminNewOrder: prefNewOrder,
        prefAdminPaymentReceived: prefPaymentReceived,
        prefAdminDailySummary: prefDailySummary,
      }),
    });
    const settingsData = (await settingsResponse.json().catch(() => null)) as
      | { error?: string; message?: string }
      | null;
    if (!settingsResponse.ok) {
      throw new Error(settingsData?.error ?? "Gagal menyimpan pengaturan");
    }
    return settingsData;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || redirecting) {
      return;
    }
    setErrorMessage(null);

    const wantsPasswordChange = Boolean(
      currentPassword || newPassword || confirmPassword,
    );

    if (wantsPasswordChange) {
      const errors: typeof passwordErrors = {};
      if (!currentPassword) {
        errors.currentPassword = "Password saat ini wajib diisi";
      }
      if (!newPassword) {
        errors.newPassword = "Password baru wajib diisi";
      } else if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(newPassword)) {
        errors.newPassword =
          "Password minimal 8 karakter dengan kombinasi huruf dan angka";
      }
      if (!confirmPassword) {
        errors.confirmPassword = "Konfirmasi password baru wajib diisi";
      } else if (newPassword !== confirmPassword) {
        errors.confirmPassword = "Konfirmasi password baru tidak sama";
      }
      if (Object.values(errors).some(Boolean)) {
        setPasswordErrors(errors);
        return;
      }
    }
    setPasswordErrors({});

    setSaving(true);
    try {
      if (wantsPasswordChange) {
        const preferencesChanged =
          prefNewOrder !== initial.prefAdminNewOrder ||
          prefPaymentReceived !== initial.prefAdminPaymentReceived ||
          prefDailySummary !== initial.prefAdminDailySummary;
        if (preferencesChanged) {
          await saveNotificationPreferences();
        }

        const passwordResponse = await fetch("/api/admin/profile/password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currentPassword,
            newPassword,
            confirmPassword,
          }),
        });
        const passwordData = (await passwordResponse.json().catch(() => null)) as
          | {
              error?: string;
              message?: string;
              requiresReauth?: boolean;
              redirectTo?: string;
            }
          | null;
        if (!passwordResponse.ok) {
          throw new Error(passwordData?.error ?? "Gagal mengganti password");
        }

        const redirectUrl =
          typeof passwordData?.redirectTo === "string" &&
          passwordData.redirectTo.startsWith("/admin/masuk")
            ? passwordData.redirectTo
            : "/admin/masuk?alasan=password-diubah";
        setRedirecting(true);
        window.location.replace(redirectUrl);
        return;
      }

      const settingsData = await saveNotificationPreferences();
      toast.success("Pengaturan disimpan", {
        description: settingsData?.message,
      });
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setErrorMessage(message);
      toast.error("Gagal menyimpan pengaturan", { description: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Akun / Pengaturan"
        title="Pengaturan akun"
        description="Atur keamanan, notifikasi, dan preferensi akun."
        actions={
          <Button
            type="submit"
            form="admin-settings-form"
            variant="admin"
            disabled={saving || redirecting}
          >
            {redirecting
              ? "Mengalihkan..."
              : saving
                ? "Menyimpan..."
                : "Simpan perubahan"}
          </Button>
        }
      />

      <form
        id="admin-settings-form"
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-5"
        noValidate
      >
        <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Keamanan
          </h2>
          <p className="mt-1 text-sm text-muted">
            Kosongkan kolom password bila tidak ingin mengganti kata sandi.
          </p>
          <div className="mt-4 grid gap-4">
            <PasswordInput
              label="Password saat ini"
              value={currentPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                clearPasswordError("currentPassword");
              }}
              error={passwordErrors.currentPassword}
              autoComplete="current-password"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <PasswordInput
                label="Password baru"
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value);
                  clearPasswordError("newPassword");
                  clearPasswordError("confirmPassword");
                }}
                error={passwordErrors.newPassword}
                autoComplete="new-password"
              />
              <PasswordInput
                label="Konfirmasi password baru"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  clearPasswordError("confirmPassword");
                }}
                error={passwordErrors.confirmPassword}
                autoComplete="new-password"
                hint="Minimal 8 karakter, kombinasi huruf dan angka."
              />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            Notifikasi
          </h2>
          <div className="mt-4 space-y-2.5">
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-subtle bg-cream px-3.5 py-3">
              <input
                type="checkbox"
                checked={prefNewOrder}
                onChange={(event) => setPrefNewOrder(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#182218]"
              />
              <span>
                <span className="block text-sm font-medium text-ink">
                  Email pesanan baru
                </span>
                <span className="block text-xs text-muted">
                  Terima email saat ada pesanan baru masuk.
                </span>
              </span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-subtle bg-cream px-3.5 py-3">
              <input
                type="checkbox"
                checked={prefPaymentReceived}
                onChange={(event) =>
                  setPrefPaymentReceived(event.target.checked)
                }
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#182218]"
              />
              <span>
                <span className="block text-sm font-medium text-ink">
                  Email pembayaran masuk
                </span>
                <span className="block text-xs text-muted">
                  Terima email saat siswa mengunggah bukti pembayaran.
                </span>
              </span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-subtle bg-cream px-3.5 py-3">
              <input
                type="checkbox"
                checked={prefDailySummary}
                onChange={(event) => setPrefDailySummary(event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#182218]"
              />
              <span>
                <span className="block text-sm font-medium text-ink">
                  Ringkasan harian
                </span>
                <span className="block text-xs text-muted">
                  Terima ringkasan operasional harian pada pagi hari.
                </span>
              </span>
            </label>
          </div>
        </section>

        {errorMessage && (
          <p
            role="alert"
            className="rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-4 py-3 text-sm text-[#a6261e]"
          >
            {errorMessage}
          </p>
        )}

        <div className="rounded-xl bg-sand px-4 py-3 text-sm text-ink">
          Perubahan pengaturan langsung berlaku setelah disimpan.
        </div>
      </form>
    </div>
  );
}
