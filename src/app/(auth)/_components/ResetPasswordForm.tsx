"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, Input, buttonVariants } from "@/components/ui";
import { FormAlert } from "./FormAlert";
import {
  PASSWORD_REQUIREMENT,
  getAuthErrorCode,
  isValidPassword,
  readJsonSafe,
} from "../_lib/auth";

interface ResetPasswordResponse {
  status?: boolean;
  code?: string;
  message?: string;
  error?: string;
}

function InvalidResetLink() {
  return (
    <div className="mt-6 space-y-5">
      <FormAlert
        title="Tautan reset tidak valid atau sudah kedaluwarsa"
        description="Minta tautan baru untuk mengatur ulang kata sandi akunmu."
      />
      <Link
        href="/lupa-sandi"
        className={buttonVariants({
          variant: "primary",
          size: "lg",
          className: "w-full",
        })}
      >
        Minta tautan baru
      </Link>
      <p className="text-center text-sm text-muted">
        <Link
          href="/masuk"
          className="font-semibold text-ink underline underline-offset-2"
        >
          Kembali ke halaman masuk
        </Link>
      </p>
    </div>
  );
}

export function ResetPasswordForm({ token }: { token: string | null }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [confirmError, setConfirmError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidToken, setInvalidToken] = useState(!token);
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || !token) {
      return;
    }

    let hasError = false;
    if (!newPassword) {
      setPasswordError("Kata sandi baru wajib diisi");
      hasError = true;
    } else if (newPassword.length > 128) {
      setPasswordError("Kata sandi baru maksimal 128 karakter");
      hasError = true;
    } else if (!isValidPassword(newPassword)) {
      setPasswordError(PASSWORD_REQUIREMENT);
      hasError = true;
    } else {
      setPasswordError(undefined);
    }

    if (confirmPassword !== newPassword) {
      setConfirmError("Ulangi kata sandi baru harus sama");
      hasError = true;
    } else {
      setConfirmError(undefined);
    }

    if (hasError) {
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword, token }),
      });
      const payload = await readJsonSafe<ResetPasswordResponse>(response);

      if (!response.ok) {
        const errorCode = getAuthErrorCode(payload);
        const message = (payload?.message ?? "").toLowerCase();

        if (response.status === 429) {
          setFormError(
            "Terlalu banyak percobaan. Tunggu beberapa saat, lalu coba lagi.",
          );
          return;
        }
        if (
          errorCode === "INVALID_TOKEN" ||
          message.includes("invalid token") ||
          response.status === 404
        ) {
          setInvalidToken(true);
          return;
        }
        if (errorCode === "INVALID_PASSWORD" || message.includes("password")) {
          setPasswordError(
            payload?.message || PASSWORD_REQUIREMENT,
          );
          return;
        }

        setFormError(
          "Kata sandi belum dapat diubah. Periksa data kamu lalu coba lagi.",
        );
        return;
      }

      setSuccess(true);
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setFormError(
        "Permintaan gagal terkirim. Periksa koneksi internet lalu coba lagi.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        Akun
      </p>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-ink">
        Atur ulang kata sandi
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Buat kata sandi baru untuk akunmu, lalu masuk kembali ke halaman utama.
      </p>

      {invalidToken ? (
        <InvalidResetLink />
      ) : success ? (
        <div className="mt-6 space-y-5">
          <FormAlert
            variant="success"
            title="Kata sandi berhasil diubah"
            description="Silakan masuk menggunakan kata sandi baru kamu."
          />
          <Link
            href="/masuk"
            className={buttonVariants({
              variant: "primary",
              size: "lg",
              className: "w-full",
            })}
          >
            Masuk ke akun
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {formError ? (
            <FormAlert title="Gagal mengubah kata sandi" description={formError} />
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="reset-new-password"
                className="block text-[13px] font-semibold text-ink"
              >
                Kata sandi baru
              </label>
              <span className="text-xs text-muted">Minimal 8 karakter</span>
            </div>
            <Input
              id="reset-new-password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              maxLength={128}
              placeholder="........"
              value={newPassword}
              onChange={(event) => {
                setNewPassword(event.target.value);
                setPasswordError(undefined);
                setFormError(null);
              }}
              error={passwordError}
              aria-invalid={passwordError ? true : undefined}
              containerClassName="space-y-0"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-confirm-password"
              className="block text-[13px] font-semibold text-ink"
            >
              Ulangi kata sandi baru
            </label>
            <Input
              id="reset-confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              maxLength={128}
              placeholder="........"
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setConfirmError(undefined);
                setFormError(null);
              }}
              error={confirmError}
              aria-invalid={confirmError ? true : undefined}
              containerClassName="space-y-0"
            />
          </div>

          <p className="rounded-xl bg-sand px-4 py-2.5 text-xs text-muted">
            Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.
          </p>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Menyimpan kata sandi..." : "Simpan kata sandi baru"}
          </Button>

          <p className="text-center text-sm text-muted">
            <Link
              href="/masuk"
              className="font-semibold text-ink underline underline-offset-2"
            >
              Kembali ke halaman masuk
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
