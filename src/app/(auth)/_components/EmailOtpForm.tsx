"use client";

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { authClient } from "../_lib/auth-client";
import {
  OTP_LENGTH,
  OTP_RESEND_COOLDOWN_SECONDS,
  isValidOtpCode,
  resolvePostVerificationDestination,
  type PostVerificationUserShape,
} from "../_lib/auth";
import { FormAlert } from "./FormAlert";

interface FormErrorState {
  title: string;
  description: string;
}

interface OtpErrorShape {
  code?: string;
  message?: string;
  status?: number;
}

function describeOtpError(error: OtpErrorShape | null | undefined): FormErrorState {
  const code = String(error?.code ?? "").toUpperCase();
  const message = String(error?.message ?? "").toLowerCase();
  if (error?.status === 429) {
    return {
      title: "Terlalu banyak percobaan",
      description:
        "Tunggu beberapa saat sebelum mencoba lagi mengirim atau memverifikasi kode OTP.",
    };
  }
  if (
    code.includes("TOO_MANY_ATTEMPTS") ||
    message.includes("too many attempts")
  ) {
    return {
      title: "Terlalu banyak percobaan",
      description:
        "Batas percobaan kode OTP sudah habis. Minta kode baru dengan tombol Kirim ulang kode OTP.",
    };
  }
  if (code.includes("OTP_EXPIRED") || message.includes("expired")) {
    return {
      title: "Kode OTP kedaluwarsa",
      description:
        "Kode OTP berlaku selama 10 menit. Minta kode baru dengan tombol Kirim ulang kode OTP.",
    };
  }
  if (
    code.includes("INVALID_OTP") ||
    message.includes("invalid otp") ||
    error?.status === 400
  ) {
    return {
      title: "Kode OTP salah",
      description:
        "Periksa kembali 6 digit kode yang kami kirim ke email kamu, lalu coba lagi.",
    };
  }
  return {
    title: "Verifikasi gagal",
    description: "Periksa koneksi internet lalu coba lagi.",
  };
}

export interface EmailOtpFormProps {
  email: string;
  emailValid: boolean;
}

