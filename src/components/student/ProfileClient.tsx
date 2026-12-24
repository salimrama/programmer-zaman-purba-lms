"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import QRCode from "qrcode";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Input,
  Modal,
  Switch,
  buttonVariants,
} from "@/components/ui";
import { cn, getInitials } from "@/lib/utils";
import { buildFileUrl } from "@/components/student/utils";

export interface ProfileClientProps {
  profile: {
    id: string;
    code: string;
    name: string;
    email: string;
    image: string | null;
    phone: string;
    city: string;
    role: string;
    emailVerified: boolean;
    twoFactorEnabled: boolean;
    prefWeeklySummary: boolean;
    prefPromo: boolean;
    joinedLabel: string;
    activeCourseCount: number;
    orderCount: number;
    certificateCount: number;
  };
}

interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoComplete?: string;
  placeholder?: string;
  inputMode?: "text" | "numeric";
  maxLength?: number;
}

function PasswordInput({
  id,
  label,
  value,
  onChange,
  error,
  autoComplete,
  placeholder,
  inputMode,
  maxLength,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          inputMode={inputMode}
          maxLength={maxLength}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "w-full rounded-xl border bg-surface px-3.5 py-2.5 pr-12 text-sm text-ink placeholder:text-[#8e948c] focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
            error ? "border-[#a6261e]" : "border-subtle",
          )}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={
            visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
          }
          className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Eye aria-hidden="true" className="h-4 w-4" />
          )}
        </button>
      </div>
      {error && (
        <p id={errorId} className="text-xs text-[#a6261e]">
          {error}
        </p>
      )}
    </div>
  );
}

function getPasswordStrength(password: string) {
  if (!password) {
    return 0;
  }
  let score = 0;
  if (password.length >= 8) {
    score += 1;
  }
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) {
    score += 1;
  }
  if (/\d/.test(password)) {
    score += 1;
  }
  if (/[^A-Za-z0-9]/.test(password)) {
    score += 1;
  }
  if (password.length < 8) {
    score = Math.min(score, 1);
  }
  return Math.min(score, 4);
}

function getPasswordStrengthLabel(password: string, score: number) {
  if (!password) {
    return "Gunakan minimal 8 karakter dengan huruf dan angka.";
  }
  if (score <= 1) {
    return "Lemah, gunakan minimal 8 karakter dengan huruf dan angka.";
  }
  if (score === 2) {
    return "Cukup, tambahkan huruf besar atau simbol agar lebih aman.";
  }
  if (score === 3) {
    return "Kuat, tambahkan simbol untuk melengkapi.";
  }
  return "Kuat, campuran huruf besar, kecil, angka, dan simbol.";
}

function extractTotpSecret(totpURI: string) {
  try {
    const url = new URL(totpURI);
    return url.searchParams.get("secret") ?? "";
  } catch {
    const match = totpURI.match(/[?&]secret=([^&]+)/i);
    return match?.[1] ? decodeURIComponent(match[1]) : "";
  }
}

