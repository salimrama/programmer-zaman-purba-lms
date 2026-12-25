"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import { Button, Input } from "@/components/ui";
import { FormAlert } from "./FormAlert";
import { CheckboxControl } from "./FormControls";
import {
  PASSWORD_REQUIREMENT,
  getAuthErrorCode,
  isValidEmail,
  isValidPassword,
  readJsonSafe,
} from "../_lib/auth";

interface EmailErrorState {
  message: string;
  showLoginLink?: boolean;
}

export interface RegisterFormProps {
  onSwitchMode?: () => void;
}

export function RegisterForm({ onSwitchMode }: RegisterFormProps) {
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

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);

  const [nameError, setNameError] = useState<string | undefined>();
  const [emailError, setEmailError] = useState<EmailErrorState | null>(null);
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [agreeError, setAgreeError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    let hasError = false;

    if (trimmedName.length < 2) {
      setNameError("Nama wajib diisi");
      hasError = true;
    } else {
      setNameError(undefined);
    }

    if (!trimmedEmail) {
      setEmailError({ message: "Email wajib diisi" });
      hasError = true;
    } else if (!isValidEmail(trimmedEmail)) {
      setEmailError({ message: "Format email tidak valid" });
      hasError = true;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError("Kata sandi wajib diisi");
      hasError = true;
    } else if (!isValidPassword(password)) {
      setPasswordError(PASSWORD_REQUIREMENT);
      hasError = true;
    } else {
      setPasswordError(undefined);
    }

    if (!agree) {
      setAgreeError("Kamu perlu menyetujui syarat dan ketentuan");
      hasError = true;
    } else {
      setAgreeError(undefined);
    }

    if (hasError) {
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    setInfoMessage(null);

    try {
      const response = await fetch("/api/auth/sign-up/email", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          password,
          callbackURL: "/onboarding",
        }),
      });
      const payload = await readJsonSafe<{
        code?: string;
        message?: string;
      }>(response);

      if (!response.ok) {
        const errorCode = getAuthErrorCode(payload);
        const serverMessage = payload?.message ?? "";

        if (response.status === 429) {
          setFormError(
            "Terlalu banyak percobaan pendaftaran. Tunggu beberapa saat, lalu coba lagi.",
          );
          return;
        }

        if (
          errorCode === "PASSWORD_TOO_SHORT" ||
          errorCode === "PASSWORD_TOO_LONG" ||
          errorCode === "INVALID_PASSWORD" ||
          serverMessage.toLowerCase().includes("password")
        ) {
          setPasswordError(serverMessage || PASSWORD_REQUIREMENT);
          return;
        }

        setFormError(
          "Pendaftaran gagal diproses. Periksa kembali data kamu lalu coba lagi.",
        );
        return;
      }

      setInfoMessage(
        payload?.message ??
          "Pendaftaran kamu sedang diproses. Jika email belum terdaftar, kami sudah mengirim tautan verifikasi ke email tersebut.",
      );
    } catch {
      setFormError(
        "Pendaftaran gagal terkirim. Periksa koneksi internet lalu coba lagi.",
      );
    } finally {
      setIsSubmitting(false);
    }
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
          Daftar
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Buat akun untuk mulai belajar dan menyimpan progresmu.
        </p>
      </motion.div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        {formError ? (
          <FormAlert title="Pendaftaran gagal" description={formError} />
        ) : null}
        {infoMessage ? (
          <>
            <FormAlert
              variant="success"
              title="Pendaftaran diterima"
              description={infoMessage}
            />
            <p className="text-sm text-muted">
              Sudah memverifikasi email?{" "}
              <Link
                href="/masuk"
                className="font-semibold text-ink underline underline-offset-2"
              >
                Masuk di sini
              </Link>
            </p>
          </>
        ) : null}

        <motion.div variants={itemVariants} className="space-y-1.5">
          <label
            htmlFor="register-name"
            className="block text-[13px] font-semibold text-ink"
          >
            Nama
          </label>
          <Input
            id="register-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Nama lengkap"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError(undefined);
              setFormError(null);
            }}
            error={nameError}
            containerClassName="space-y-0"
          />
        </motion.div>

        <motion.div variants={itemVariants} className="space-y-1.5">
          <label
            htmlFor="register-email"
            className="block text-[13px] font-semibold text-ink"
          >
            Email
          </label>
          <Input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setEmailError(null);
              setFormError(null);
            }}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "register-email-error" : undefined}
            className={emailError ? "border-[#a6261e]!" : undefined}
            containerClassName="space-y-0"
          />
          {emailError ? (
            <p id="register-email-error" className="text-xs text-[#a6261e]">
              {emailError.message}
              {emailError.showLoginLink ? (
                <>
                  {" "}
                  <Link
                    href={`/masuk?email=${encodeURIComponent(email.trim())}`}
                    className="font-semibold underline underline-offset-2"
                  >
                    Masuk dengan email ini
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
        </motion.div>

        <motion.div variants={itemVariants} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="register-password"
              className="block text-[13px] font-semibold text-ink"
            >
              Password
            </label>
            <span className="text-xs text-muted">Minimal 8 karakter</span>
          </div>
          <Input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="........"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setPasswordError(undefined);
              setFormError(null);
            }}
            error={passwordError}
            aria-invalid={passwordError ? true : undefined}
            containerClassName="space-y-0"
          />
        </motion.div>

        <motion.div variants={itemVariants}>
          <CheckboxControl
            id="register-agree"
            checked={agree}
            onCheckedChange={(checked) => {
              setAgree(checked);
              setAgreeError(undefined);
            }}
            errorId={agreeError ? "register-agree-error" : undefined}
            label={
              <>
                Saya setuju dengan{" "}
                <Link
                  href="/syarat"
                  onClick={(event) => event.stopPropagation()}
                  className="font-semibold text-ink underline underline-offset-2"
                >
                  syarat dan ketentuan
                </Link>{" "}
                serta{" "}
                <Link
                  href="/privasi"
                  onClick={(event) => event.stopPropagation()}
                  className="font-semibold text-ink underline underline-offset-2"
                >
                  kebijakan privasi
                </Link>
              </>
            }
          />
          {agreeError ? (
            <p
              id="register-agree-error"
              className="mt-1 text-xs text-[#a6261e]"
            >
              {agreeError}
            </p>
          ) : null}
        </motion.div>

        <motion.div variants={itemVariants}>
          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Membuat akun..." : "Buat akun"}
          </Button>
        </motion.div>

        <motion.div variants={itemVariants}>
          <p className="text-center text-sm text-muted">
            Sudah punya akun?{" "}
            <Link
              href="/masuk"
              onClick={(event) => {
                if (onSwitchMode) {
                  event.preventDefault();
                  onSwitchMode();
                }
              }}
              className="font-semibold text-ink underline underline-offset-2"
            >
              Masuk
            </Link>
          </p>
        </motion.div>
      </form>
    </motion.div>
  );
}
