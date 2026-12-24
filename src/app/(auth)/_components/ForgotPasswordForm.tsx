"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, Input, buttonVariants } from "@/components/ui";
import { FormAlert } from "./FormAlert";
import { isValidEmail, readJsonSafe } from "../_lib/auth";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setEmailError("Email wajib diisi");
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setEmailError("Format email tidak valid");
      return;
    }
    setEmailError(undefined);
    setIsSubmitting(true);
    setFormError(null);

    try {
      const response = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      await readJsonSafe<{ status?: boolean; message?: string }>(response);

      if (response.status === 429) {
        setFormError(
          "Terlalu banyak permintaan reset. Tunggu beberapa saat, lalu coba lagi.",
        );
        return;
      }
      if (!response.ok) {
        setFormError(
          "Permintaan reset belum dapat diproses. Coba lagi beberapa saat lagi.",
        );
        return;
      }

      setSubmittedEmail(trimmedEmail);
    } catch {
      setFormError(
        "Permintaan reset gagal terkirim. Periksa koneksi internet lalu coba lagi.",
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
        Lupa kata sandi
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Masukkan email akunmu. Kami akan mengirim tautan untuk mengatur ulang
        kata sandi jika email tersebut terdaftar.
      </p>

      {submittedEmail ? (
        <div className="mt-6 space-y-5">
          <FormAlert
            variant="success"
            title="Jika email terdaftar, tautan reset sudah dikirim."
            description={
              <>
                Periksa kotak masuk atau folder spam untuk email{" "}
                <span className="font-semibold text-ink">
                  {submittedEmail}
                </span>
                . Tautan berlaku terbatas dan hanya bisa dipakai sekali.
              </>
            }
          />

          <Link
            href="/masuk"
            className={buttonVariants({
              variant: "primary",
              size: "lg",
              className: "w-full",
            })}
          >
            Kembali ke halaman masuk
          </Link>

          <p className="text-center text-sm text-muted">
            Belum menerima email?{" "}
            <button
              type="button"
              onClick={() => {
                setSubmittedEmail(null);
                setFormError(null);
              }}
              className="font-semibold text-ink underline underline-offset-2"
            >
              Kirim ulang tautan
            </button>
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {formError ? (
            <FormAlert title="Permintaan reset gagal" description={formError} />
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="forgot-email"
              className="block text-[13px] font-semibold text-ink"
            >
              Email
            </label>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="nama@email.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setEmailError(undefined);
                setFormError(null);
              }}
              error={emailError}
              aria-invalid={emailError ? true : undefined}
              containerClassName="space-y-0"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Mengirim tautan..." : "Kirim tautan reset"}
          </Button>

          <p className="text-center text-sm text-muted">
            Ingat kata sandimu?{" "}
            <Link
              href="/masuk"
              className="font-semibold text-ink underline underline-offset-2"
            >
              Masuk
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