function formatSecret(secret: string) {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

function getAuthResponseMessage(payload: unknown) {
  if (!payload || typeof payload !== "object") {
    return "";
  }
  const candidate = payload as {
    message?: string;
    error?: string;
    code?: string;
  };
  return candidate.message ?? candidate.error ?? "";
}

export function ProfileClient({ profile: initialProfile }: ProfileClientProps) {
  const router = useRouter();
  const [profile, setProfile] = useState(initialProfile);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    buildFileUrl(initialProfile.image),
  );
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [personalOpen, setPersonalOpen] = useState(false);
  const [personalName, setPersonalName] = useState(initialProfile.name);
  const [personalPhone, setPersonalPhone] = useState(initialProfile.phone);
  const [personalCity, setPersonalCity] = useState(initialProfile.city);
  const [personalErrors, setPersonalErrors] = useState<{
    name?: string;
    phone?: string;
    city?: string;
    general?: string;
  }>({});
  const [personalSaving, setPersonalSaving] = useState(false);

  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
    general?: string;
  }>({});
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [twoFactorOpen, setTwoFactorOpen] = useState(false);
  const [twoFactorStep, setTwoFactorStep] = useState<
    "password" | "verify" | "disable"
  >("password");
  const [twoFactorDisableMethod, setTwoFactorDisableMethod] = useState<
    "totp" | "backup"
  >("totp");
  const [twoFactorPassword, setTwoFactorPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [totpData, setTotpData] = useState<{
    totpURI: string;
    backupCodes: string[];
  } | null>(null);
  const [totpQrDataUrl, setTotpQrDataUrl] = useState<string | null>(null);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [twoFactorBusy, setTwoFactorBusy] = useState(false);

  const [savingPref, setSavingPref] = useState<
    "prefWeeklySummary" | "prefPromo" | null
  >(null);

  const strength = getPasswordStrength(newPassword);

  function openPersonalModal() {
    setPersonalName(profile.name);
    setPersonalPhone(profile.phone);
    setPersonalCity(profile.city);
    setPersonalErrors({});
    setPersonalOpen(true);
  }

  function openPasswordModal() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordErrors({});
    setPasswordOpen(true);
  }

  useEffect(() => {
    if (twoFactorStep !== "verify" || !totpData?.totpURI) {
      return;
    }
    let active = true;
    QRCode.toDataURL(totpData.totpURI, {
      width: 220,
      margin: 1,
      color: { dark: "#182218", light: "#FAF9F5" },
    })
      .then((dataUrl) => {
        if (active) {
          setTotpQrDataUrl(dataUrl);
        }
      })
      .catch(() => {
        if (active) {
          setTotpQrDataUrl(null);
        }
      });
    return () => {
      active = false;
    };
  }, [totpData, twoFactorStep]);

  function resetTwoFactorState() {
    setTwoFactorStep("password");
    setTwoFactorDisableMethod("totp");
    setTwoFactorPassword("");
    setTwoFactorCode("");
    setTotpData(null);
    setTotpQrDataUrl(null);
    setTwoFactorError(null);
    setTwoFactorBusy(false);
  }

  function handleTwoFactorOpenChange(open: boolean) {
    setTwoFactorOpen(open);
    if (!open) {
      resetTwoFactorState();
    }
  }

  function openTwoFactorModal(mode: "enable" | "disable") {
    resetTwoFactorState();
    setTwoFactorStep(mode === "enable" ? "password" : "disable");
    setTwoFactorOpen(true);
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) {
      return;
    }

    setAvatarError(null);

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setAvatarError("Format foto harus JPG, PNG, atau WEBP");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError("Ukuran foto maksimal 2 MB");
      return;
    }

    setAvatarUploading(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file, file.name);
      const response = await fetch("/api/profile/avatar", {
        method: "POST",
        credentials: "include",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            image?: string;
            imageUrl?: string;
            error?: string;
            success?: boolean;
          }
        | null;
      if (!response.ok || !payload?.imageUrl || !payload.image) {
        throw new Error(payload?.error ?? "Gagal mengunggah foto profil");
      }
      setAvatarUrl(payload.imageUrl);
      setProfile((current) => ({
        ...current,
        image: payload.image ?? current.image,
      }));
      toast.success("Foto profil diperbarui");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal mengunggah foto profil";
      setAvatarError(message);
      toast.error("Gagal mengunggah foto", { description: message });
    } finally {
      setAvatarUploading(false);
    }
  }

  async function handlePersonalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (personalSaving) {
      return;
    }

    const errors: typeof personalErrors = {};
    const nameValue = personalName.trim();
    const phoneValue = personalPhone.trim();
    const cityValue = personalCity.trim();

    if (nameValue.length < 2) {
      errors.name = "Nama minimal 2 karakter";
    }
    if (
      phoneValue.length > 0 &&
      !/^[0-9+\-\s()]*$/.test(phoneValue)
    ) {
      errors.phone =
        "Nomor WhatsApp hanya boleh berisi angka, spasi, tanda hubung, dan tanda plus";
    }
    if (phoneValue.length > 25) {
      errors.phone = "Nomor WhatsApp maksimal 25 karakter";
    }
    if (cityValue.length > 60) {
      errors.city = "Nama kota maksimal 60 karakter";
    }

    if (Object.keys(errors).length > 0) {
      setPersonalErrors(errors);
      return;
    }

    setPersonalSaving(true);
    setPersonalErrors({});
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: nameValue,
          phone: phoneValue,
          city: cityValue,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            user?: { name?: string; phone?: string | null; city?: string | null };
            error?: string;
          }
        | null;
      if (!response.ok || !payload?.user) {
        throw new Error(payload?.error ?? "Gagal menyimpan data pribadi");
      }
      setProfile((current) => ({
        ...current,
        name: payload.user?.name ?? nameValue,
        phone: payload.user?.phone ?? "",
        city: payload.user?.city ?? "",
      }));
      setPersonalOpen(false);
      toast.success("Data pribadi berhasil disimpan");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal menyimpan data pribadi";
      setPersonalErrors({ general: message });
      toast.error("Gagal menyimpan data pribadi", { description: message });
    } finally {
      setPersonalSaving(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordSaving) {
      return;
    }

    const errors: typeof passwordErrors = {};
    if (!currentPassword) {
      errors.current = "Kata sandi saat ini wajib diisi";
    }
    if (newPassword.length < 8) {
      errors.next = "Kata sandi baru minimal 8 karakter";
    } else if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      errors.next = "Kata sandi baru harus memuat huruf dan angka";
    }
    if (confirmPassword !== newPassword) {
      errors.confirm = "Ulangi kata sandi baru harus sama";
    }

    if (Object.keys(errors).length > 0) {
      setPasswordErrors(errors);
      return;
    }

    setPasswordSaving(true);
    setPasswordErrors({});
    try {
      const response = await fetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { success?: boolean; error?: string }
        | null;
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Gagal mengubah kata sandi");
      }
      setPasswordOpen(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Kata sandi berhasil diubah");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal mengubah kata sandi";
      setPasswordErrors({ general: message });
      toast.error("Gagal mengubah kata sandi", { description: message });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleTwoFactorPasswordSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (twoFactorBusy) {
      return;
    }
    if (!twoFactorPassword) {
      setTwoFactorError("Kata sandi wajib diisi");
      return;
    }
    if (twoFactorStep === "disable") {
      const codeValue = twoFactorCode.trim();
      if (twoFactorDisableMethod === "totp" && !/^\d{6}$/.test(codeValue)) {
        setTwoFactorError("Kode verifikasi harus 6 digit angka");
        return;
      }
      if (
        twoFactorDisableMethod === "backup" &&
        !/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/.test(codeValue)
      ) {
        setTwoFactorError("Masukkan kode cadangan dengan format xxxxx-xxxxx");
        return;
      }
    }

    setTwoFactorBusy(true);
    setTwoFactorError(null);

    try {
      if (twoFactorStep === "disable") {
        const verifyEndpoint =
          twoFactorDisableMethod === "totp"
            ? "/api/auth/two-factor/verify-totp"
            : "/api/auth/two-factor/verify-backup-code";
        const verifyResponse = await fetch(verifyEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ code: twoFactorCode.trim() }),
        });
        const verifyPayload: unknown = await verifyResponse
          .json()
          .catch(() => null);
        if (!verifyResponse.ok) {
          const message = getAuthResponseMessage(verifyPayload);
          const lowerMessage = message.toLowerCase();
          if (
            verifyResponse.status === 429 ||
            lowerMessage.includes("locked") ||
            lowerMessage.includes("too many")
          ) {
            throw new Error(
              "Terlalu banyak percobaan. Tunggu beberapa saat, lalu coba lagi.",
            );
          }
          if (twoFactorDisableMethod === "backup") {
            throw new Error(
              "Kode cadangan tidak valid atau sudah pernah dipakai",
            );
          }
          throw new Error(
            "Kode verifikasi tidak valid. Periksa kembali kode di aplikasi autentikator",
          );
        }

        const response = await fetch("/api/auth/two-factor/disable", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ password: twoFactorPassword }),
        });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message = getAuthResponseMessage(payload);
          if (message.toLowerCase().includes("invalid password")) {
            throw new Error("Kata sandi saat ini tidak sesuai");
          }
          throw new Error(
            message || "Gagal menonaktifkan verifikasi dua langkah",
          );
        }
        setProfile((current) => ({
          ...current,
          twoFactorEnabled: false,
        }));
        handleTwoFactorOpenChange(false);
        toast.success("Verifikasi dua langkah dinonaktifkan");
        router.refresh();
        return;
      }

      const response = await fetch("/api/auth/two-factor/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password: twoFactorPassword, method: "totp" }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { totpURI?: string; backupCodes?: string[] }
        | null;
      if (!response.ok || !payload?.totpURI) {
        const message = getAuthResponseMessage(payload);
        if (message.toLowerCase().includes("invalid password")) {
          throw new Error("Kata sandi saat ini tidak sesuai");
        }
        if (message.toLowerCase().includes("already enabled")) {
          throw new Error("Verifikasi dua langkah sudah aktif");
        }
        throw new Error(message || "Gagal memulai aktivasi verifikasi dua langkah");
      }

      setTotpData({
        totpURI: payload.totpURI,
        backupCodes: Array.isArray(payload.backupCodes)
          ? payload.backupCodes
          : [],
      });
      setTwoFactorPassword("");
      setTwoFactorStep("verify");
    } catch (error) {
      setTwoFactorError(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan. Coba lagi.",
      );
    } finally {
      setTwoFactorBusy(false);
    }
  }

  async function handleTwoFactorVerifySubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (twoFactorBusy) {
      return;
    }
    const code = twoFactorCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setTwoFactorError("Kode verifikasi harus 6 digit angka");
      return;
    }

    setTwoFactorBusy(true);
    setTwoFactorError(null);
    try {
      const response = await fetch("/api/auth/two-factor/verify-totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = getAuthResponseMessage(payload);
        if (message.toLowerCase().includes("invalid")) {
          throw new Error(
            "Kode verifikasi tidak valid. Periksa kembali kode di aplikasi autentikator",
          );
        }
        throw new Error(message || "Gagal memverifikasi kode");
      }
      setProfile((current) => ({
        ...current,
        twoFactorEnabled: true,
      }));
      handleTwoFactorOpenChange(false);
      toast.success("Verifikasi dua langkah aktif", {
        description: "Akunmu sekarang dilindungi kode autentikator.",
      });
      router.refresh();
    } catch (error) {
      setTwoFactorError(
        error instanceof Error
          ? error.message
          : "Gagal memverifikasi kode",
      );
    } finally {
      setTwoFactorBusy(false);
    }
  }

  async function handlePreferenceChange(
    field: "prefWeeklySummary" | "prefPromo",
    checked: boolean,
  ) {
    if (savingPref) {
      return;
    }
    const previousValue = profile[field];
    setProfile((current) => ({ ...current, [field]: checked }));
    setSavingPref(field);
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ [field]: checked }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { user?: Record<string, unknown>; error?: string }
        | null;
      if (!response.ok || !payload?.user) {
        throw new Error(payload?.error ?? "Gagal menyimpan preferensi email");
      }
      toast.success(
        field === "prefWeeklySummary"
          ? "Preferensi ringkasan mingguan disimpan"
          : "Preferensi promo disimpan",
      );
      router.refresh();
    } catch (error) {
      setProfile((current) => ({ ...current, [field]: previousValue }));
      toast.error("Gagal menyimpan preferensi", {
        description:
          error instanceof Error ? error.message : "Coba lagi sebentar.",
      });
    } finally {
      setSavingPref(null);
    }
  }

  async function copyText(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(successMessage);
    } catch {
      toast.error("Gagal menyalin ke papan klip", {
        description: "Salin kode secara manual dari layar.",
      });
    }
  }

  const totpSecret = totpData ? extractTotpSecret(totpData.totpURI) : "";

  return (
    <>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-5">
          <section className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 text-center shadow-hard">
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt={`Foto profil ${profile.name}`}
                width={112}
                height={112}
                unoptimized
                className="mx-auto h-28 w-28 rounded-full border border-ink object-cover"
              />
            ) : (
              <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-coral font-serif text-4xl font-semibold text-ink">
                {getInitials(profile.name)}
              </div>
            )}

            <h2 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-ink">
              {profile.name}
            </h2>
            <p className="mt-1 break-all text-sm text-muted">
              {profile.email}
            </p>
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-ink bg-lime px-3 py-1 text-xs font-semibold text-ink">
              <Check aria-hidden="true" className="h-3.5 w-3.5" />
              Akun aktif
            </span>

            <div className="mt-5 grid grid-cols-3 gap-2 border-y border-subtle py-4">
              <div>
                <p className="font-serif text-2xl font-semibold leading-none text-ink">
                  {profile.activeCourseCount}
                </p>
                <p className="mt-1 text-[11px] text-muted">Kelas diikuti</p>
              </div>
              <div>
                <p className="font-serif text-2xl font-semibold leading-none text-ink">
                  {profile.orderCount}
                </p>
                <p className="mt-1 text-[11px] text-muted">Pesanan</p>
              </div>
              <div>
                <p className="font-serif text-2xl font-semibold leading-none text-ink">
                  {profile.certificateCount}
                </p>
                <p className="mt-1 text-[11px] text-muted">Sertifikat</p>
              </div>
            </div>

            <p className="mt-3 text-xs text-muted">
              Bergabung sejak {profile.joinedLabel}
            </p>

            <div className="mt-4">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label="Pilih foto profil"
                onChange={(event) => void handleAvatarChange(event)}
              />
              <Button
                variant="secondary"
                className="w-full rounded-full"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarUploading}
              >
                {avatarUploading ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                    Mengunggah...
                  </>
                ) : (
                  "Ubah foto"
                )}
              </Button>
              {avatarError && (
                <p role="alert" className="mt-2 text-xs text-[#a6261e]">
                  {avatarError}
                </p>
              )}
              <p className="mt-2 text-[11px] text-muted">
                JPG, PNG, atau WEBP, maksimal 2 MB
              </p>
            </div>
          </section>

          <section className="rounded-2xl border-[1.5px] border-ink bg-purple p-6 shadow-hard">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/80">
              BANTUAN
            </p>
            <h2 className="mt-1.5 font-serif text-2xl font-semibold tracking-tight text-ink">
              Butuh bantuan?
            </h2>
            <p className="mt-2 text-sm text-ink/80">
              Ada kendala dengan akun, kelas, atau pembayaran? Tim kami siap
              membantu.
            </p>
            <Link
              href="/kontak"
              className={buttonVariants({
                variant: "surface",
                size: "md",
                className: "mt-4 w-full",
              })}
            >
              Hubungi admin
            </Link>
          </section>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                  Data pribadi
                </h2>
                <p className="mt-0.5 text-sm text-muted">
                  Dipakai untuk kelas dan invoice.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={openPersonalModal}
              >
                Ubah
              </Button>
            </div>

            <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Nama lengkap
                </dt>
                <dd className="mt-1.5 flex min-h-11 items-center rounded-xl border border-subtle bg-cream px-3.5 py-2.5 text-sm text-ink">
                  {profile.name}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Email
                </dt>
                <dd className="mt-1.5 flex min-h-11 items-center break-all rounded-xl border border-subtle bg-cream px-3.5 py-2.5 text-sm text-ink">
                  {profile.email}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Nomor WhatsApp
                </dt>
                <dd
                  className={cn(
                    "mt-1.5 flex min-h-11 items-center rounded-xl border border-subtle bg-cream px-3.5 py-2.5 text-sm",
                    profile.phone ? "text-ink" : "text-muted",
                  )}
                >
                  {profile.phone || "Belum diisi"}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Kota
                </dt>
                <dd
                  className={cn(
                    "mt-1.5 flex min-h-11 items-center rounded-xl border border-subtle bg-cream px-3.5 py-2.5 text-sm",
                    profile.city ? "text-ink" : "text-muted",
                  )}
                >
                  {profile.city || "Belum diisi"}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard">
            <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
              Keamanan akun
            </h2>
            <p className="mt-0.5 text-sm text-muted">Jaga akun tetap aman.</p>

            <div className="mt-4 divide-y divide-subtle border-t border-subtle">
              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="text-sm font-medium text-ink">Kata sandi</p>
                  <p className="mt-0.5 text-xs text-muted">
                    Perbarui kata sandi secara berkala.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={openPasswordModal}
                >
                  Ubah
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="text-sm font-medium text-ink">
                    Verifikasi dua langkah
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {profile.twoFactorEnabled
                      ? "Aktif, akun dilindungi kode autentikator."
                      : "Belum aktif"}
                  </p>
                </div>
                {profile.twoFactorEnabled ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openTwoFactorModal("disable")}
                  >
                    Nonaktifkan
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => openTwoFactorModal("enable")}
                  >
                    Aktifkan
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">Email</p>
                  <p className="mt-0.5 break-all text-xs text-muted">
                    {profile.email}
                  </p>
                </div>
                {profile.emailVerified ? (
                  <Badge variant="success" className="gap-1.5 px-3 py-1.5">
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                    Terverifikasi
                  </Badge>
                ) : (
                  <Badge variant="warning" className="px-3 py-1.5">
                    Belum terverifikasi
                  </Badge>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard">
            <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
              Preferensi email
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              Atur email yang ingin kamu terima.
            </p>

            <div className="mt-4 divide-y divide-subtle border-t border-subtle">
              <div className="py-4">
                <Switch
                  id="pref-weekly-summary"
                  label="Ringkasan kelas mingguan"
                  description="Dikirim setiap Senin"
                  checked={profile.prefWeeklySummary}
                  disabled={savingPref !== null}
                  onCheckedChange={(checked) =>
                    void handlePreferenceChange("prefWeeklySummary", checked)
                  }
                />
              </div>
              <div className="py-4">
                <Switch
                  id="pref-promo"
                  label="Promo dan penawaran"
                  description="Info kelas baru dan diskon"
                  checked={profile.prefPromo}
                  disabled={savingPref !== null}
                  onCheckedChange={(checked) =>
                    void handlePreferenceChange("prefPromo", checked)
                  }
                />
              </div>
            </div>
          </section>
        </div>
      </div>

      <Modal
        open={personalOpen}
        onOpenChange={setPersonalOpen}
        title="Ubah data pribadi"
        description="Perubahan langsung dipakai untuk kelas dan invoice."
      >
        <form onSubmit={(event) => void handlePersonalSubmit(event)} noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              id="profile-name"
              label="Nama lengkap"
              value={personalName}
              onChange={(event) => setPersonalName(event.target.value)}
              error={personalErrors.name}
              required
              autoComplete="name"
            />
            <Input
              id="profile-email"
              label="Email"
              value={profile.email}
              readOnly
              hint="Dipakai untuk masuk dan menerima invoice."
            />
            <Input
              id="profile-phone"
              label="Nomor WhatsApp"
              value={personalPhone}
              onChange={(event) => setPersonalPhone(event.target.value)}
              error={personalErrors.phone}
              placeholder="+62 812-3456-7890"
              autoComplete="tel"
            />
            <Input
              id="profile-city"
              label="Kota"
              value={personalCity}
              onChange={(event) => setPersonalCity(event.target.value)}
              error={personalErrors.city}
              placeholder="Lamongan"
              autoComplete="address-level2"
            />
          </div>

          <p className="mt-4 rounded-xl bg-[#e3f1d8] px-4 py-2.5 text-xs text-[#265c2b]">
            Perubahan akan langsung tersimpan di akunmu.
          </p>

          {personalErrors.general && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-[#a6261e] bg-[#f7dcd8] px-4 py-2.5 text-xs text-[#a6261e]"
            >
              {personalErrors.general}
            </p>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button
              variant="secondary"
              onClick={() => setPersonalOpen(false)}
              disabled={personalSaving}
            >
              Batal
            </Button>
            <Button type="submit" disabled={personalSaving}>
              {personalSaving ? (
                <>
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                  Menyimpan...
                </>
              ) : (
                "Simpan perubahan"
              )}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
        title="Ubah kata sandi"
        description="Gunakan minimal 8 karakter dengan huruf dan angka."
      >
        <form onSubmit={(event) => void handlePasswordSubmit(event)} noValidate>
          <div className="space-y-4">
            <PasswordInput
              id="current-password"
              label="Kata sandi saat ini"
              value={currentPassword}
              onChange={(value) => {
                setCurrentPassword(value);
                if (passwordErrors.current) {
                  setPasswordErrors((current) => ({
                    ...current,
                    current: undefined,
                  }));
                }
              }}
              error={passwordErrors.current}
              autoComplete="current-password"
            />

            <div>
              <PasswordInput
                id="new-password"
                label="Kata sandi baru"
                value={newPassword}
                onChange={(value) => {
                  setNewPassword(value);
                  if (passwordErrors.next) {
                    setPasswordErrors((current) => ({
                      ...current,
                      next: undefined,
                    }));
                  }
                }}
                error={passwordErrors.next}
                autoComplete="new-password"
              />
              <div className="mt-2 flex gap-1.5" aria-hidden="true">
                {[0, 1, 2, 3].map((segment) => (
                  <span
                    key={segment}
                    className={cn(
                      "h-1.5 flex-1 rounded-full",
                      segment < strength
                        ? strength <= 1
                          ? "bg-coral"
                          : "bg-olive"
                        : "bg-sand",
                    )}
                  />
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {getPasswordStrengthLabel(newPassword, strength)}
              </p>
            </div>

            <PasswordInput
              id="confirm-password"
              label="Ulangi kata sandi baru"
              value={confirmPassword}
              onChange={(value) => {
                setConfirmPassword(value);
                if (passwordErrors.confirm) {
                  setPasswordErrors((current) => ({
                    ...current,
                    confirm: undefined,
                  }));
                }
              }}
              error={passwordErrors.confirm}
              autoComplete="new-password"
            />
          </div>

          <p className="mt-4 rounded-xl bg-[#eae7df] px-4 py-2.5 text-xs text-muted">
            Gunakan kombinasi huruf, angka, dan simbol agar akun lebih aman.
          </p>

          {passwordErrors.general && (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-[#a6261e] bg-[#f7dcd8] px-4 py-2.5 text-xs text-[#a6261e]"
            >
              {passwordErrors.general}
            </p>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button
              variant="secondary"
              onClick={() => setPasswordOpen(false)}
              disabled={passwordSaving}
            >
              Batal
            </Button>
            <Button type="submit" disabled={passwordSaving}>
              {passwordSaving ? (
                <>
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                  Menyimpan...
                </>
              ) : (
                "Simpan kata sandi"
              )}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={twoFactorOpen}
        onOpenChange={handleTwoFactorOpenChange}
        title={
          twoFactorStep === "verify"
            ? "Verifikasi kode autentikator"
            : twoFactorStep === "disable"
              ? "Nonaktifkan verifikasi dua langkah"
              : "Aktifkan verifikasi dua langkah"
        }
        description={
          twoFactorStep === "verify"
            ? "Masukkan 6 digit kode dari aplikasi autentikator."
            : twoFactorStep === "disable"
              ? "Masukkan kata sandi dan kode verifikasi untuk mematikan verifikasi dua langkah."
              : "Masukkan kata sandi akunmu untuk melanjutkan."
        }
      >
        {twoFactorStep === "verify" && totpData ? (
          <form
            onSubmit={(event) => void handleTwoFactorVerifySubmit(event)}
            noValidate
          >
            <div className="space-y-4">
              {totpQrDataUrl ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-subtle bg-cream p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                    Pindai QR code autentikator
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={totpQrDataUrl}
                    alt="QR code verifikasi dua langkah"
                    width={220}
                    height={220}
                    className="h-[220px] w-[220px] rounded-lg border border-ink bg-surface"
                  />
                  <p className="text-center text-xs text-muted">
                    Pindai dengan Google Authenticator, Authy, atau aplikasi
                    TOTP lain.
                  </p>
                </div>
              ) : null}
              <div className="rounded-xl border border-subtle bg-cream p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Kode manual autentikator
                </p>
                <p className="mt-1 text-xs text-muted">
                  Masukkan kode manual ini di aplikasi autentikator (Google
                  Authenticator, Authy, atau aplikasi sejenis), lalu ketik kode
                  6 digit yang muncul.
                </p>
                {totpSecret ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 break-all rounded-lg border border-ink bg-surface px-3 py-2 font-mono text-base font-semibold tracking-[0.15em] text-ink">
                      {formatSecret(totpSecret)}
                    </code>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void copyText(
                          totpSecret,
                          "Kode manual berhasil disalin",
                        )
                      }
                    >
                      <Copy aria-hidden="true" className="h-4 w-4" />
                      Salin kode
                    </Button>
                  </div>
                ) : (
                  <p className="mt-2 break-all text-xs text-muted">
                    {totpData.totpURI}
                  </p>
                )}
                <p className="mt-3 text-xs text-muted">
                  Di perangkat mobile kamu juga dapat membuka tautan berikut
                  untuk menambahkan akun ke aplikasi autentikator.
                </p>
                <a
                  href={totpData.totpURI}
                  className="mt-1 inline-flex min-h-11 items-center text-xs font-medium text-ink underline decoration-lime decoration-2 underline-offset-2"
                >
                  Buka di aplikasi autentikator
                </a>
              </div>

              {totpData.backupCodes.length > 0 && (
                <div className="rounded-xl border border-subtle bg-cream p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                        Kode cadangan
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Simpan di tempat aman. Kode ini hanya ditampilkan sekali.
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void copyText(
                          totpData.backupCodes.join("\n"),
                          "Kode cadangan berhasil disalin",
                        )
                      }
                    >
                      <Copy aria-hidden="true" className="h-4 w-4" />
                      Salin semua
                    </Button>
                  </div>
                  <ul className="mt-3 grid grid-cols-2 gap-2">
                    {totpData.backupCodes.map((backupCode) => (
                      <li
                        key={backupCode}
                        className="rounded-lg border border-subtle bg-surface px-2.5 py-1.5 font-mono text-xs text-ink"
                      >
                        {backupCode}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Input
                id="two-factor-code"
                label="Kode verifikasi 6 digit"
                value={twoFactorCode}
                onChange={(event) => {
                  setTwoFactorCode(
                    event.target.value.replace(/\D/g, "").slice(0, 6),
                  );
                  if (twoFactorError) {
                    setTwoFactorError(null);
                  }
                }}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                error={twoFactorError ?? undefined}
              />
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => handleTwoFactorOpenChange(false)}
                disabled={twoFactorBusy}
              >
                Batal
              </Button>
              <Button type="submit" disabled={twoFactorBusy}>
                {twoFactorBusy ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                    Memverifikasi...
                  </>
                ) : (
                  <>
                    <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                    Verifikasi &amp; aktifkan
                  </>
                )}
              </Button>
            </div>
          </form>
        ) : twoFactorStep === "disable" ? (
          <form
            onSubmit={(event) => void handleTwoFactorPasswordSubmit(event)}
            noValidate
          >
            <div className="space-y-4">
              <PasswordInput
                id="two-factor-password"
                label="Kata sandi saat ini"
                value={twoFactorPassword}
                onChange={(value) => {
                  setTwoFactorPassword(value);
                  if (twoFactorError) {
                    setTwoFactorError(null);
                  }
                }}
                autoComplete="current-password"
              />

              {twoFactorDisableMethod === "totp" ? (
                <Input
                  id="two-factor-disable-code"
                  label="Kode verifikasi 6 digit"
                  value={twoFactorCode}
                  onChange={(event) => {
                    setTwoFactorCode(
                      event.target.value.replace(/\D/g, "").slice(0, 6),
                    );
                    if (twoFactorError) {
                      setTwoFactorError(null);
                    }
                  }}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                />
              ) : (
                <Input
                  id="two-factor-disable-backup-code"
                  label="Kode cadangan"
                  value={twoFactorCode}
                  onChange={(event) => {
                    setTwoFactorCode(
                      event.target.value
                        .replace(/[^A-Za-z0-9-]/g, "")
                        .slice(0, 11),
                    );
                    if (twoFactorError) {
                      setTwoFactorError(null);
                    }
                  }}
                  autoComplete="one-time-code"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="xxxxx-xxxxx"
                  className="font-mono tracking-[0.15em]"
                />
              )}

              <button
                type="button"
                onClick={() => {
                  setTwoFactorDisableMethod(
                    twoFactorDisableMethod === "totp" ? "backup" : "totp",
                  );
                  setTwoFactorCode("");
                  setTwoFactorError(null);
                }}
                className="inline-flex min-h-11 items-center text-xs font-semibold text-ink underline underline-offset-2"
              >
                {twoFactorDisableMethod === "totp"
                  ? "Gunakan kode cadangan"
                  : "Gunakan kode autentikator"}
              </button>

              {twoFactorError && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#a6261e] bg-[#f7dcd8] px-4 py-2.5 text-xs text-[#a6261e]"
                >
                  {twoFactorError}
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => handleTwoFactorOpenChange(false)}
                disabled={twoFactorBusy}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="danger"
                disabled={twoFactorBusy}
              >
                {twoFactorBusy ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                    Memproses...
                  </>
                ) : (
                  "Nonaktifkan"
                )}
              </Button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={(event) => void handleTwoFactorPasswordSubmit(event)}
            noValidate
          >
            <PasswordInput
              id="two-factor-password"
              label="Kata sandi saat ini"
              value={twoFactorPassword}
              onChange={(value) => {
                setTwoFactorPassword(value);
                if (twoFactorError) {
                  setTwoFactorError(null);
                }
              }}
              error={twoFactorError ?? undefined}
              autoComplete="current-password"
            />

            <p className="mt-4 rounded-xl bg-[#eae7df] px-4 py-2.5 text-xs text-muted">
              Setelah kata sandi benar, kamu akan menerima kode manual
              autentikator dan kode cadangan untuk menyelesaikan aktivasi.
            </p>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => handleTwoFactorOpenChange(false)}
                disabled={twoFactorBusy}
              >
                Batal
              </Button>
              <Button type="submit" disabled={twoFactorBusy}>
                {twoFactorBusy ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                    Memproses...
                  </>
                ) : (
                  "Lanjutkan"
                )}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
