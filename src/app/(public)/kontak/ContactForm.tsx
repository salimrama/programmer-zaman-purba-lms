"use client";

import { useState, type FormEvent } from "react";
import { Button, Input, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  CONTACT_CATEGORIES,
  type ContactCategory,
} from "../_lib/contact";

interface FieldErrors {
  senderName?: string;
  senderEmail?: string;
  category?: string;
  message?: string;
}

interface StatusState {
  variant: "error" | "success";
  title: string;
  description: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ContactFormProps {
  defaultName?: string;
  defaultEmail?: string;
  defaultCategory?: ContactCategory;
}

export function ContactForm({
  defaultName = "",
  defaultEmail = "",
  defaultCategory = "Pembayaran",
}: ContactFormProps) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [category, setCategory] = useState<ContactCategory>(defaultCategory);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<StatusState | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function clearFieldError(field: keyof FieldErrors) {
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();
    const nextErrors: FieldErrors = {};

    if (trimmedName.length < 2) {
      nextErrors.senderName = "Nama minimal 2 karakter.";
    }
    if (!trimmedEmail) {
      nextErrors.senderEmail = "Email wajib diisi.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.senderEmail = "Format email tidak valid.";
    }
    if (trimmedMessage.length < 10) {
      nextErrors.message = "Pesan minimal 10 karakter.";
    } else if (trimmedMessage.length > 5000) {
      nextErrors.message = "Pesan maksimal 5000 karakter.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStatus(null);
      return;
    }

    setIsSubmitting(true);
    setStatus(null);

    try {
      const response = await fetch("/api/public/contact", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: trimmedName,
          senderEmail: trimmedEmail,
          category,
          message: trimmedMessage,
        }),
      });

      let payload: { error?: string } | null = null;
      try {
        payload = (await response.json()) as { error?: string };
      } catch {
        payload = null;
      }

      if (!response.ok) {
        setStatus({
          variant: "error",
          title: "Pesan gagal dikirim",
          description:
            payload?.error ??
            "Periksa koneksi lalu coba lagi. Pesanmu belum terkirim.",
        });
        return;
      }

      setStatus({
        variant: "success",
        title: "Pesan terkirim",
        description: `Terima kasih, ${trimmedName}. Admin akan membalas ke ${trimmedEmail} dalam 1x24 jam.`,
      });
      setMessage("");
      setErrors({});
    } catch {
      setStatus({
        variant: "error",
        title: "Pesan gagal dikirim",
        description:
          "Periksa koneksi lalu coba lagi. Pesanmu belum terkirim.",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
      {status ? (
        <div
          role={status.variant === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-3 rounded-xl border bg-surface p-3.5",
            status.variant === "error"
              ? "border-[#a6261e]"
              : "border-[#265c2b]",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold",
              status.variant === "error"
                ? "bg-[#f7dcd8] text-[#a6261e]"
                : "bg-[#e3f1d8] text-[#265c2b]",
            )}
          >
            {status.variant === "error" ? "!" : "✓"}
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                "text-sm font-semibold",
                status.variant === "error" ? "text-ink" : "text-[#265c2b]",
              )}
            >
              {status.title}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              {status.description}
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="contact-name"
            className="block text-[13px] font-semibold text-ink"
          >
            Nama
          </label>
          <Input
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Nama lengkap"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearFieldError("senderName");
            }}
            error={errors.senderName}
            containerClassName="space-y-0"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="contact-email"
            className="block text-[13px] font-semibold text-ink"
          >
            Email
          </label>
          <Input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="nama@email.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              clearFieldError("senderEmail");
            }}
            error={errors.senderEmail}
            containerClassName="space-y-0"
          />
        </div>
      </div>

      <fieldset className="border-0 p-0">
        <legend className="text-[13px] font-semibold text-ink">
          Kategori masalah
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {CONTACT_CATEGORIES.map((item) => {
            const active = category === item;
            return (
              <label key={item} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="contact-category"
                  value={item}
                  checked={active}
                  onChange={() => {
                    setCategory(item);
                    clearFieldError("category");
                  }}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink",
                    active
                      ? "border-ink bg-lime text-ink"
                      : "border-subtle bg-surface text-ink hover:border-ink",
                  )}
                >
                  {item}
                </span>
              </label>
            );
          })}
        </div>
        {errors.category ? (
          <p className="mt-1 text-xs text-[#a6261e]">{errors.category}</p>
        ) : null}
      </fieldset>

      <div className="space-y-1.5">
        <label
          htmlFor="contact-message"
          className="block text-[13px] font-semibold text-ink"
        >
          Pesan
        </label>
        <Textarea
          id="contact-message"
          name="message"
          rows={6}
          placeholder="Tulis pertanyaan atau kendalamu di sini..."
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            clearFieldError("message");
            if (status?.variant === "success") {
              setStatus(null);
            }
          }}
          error={errors.message}
          containerClassName="space-y-0"
        />
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting}
        className="min-w-40"
      >
        {isSubmitting ? "Mengirim..." : "Kirim pesan"}
      </Button>
    </form>
  );
}