export function EmailOtpForm({ email, emailValid }: EmailOtpFormProps) {
  const router = useRouter();
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: OTP_LENGTH }, () => ""),
  );
  const [codeError, setCodeError] = useState<string | undefined>();
  const [formError, setFormError] = useState<FormErrorState | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [cooldown, setCooldown] = useState(OTP_RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setCooldown((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function clearMessages() {
    setCodeError(undefined);
    setFormError(null);
    setInfoMessage(null);
  }

  function applyDigits(startIndex: number, rawValue: string) {
    const digitsOnly = rawValue
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);
    if (!digitsOnly) {
      return;
    }
    setDigits((current) => {
      const next = [...current];
      for (
        let offset = 0;
        offset < digitsOnly.length && startIndex + offset < OTP_LENGTH;
        offset += 1
      ) {
        next[startIndex + offset] = digitsOnly[offset];
      }
      return next;
    });
    clearMessages();
    const focusIndex = Math.min(
      OTP_LENGTH - 1,
      startIndex + digitsOnly.length,
    );
    inputRefs.current[focusIndex]?.focus();
  }

  function handleDigitChange(index: number, rawValue: string) {
    const digitsOnly = rawValue.replace(/\D/g, "");
    if (!digitsOnly) {
      setDigits((current) => {
        const next = [...current];
        next[index] = "";
        return next;
      });
      clearMessages();
      return;
    }
    if (digitsOnly.length > 1) {
      applyDigits(index, digitsOnly);
      return;
    }
    setDigits((current) => {
      const next = [...current];
      next[index] = digitsOnly;
      return next;
    });
    clearMessages();
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      if (digits[index]) {
        setDigits((current) => {
          const next = [...current];
          next[index] = "";
          return next;
        });
        clearMessages();
        return;
      }
      if (index > 0) {
        event.preventDefault();
        setDigits((current) => {
          const next = [...current];
          next[index - 1] = "";
          return next;
        });
        clearMessages();
        inputRefs.current[index - 1]?.focus();
      }
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitPaste(
    index: number,
    event: ClipboardEvent<HTMLInputElement>,
  ) {
    const pasted = event.clipboardData.getData("text");
    if (!pasted) {
      return;
    }
    event.preventDefault();
    applyDigits(index, pasted);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || !emailValid) {
      return;
    }
    const code = digits.join("");
    if (!isValidOtpCode(code)) {
      setCodeError("Masukkan 6 digit kode OTP.");
      const firstEmpty = digits.findIndex((digit) => !digit);
      inputRefs.current[firstEmpty === -1 ? 0 : firstEmpty]?.focus();
      return;
    }
    setCodeError(undefined);
    setFormError(null);
    setInfoMessage(null);
    setIsSubmitting(true);

    try {
      const { data, error } = await authClient.emailOtp.verifyEmail({
        email,
        otp: code,
      });
      if (error) {
        setFormError(describeOtpError(error));
        return;
      }
      const user = (data?.user ?? null) as PostVerificationUserShape | null;
      router.replace(resolvePostVerificationDestination(user));
      router.refresh();
    } catch {
      setFormError({
        title: "Verifikasi gagal",
        description: "Periksa koneksi internet lalu coba lagi.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResend() {
    if (!emailValid || cooldown > 0 || isSending) {
      return;
    }
    setIsSending(true);
    setFormError(null);
    setInfoMessage(null);
    setCodeError(undefined);
    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });
      if (error) {
        setFormError(describeOtpError(error));
        return;
      }
      setDigits(Array.from({ length: OTP_LENGTH }, () => ""));
      setCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      setInfoMessage(
        `Kode OTP baru sudah dikirim ke ${email}. Periksa kotak masuk atau folder spam.`,
      );
      inputRefs.current[0]?.focus();
    } catch {
      setFormError({
        title: "Gagal mengirim kode OTP",
        description: "Periksa koneksi internet lalu coba lagi.",
      });
    } finally {
      setIsSending(false);
    }
  }

  if (!emailValid) {
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Akun
        </p>
        <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-ink">
          Verifikasi email
        </h1>
        <div className="mt-6 space-y-5">
          <FormAlert
            title="Email verifikasi tidak ditemukan"
            description="Buka halaman pendaftaran atau masuk terlebih dahulu untuk mendapatkan kode OTP baru."
          />
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/daftar" className="btn-3d inline-flex min-h-12 flex-1 items-center justify-center rounded-full border-[1.5px] border-ink bg-lime px-5 text-sm font-semibold text-ink">
              Daftar akun
            </Link>
            <Link href="/masuk" className="btn-3d inline-flex min-h-12 flex-1 items-center justify-center rounded-full border-[1.5px] border-ink bg-surface px-5 text-sm font-semibold text-ink">
              Kembali ke halaman masuk
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        Akun
      </p>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-ink">
        Verifikasi email
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Masukkan 6 digit kode OTP yang sudah kami kirim ke{" "}
        <span className="font-semibold text-ink">{email}</span>. Kode berlaku
        selama 10 menit.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
        {formError ? (
          <FormAlert
            title={formError.title}
            description={formError.description}
          />
        ) : null}
        {infoMessage ? (
          <FormAlert
            variant="success"
            title="Kode OTP baru sudah dikirim"
            description={infoMessage}
          />
        ) : null}

        <div className="space-y-2">
          <label
            htmlFor="otp-code-0"
            className="block text-[13px] font-semibold text-ink"
          >
            Kode verifikasi 6 digit
          </label>
          <div
            role="group"
            aria-label="Kode verifikasi 6 digit"
            className="grid max-w-sm grid-cols-6 gap-2"
          >
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputRefs.current[index] = element;
                }}
                id={`otp-code-${index}`}
                name={`otp-${index}`}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                autoFocus={index === 0}
                maxLength={OTP_LENGTH}
                aria-label={`Digit ${index + 1} dari ${OTP_LENGTH}`}
                aria-invalid={codeError ? true : undefined}
                aria-describedby={codeError ? "otp-code-error" : undefined}
                value={digit}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) =>
                  handleDigitChange(index, event.target.value)
                }
                onKeyDown={(event) => handleDigitKeyDown(index, event)}
                onPaste={(event) => handleDigitPaste(index, event)}
                className={cn(
                  "h-12 w-full rounded-xl border bg-surface text-center font-mono text-xl font-semibold text-ink transition-colors focus:border-ink focus:outline-none",
                  codeError ? "border-[#A6261E]" : "border-subtle",
                )}
              />
            ))}
          </div>
          {codeError ? (
            <p id="otp-code-error" className="text-xs text-[#A6261E]">
              {codeError}
            </p>
          ) : null}
          <p className="text-xs leading-relaxed text-muted">
            Tempel atau ketik 6 digit kode sekaligus; fokus berpindah otomatis
            ke kotak berikutnya.
          </p>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={isSubmitting || !emailValid}
        >
          {isSubmitting ? "Memverifikasi..." : "Verifikasi akun"}
        </Button>

        <div className="space-y-1.5">
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="w-full"
            onClick={handleResend}
            disabled={cooldown > 0 || isSending}
          >
            {isSending ? "Mengirim kode OTP..." : "Kirim ulang kode OTP"}
          </Button>
          {cooldown > 0 ? (
            <p role="status" className="text-center text-xs text-muted">
              Kode dapat dikirim ulang dalam {cooldown} detik.
            </p>
          ) : null}
        </div>

        <p className="text-center text-sm text-muted">
          Salah email atau ingin masuk?{" "}
          <Link
            href={`/masuk?email=${encodeURIComponent(email)}`}
            className="font-semibold text-ink underline underline-offset-2"
          >
            Kembali ke halaman masuk
          </Link>
        </p>
      </form>
    </div>
  );
}
