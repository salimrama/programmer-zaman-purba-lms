"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import { Button, Input } from "@/components/ui";
import { FormAlert } from "./FormAlert";
import {
  getAuthErrorCode,
  getSafeNextPath,
  isValidBackupCode,
  isValidEmail,
  readJsonSafe,
  resolveStudentDestination,
  sanitizeBackupCodeInput,
  signOutSilently,
} from "../_lib/auth";

interface SessionUserPayload {
  role?: string;
  status?: string;
}

interface SignInPayload {
  twoFactorRedirect?: boolean;
  message?: string;
  user?: SessionUserPayload;
}

interface SessionPayload {
  user?: SessionUserPayload;
}

interface FormErrorState {
  title: string;
  description?: ReactNode;
}

export interface LoginFormProps {
  nextPath?: string | null;
  initialEmail?: string;
  onSwitchMode?: () => void;
}

export function LoginForm({
  nextPath,
  initialEmail = "",
  onSwitchMode,
}: LoginFormProps) {
  const router = useRouter();
  const safeNext = getSafeNextPath(nextPath);
  const shouldReduceMotion = useReducedMotion();

  const containerVariants: Variants = {
    hidden: {},
    show: {
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : 0.04,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: shouldReduceMotion ? 0 : 8 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: shouldReduceMotion ? 0 : 0.22, ease: "easeOut" },
    },
  };

  const [stage, setStage] = useState<"credentials" | "twofactor">("credentials");
  const [twoFactorMethod, setTwoFactorMethod] = useState<"totp" | "backup">(
    "totp",
  );
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [code, setCode] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [codeError, setCodeError] = useState<string | undefined>();
  const [formError, setFormError] = useState<FormErrorState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingEmail, setPendingEmail] = useState(initialEmail);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  async function finishLogin(fallbackUser?: SessionUserPayload) {
    const sessionResponse = await fetch("/api/auth/get-session", {
      credentials: "include",
      cache: "no-store",
    });
    const sessionData = await readJsonSafe<SessionPayload | null>(
      sessionResponse,
    );
    const user = sessionData?.user ?? fallbackUser;

    if (user?.status && user.status !== "ACTIVE") {
      await signOutSilently();
      setStage("credentials");
      setFormError({
        title: "Akun kamu sedang tidak aktif",
        description: (
          <>
            Hubungi admin melalui halaman{" "}
            <Link href="/kontak?kategori=Login" className="underline">
              Kontak admin
            </Link>{" "}
            untuk mengaktifkan kembali akunmu.
          </>
        ),
      });
      return;
    }

    router.replace(resolveStudentDestination(safeNext, user?.role));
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
      setEmailError("Email wajib diisi");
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
    setUnverifiedEmail(null);
    setResendMessage(null);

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
        const serverMessage = (payload?.message ?? "").toLowerCase();
        if (
          errorCode === "EMAIL_NOT_VERIFIED" ||
          serverMessage.includes("not verified")
        ) {
          setUnverifiedEmail(trimmedEmail);
          setFormError({
            title: "Email belum diverifikasi",
            description: `Buka tautan verifikasi yang kami kirim ke ${trimmedEmail}, lalu coba masuk lagi.`,
          });
          return;
        }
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

      await finishLogin(payload?.user);
    } catch {
      setFormError({
        title: "Gagal masuk",
        description: "Periksa koneksi internet lalu coba lagi.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendVerification() {
    if (!unverifiedEmail || isResendingVerification) {
      return;
    }
    setIsResendingVerification(true);
    setResendMessage(null);
    try {
      const response = await fetch("/api/auth/send-verification-email", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: unverifiedEmail,
          callbackURL: "/onboarding",
        }),
      });
      if (response.status === 429) {
        setResendMessage(
          "Terlalu banyak permintaan. Tunggu beberapa saat, lalu coba lagi.",
        );
        return;
      }
      if (!response.ok) {
        setResendMessage(
          "Tautan verifikasi belum dapat dikirim. Coba lagi beberapa saat.",
        );
        return;
      }
      setResendMessage(
        "Jika email terdaftar dan belum terverifikasi, tautan verifikasi baru sudah kami kirim.",
      );
    } catch {
      setResendMessage(
        "Gagal mengirim ulang email verifikasi. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setIsResendingVerification(false);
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
        if (response.status === 429 || errorCode === "ACCOUNT_TEMPORARILY_LOCKED") {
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

      await finishLogin(payload?.user);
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
      <motion.div
        variants={containerVariants}
        initial={shouldReduceMotion ? "show" : "hidden"}
        animate="show"
      >
        <motion.div variants={itemVariants}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            Verifikasi dua langkah
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-ink">
            Masukkan kode
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {twoFactorMethod === "totp"
              ? "Buka aplikasi autentikator kamu dan masukkan 6 digit kode untuk akun "
              : "Masukkan salah satu kode cadangan yang kamu simpan saat mengaktifkan verifikasi dua langkah untuk akun "}
            <span className="font-semibold text-ink">{pendingEmail}</span>.
          </p>
        </motion.div>

        <form onSubmit={handleTwoFactorSubmit} className="mt-6 space-y-5" noValidate>
          {formError ? (
            <FormAlert
              title={formError.title}
              description={formError.description}
            />
          ) : null}

          {twoFactorMethod === "totp" ? (
            <motion.div variants={itemVariants} className="space-y-1.5">
              <label
                htmlFor="login-totp-code"
                className="block text-[13px] font-semibold text-ink"
              >
                Kode verifikasi 6 digit
              </label>
              <Input
                id="login-totp-code"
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
            </motion.div>
          ) : (
            <motion.div variants={itemVariants} className="space-y-1.5">
              <label
                htmlFor="login-backup-code"
                className="block text-[13px] font-semibold text-ink"
              >
                Kode cadangan
              </label>
              <Input
                id="login-backup-code"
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
            </motion.div>
          )}

          <motion.div variants={itemVariants}>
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
          </motion.div>

          <motion.div variants={itemVariants}>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Memverifikasi..." : "Verifikasi"}
            </Button>
          </motion.div>

          <motion.div variants={itemVariants}>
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
                className="font-semibold text-ink underline underline-offset-2"
              >
                Kembali ke halaman masuk
              </button>
            </p>
          </motion.div>
        </form>
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial={shouldReduceMotion ? "show" : "hidden"}
      animate="show"
    >
      <motion.div variants={itemVariants}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Akun
        </p>
        <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-ink">
          Masuk
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Masuk untuk melanjutkan belajar dan mengakses kelasmu.
        </p>
      </motion.div>

      <form
        onSubmit={handleCredentialsSubmit}
        className="mt-6 space-y-4"
        noValidate
      >
        {formError ? (
          <FormAlert
            title={formError.title}
            description={formError.description}
          />
        ) : null}

        {unverifiedEmail ? (
          <div className="space-y-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="w-full"
              onClick={handleResendVerification}
              disabled={isResendingVerification}
            >
              {isResendingVerification
                ? "Mengirim..."
                : "Kirim ulang email verifikasi"}
            </Button>
            {resendMessage ? (
              <p role="status" className="text-xs leading-relaxed text-muted">
                {resendMessage}
              </p>
            ) : null}
          </div>
        ) : null}

        <motion.div variants={itemVariants} className="space-y-1.5">
          <label
            htmlFor="login-email"
            className="block text-[13px] font-semibold text-ink"
          >
            Email
          </label>
          <Input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setEmailError(undefined);
              setFormError(null);
              setUnverifiedEmail(null);
              setResendMessage(null);
            }}
            error={emailError}
            containerClassName="space-y-0"
          />
        </motion.div>

        <motion.div variants={itemVariants} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="login-password"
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
          <Input
            id="login-password"
            name="password"
            type="password"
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
              className="inline-flex min-h-11 items-center text-xs font-medium text-muted underline underline-offset-2 transition-colors hover:text-ink"
            >
              Lupa kata sandi?
            </Link>
          </div>
        </motion.div>

        <motion.div variants={itemVariants}>
          <label
            htmlFor="login-remember"
            className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm text-ink"
          >
            <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center">
              <input
                id="login-remember"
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
        </motion.div>

        <motion.div variants={itemVariants}>
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Sedang masuk..." : "Masuk"}
          </Button>
        </motion.div>

        <motion.div variants={itemVariants}>
          <p className="text-center text-sm text-muted">
            Belum punya akun?{" "}
            <Link
              href="/daftar"
              onClick={(event) => {
                if (onSwitchMode) {
                  event.preventDefault();
                  onSwitchMode();
                }
              }}
              className="font-semibold text-ink underline underline-offset-2"
            >
              Daftar sekarang
            </Link>
          </p>
        </motion.div>
      </form>
    </motion.div>
  );
}
