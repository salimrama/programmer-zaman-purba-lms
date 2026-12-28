"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button, Input, PasswordInput } from "@/components/ui";
import { FormAlert } from "./FormAlert";
import {
  getAuthErrorCode,
  getSafeNextPath,
  isValidBackupCode,
  isValidEmail,
  readJsonSafe,
  resolveAdminDestination,
  sanitizeBackupCodeInput,
  signOutSilently,
} from "../_lib/auth";

interface SessionUserPayload {
  role?: string;
  status?: string;
}

interface SignInPayload {
  twoFactorRedirect?: boolean;
  user?: SessionUserPayload;
}

interface SessionPayload {
  user?: SessionUserPayload;
}

interface FormErrorState {
  title: string;
  description?: ReactNode;
}

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);

export interface AdminLoginFormProps {
  nextPath?: string | null;
  initialError?: "akses" | null;
  passwordChanged?: boolean;
}

export function AdminLoginForm({
  nextPath,
  initialError = null,
  passwordChanged = false,
}: AdminLoginFormProps) {
  const router = useRouter();
  const safeNext = getSafeNextPath(nextPath);

  const [stage, setStage] = useState<"credentials" | "twofactor">("credentials");
  const [twoFactorMethod, setTwoFactorMethod] = useState<"totp" | "backup">(
    "totp",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [code, setCode] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [codeError, setCodeError] = useState<string | undefined>();
  const [formError, setFormError] = useState<FormErrorState | null>(
    initialError === "akses"
      ? {
          title: "Akses panel admin ditolak",
          description:
            "Gunakan akun Admin atau Admin utama yang statusnya aktif.",
        }
      : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");

  async function finishAdminLogin(fallbackUser?: SessionUserPayload) {
    const sessionResponse = await fetch("/api/auth/get-session", {
      credentials: "include",
      cache: "no-store",
    });
    const sessionData = await readJsonSafe<SessionPayload | null>(
      sessionResponse,
    );
    const user = sessionData?.user ?? fallbackUser;

    if (!user || !user.role || !ADMIN_ROLES.has(user.role)) {
      await signOutSilently();
      setStage("credentials");
      setFormError({
        title: "Akun bukan admin",
        description: (
          <>
            Akun ini tidak memiliki akses ke panel admin.{" "}
            <Link href="/masuk" className="underline">
              Masuk melalui halaman siswa
            </Link>
            .
          </>
        ),
      });
      return;
    }

    if (user.status && user.status !== "ACTIVE") {
      await signOutSilently();
      setStage("credentials");
      setFormError({
        title: "Akun admin tidak aktif",
        description:
          "Akun admin ini sedang nonaktif atau ditangguhkan. Hubungi Admin utama untuk mengaktifkan kembali.",
      });
      return;
    }

    router.replace(resolveAdminDestination(safeNext));
    router.refresh();
  }

  async function handleCredentialsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const trimmedEmail = email.trim();
    let hasError = false;

    if (!trimmedEmail) {
      setEmailError("Email admin wajib diisi");
      hasError = true;
    } else if (!isValidEmail(trimmedEmail)) {
      setEmailError("Format email tidak valid");
      hasError = true;
    } else {
      setEmailError(undefined);
    }

    if (!password) {
      setPasswordError("Kata sandi wajib diisi");
      hasError = true;
    } else {
      setPasswordError(undefined);
    }

    if (hasError) {
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          rememberMe,
        }),
      });
      const payload = await readJsonSafe<SignInPayload>(response);

      if (!response.ok) {
        const errorCode = getAuthErrorCode(payload);
        if (
          response.status === 401 ||
          response.status === 400 ||
          errorCode === "INVALID_EMAIL_OR_PASSWORD"
        ) {
          setEmailError("Email atau kata sandi salah");
          setPasswordError("Email atau kata sandi salah");
          setFormError({
            title: "Email atau kata sandi salah",
            description: "Periksa kembali keduanya, lalu coba lagi.",
          });
        } else if (response.status === 429) {
          setFormError({
            title: "Terlalu banyak percobaan",
            description: "Tunggu beberapa saat, lalu coba lagi.",
          });
        } else {
          setFormError({
            title: "Gagal masuk",
            description: "Periksa koneksi internet lalu coba lagi.",
          });
        }
        return;
      }

      if (payload?.twoFactorRedirect) {
        setPendingEmail(trimmedEmail);
        setCode("");
        setCodeError(undefined);
        setFormError(null);
        setTwoFactorMethod("totp");
        setStage("twofactor");
        return;
      }

      await finishAdminLogin(payload?.user);
    } catch {
      setFormError({
        title: "Gagal masuk",
        description: "Periksa koneksi internet lalu coba lagi.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleTwoFactorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const trimmedCode = code.trim();
    if (twoFactorMethod === "totp") {
      if (!/^\d{6}$/.test(trimmedCode)) {
        setCodeError("Masukkan 6 digit kode angka.");
        return;
      }
    } else if (!isValidBackupCode(trimmedCode)) {
      setCodeError("Masukkan kode cadangan dengan format xxxxx-xxxxx.");
      return;
    }
    setCodeError(undefined);
    setIsSubmitting(true);
    setFormError(null);

    try {
      const endpoint =
        twoFactorMethod === "totp"
          ? "/api/auth/two-factor/verify-totp"
          : "/api/auth/two-factor/verify-backup-code";
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: trimmedCode }),
      });
      const payload = await readJsonSafe<{ user?: SessionUserPayload }>(
        response,
      );

      if (!response.ok) {
        const errorCode = getAuthErrorCode(payload);
        if (
          response.status === 429 ||
          errorCode === "ACCOUNT_TEMPORARILY_LOCKED"
        ) {
          setFormError({
            title: "Terlalu banyak percobaan",
            description:
              "Akun sementara dikunci. Tunggu beberapa saat, lalu coba lagi.",
          });
        } else if (twoFactorMethod === "backup") {
          setFormError({
            title: "Kode cadangan tidak valid",
            description:
              "Periksa kembali kode cadangan yang kamu simpan, lalu coba lagi.",
          });
        } else {
          setFormError({
            title: "Kode verifikasi tidak valid",
            description:
              "Periksa 6 digit kode di aplikasi autentikator lalu coba lagi.",
          });
        }
        return;
      }

      await finishAdminLogin(payload?.user);
    } catch {
      setFormError({
        title: "Verifikasi gagal",
        description: "Periksa koneksi internet lalu coba lagi.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (stage === "twofactor") {
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Panel admin
        </p>
        <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-ink">
          Verifikasi kode
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {twoFactorMethod === "totp"
            ? "Masukkan 6 digit kode dari aplikasi autentikator untuk akun "
            : "Masukkan salah satu kode cadangan untuk akun "}
          <span className="font-semibold text-ink">{pendingEmail}</span>.
        </p>

        <form
          onSubmit={handleTwoFactorSubmit}
          className="mt-6 space-y-5"
          noValidate
        >
          {formError ? (
            <FormAlert
              title={formError.title}
              description={formError.description}
            />
          ) : null}

          {twoFactorMethod === "totp" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="admin-login-totp-code"
                className="block text-[13px] font-semibold text-ink"
              >
                Kode verifikasi 6 digit
              </label>
              <Input
                id="admin-login-totp-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                  setCodeError(undefined);
                  setFormError(null);
                }}
                error={codeError}
                aria-invalid={codeError ? true : undefined}
                className="text-center text-lg tracking-[0.4em]"
                containerClassName="space-y-0"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="admin-login-backup-code"
                className="block text-[13px] font-semibold text-ink"
              >
                Kode cadangan
              </label>
              <Input
                id="admin-login-backup-code"
                name="backupCode"
                type="text"
                autoComplete="one-time-code"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={11}
                placeholder="xxxxx-xxxxx"
                value={code}
                onChange={(event) => {
                  setCode(sanitizeBackupCodeInput(event.target.value));
                  setCodeError(undefined);
                  setFormError(null);
                }}
                error={codeError}
                aria-invalid={codeError ? true : undefined}
                className="text-center font-mono text-lg tracking-[0.15em]"
                containerClassName="space-y-0"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setTwoFactorMethod(
                twoFactorMethod === "totp" ? "backup" : "totp",
              );
              setCode("");
              setCodeError(undefined);
              setFormError(null);
            }}
            className="inline-flex min-h-11 items-center text-xs font-semibold text-ink underline underline-offset-2"
          >
            {twoFactorMethod === "totp"
              ? "Gunakan kode cadangan"
              : "Gunakan kode autentikator"}
          </button>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Memverifikasi..." : "Verifikasi"}
          </Button>

          <p className="text-center text-sm text-muted">
            Salah akun?{" "}
            <button
              type="button"
              onClick={() => {
                setStage("credentials");
                setTwoFactorMethod("totp");
                setFormError(null);
                setCode("");
                setCodeError(undefined);
              }}
              className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-2"
            >
              Kembali ke halaman masuk
            </button>
          </p>
        </form>
      </div>
    );
  }

  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        Panel admin
      </p>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-ink">
        Masuk admin
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Khusus admin. Setiap akses tercatat di audit log.
      </p>

      <form
        onSubmit={handleCredentialsSubmit}
        className="mt-6 space-y-4"
        noValidate
      >
        {passwordChanged ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border-2 border-[#182218] bg-[#B8E356]/25 px-4 py-3 shadow-hard-sm"
          >
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0 text-ink"
            />
            <p className="min-w-0 text-sm font-medium leading-relaxed text-ink">
              Kata sandi berhasil diperbarui. Silakan masuk kembali menggunakan
              kata sandi baru Anda.
            </p>
          </div>
        ) : null}

        {formError ? (
          <FormAlert
            title={formError.title}
            description={formError.description}
          />
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="admin-login-email"
            className="block text-[13px] font-semibold text-ink"
          >
            Email admin
          </label>
          <Input
            id="admin-login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="nama@programmerzamanpurba.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setEmailError(undefined);
              setFormError(null);
            }}
            error={emailError}
            containerClassName="space-y-0"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="admin-login-password"
              className="block text-[13px] font-semibold text-ink"
            >
              Password
            </label>
            <Link
              href="/kontak?kategori=Login"
              className="inline-flex min-h-11 items-center text-xs text-muted underline underline-offset-2 transition-colors hover:text-ink"
            >
              Butuh bantuan?
            </Link>
          </div>
          <PasswordInput
            id="admin-login-password"
            name="password"
            autoComplete="current-password"
            placeholder="........"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setPasswordError(undefined);
              setFormError(null);
            }}
            error={passwordError}
            containerClassName="space-y-0"
          />
          <div className="flex justify-end">
            <Link
              href="/lupa-sandi"
              className="inline-flex min-h-11 items-center text-xs text-muted underline underline-offset-2 transition-colors hover:text-ink"
            >
              Lupa kata sandi?
            </Link>
          </div>
        </div>

        <label
          htmlFor="admin-login-remember"
          className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm text-ink"
        >
          <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center">
            <input
              id="admin-login-remember"
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="flex h-[18px] w-[18px] items-center justify-center rounded border-[1.5px] border-ink bg-surface peer-checked:bg-lime peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
            >
              {rememberMe ? (
                <svg
                  viewBox="0 0 12 12"
                  className="h-3 w-3 text-ink"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2 6.5 4.75 9 10 3.5" />
                </svg>
              ) : null}
            </span>
          </span>
          Ingat saya
        </label>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Sedang masuk..." : "Masuk"}
        </Button>

        <p className="text-center text-sm text-muted">
          Akun admin dibuat oleh Admin utama.
        </p>
      </form>
    </div>
  );
}
