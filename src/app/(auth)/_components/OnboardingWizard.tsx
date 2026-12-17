"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { FormAlert } from "./FormAlert";
import {
  ONBOARDING_EXPERIENCE_OPTIONS,
  ONBOARDING_FOCUS_OPTIONS,
  ONBOARDING_INTEREST_OPTIONS,
  ONBOARDING_STEP_COUNT,
  ONBOARDING_WEEKLY_OPTIONS,
  type OnboardingExperience,
  type OnboardingFocus,
  type OnboardingInterest,
  type OnboardingWeeklyGoal,
} from "../onboarding/options";

interface StepMeta {
  eyebrow: string;
  question: string;
  description: string;
}

const STEP_META: StepMeta[] = [
  {
    eyebrow: "Fokus / tujuan belajar",
    question: "Apa fokus utama yang ingin kamu pelajari saat ini?",
    description:
      "Pilih satu fokus yang paling sesuai. Jawabanmu membantu kami merekomendasikan kelas yang tepat di Beranda.",
  },
  {
    eyebrow: "Tingkat pengalaman coding",
    question: "Sejauh mana pengalamanmu di dunia pemrograman?",
    description:
      "Kami akan menyesuaikan kedalaman materi, dari konsep dasar sampai praktik profesional.",
  },
  {
    eyebrow: "Minat teknologi",
    question:
      "Bahasa pemrograman atau tools apa yang paling menarik minatmu?",
    description:
      "Bisa pilih lebih dari satu, maksimal 3. Tidak masalah kalau belum yakin, ada opsi khusus untuk pemula.",
  },
  {
    eyebrow: "Target waktu belajar",
    question:
      "Berapa banyak waktu yang bisa kamu luangkan dalam seminggu?",
    description:
      "Pilih ritme belajar yang realistis. Rekomendasi kelas akan disesuaikan dengan waktu belajarmu.",
  },
];

const UNSURE_INTEREST = "Belum tahu, pilihkan saja untuk saya";

export function OnboardingWizard() {
  const router = useRouter();

  const [step, setStep] = useState(0);
  const [focus, setFocus] = useState<OnboardingFocus | null>(null);
  const [experience, setExperience] = useState<OnboardingExperience | null>(
    null,
  );
  const [interests, setInterests] = useState<OnboardingInterest[]>([]);
  const [weeklyGoal, setWeeklyGoal] = useState<OnboardingWeeklyGoal | null>(
    null,
  );
  const [stepError, setStepError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState<"submit" | "skip" | null>(
    null,
  );

  const isSaving = savingAction !== null;
  const isMaxInterests = interests.length >= 3;

  function toggleInterest(value: OnboardingInterest) {
    setStepError(null);
    setSubmitError(null);

    if (value === UNSURE_INTEREST) {
      setInterests((current) =>
        current.length === 1 && current[0] === value ? [] : [value],
      );
      return;
    }

    setInterests((current) => {
      if (current.includes(value)) {
        return current.filter((item) => item !== value);
      }
      const withoutUnsure = current.filter((item) => item !== UNSURE_INTEREST);
      if (withoutUnsure.length >= 3) {
        return current;
      }
      return [...withoutUnsure, value];
    });
  }

  function validateStep() {
    if (step === 0 && !focus) {
      setStepError("Pilih satu fokus belajar untuk melanjutkan.");
      return false;
    }
    if (step === 1 && !experience) {
      setStepError("Pilih tingkat pengalamanmu untuk melanjutkan.");
      return false;
    }
    if (step === 2 && interests.length === 0) {
      setStepError("Pilih minimal satu minat teknologi untuk melanjutkan.");
      return false;
    }
    if (step === 3 && !weeklyGoal) {
      setStepError("Pilih target waktu belajar untuk melanjutkan.");
      return false;
    }
    setStepError(null);
    return true;
  }

  function handleNext() {
    if (!validateStep()) {
      return;
    }
    if (step < ONBOARDING_STEP_COUNT - 1) {
      setStep((current) => current + 1);
      setSubmitError(null);
    }
  }

  function handleBack() {
    setStepError(null);
    setSubmitError(null);
    setStep((current) => Math.max(0, current - 1));
  }

  async function submitAnswers(skipped: boolean) {
    if (isSaving) {
      return;
    }
    if (!skipped && !validateStep()) {
      return;
    }

    setSavingAction(skipped ? "skip" : "submit");
    setSubmitError(null);

    try {
      const body = skipped
        ? { skipped: true }
        : {
            skipped: false,
            focus,
            experience,
            interests,
            weeklyGoal,
          };
      const response = await fetch("/api/onboarding", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        setSubmitError(
          "Jawabanmu belum tersimpan. Periksa koneksi internet lalu coba lagi.",
        );
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setSubmitError(
        "Jawabanmu belum tersimpan. Periksa koneksi internet lalu coba lagi.",
      );
    } finally {
      setSavingAction(null);
    }
  }

  const meta = STEP_META[step];
  const helperText =
    step === 2
      ? `${interests.length} dari maksimal 3 pilihan dipilih`
      : "Pilih 1 jawaban · bisa diubah nanti";

  return (
    <section className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="rounded-full bg-olive px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-surface">
          Langkah {step + 1} dari {ONBOARDING_STEP_COUNT}
        </p>
        <button
          type="button"
          onClick={() => void submitAnswers(true)}
          disabled={isSaving}
          className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4 transition-colors hover:text-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          {savingAction === "skip" ? "Melewati..." : "Lewati dulu"}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-1.5" aria-hidden="true">
        {Array.from({ length: ONBOARDING_STEP_COUNT }, (_, index) => (
          <span
            key={index}
            className={cn(
              "h-1.5 rounded-full transition-colors",
              index <= step ? "bg-ink" : "bg-subtle",
            )}
          />
        ))}
      </div>

      <div className="mt-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#4a641d]">
          {meta.eyebrow}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
          {meta.question}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          {meta.description}
        </p>
      </div>

      {submitError ? (
        <FormAlert
          className="mt-5"
          title="Gagal menyimpan jawaban"
          description={submitError}
        />
      ) : null}

      {step === 0 ? (
        <fieldset className="mt-6 space-y-3 border-0 p-0">
          <legend className="sr-only">{meta.question}</legend>
          {ONBOARDING_FOCUS_OPTIONS.map((option) => {
            const checked = focus === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors",
                  checked
                    ? "border-ink bg-[#f0f7df] shadow-hard-sm"
                    : "border-subtle bg-cream hover:border-ink",
                )}
              >
                <input
                  type="radio"
                  name="onboarding-focus"
                  value={option.value}
                  checked={checked}
                  onChange={() => {
                    setFocus(option.value);
                    setStepError(null);
                  }}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                >
                  {checked ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-ink" />
                  ) : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
      ) : null}

      {step === 1 ? (
        <fieldset className="mt-6 space-y-3 border-0 p-0">
          <legend className="sr-only">{meta.question}</legend>
          {ONBOARDING_EXPERIENCE_OPTIONS.map((option) => {
            const checked = experience === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors",
                  checked
                    ? "border-ink bg-[#f0f7df] shadow-hard-sm"
                    : "border-subtle bg-cream hover:border-ink",
                )}
              >
                <input
                  type="radio"
                  name="onboarding-experience"
                  value={option.value}
                  checked={checked}
                  onChange={() => {
                    setExperience(option.value);
                    setStepError(null);
                  }}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                >
                  {checked ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-ink" />
                  ) : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
      ) : null}

      {step === 2 ? (
        <fieldset className="mt-6 border-0 p-0">
          <legend className="sr-only">{meta.question}</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ONBOARDING_INTEREST_OPTIONS.map((option) => {
              const checked = interests.includes(option.value);
              const isUnsure = option.value === UNSURE_INTEREST;
              const disabled = !checked && isMaxInterests && !isUnsure;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors",
                    checked
                      ? "border-ink bg-[#f0f7df] shadow-hard-sm"
                      : "border-subtle bg-cream",
                    disabled
                      ? "cursor-not-allowed opacity-50"
                      : "cursor-pointer hover:border-ink",
                  )}
                >
                  <input
                    type="checkbox"
                    name="onboarding-interests"
                    value={option.value}
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleInterest(option.value)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-[1.5px] border-ink bg-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-disabled:opacity-60"
                  >
                    {checked ? (
                      <Check className="h-3.5 w-3.5 text-ink" strokeWidth={3} />
                    ) : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">
                      {option.title}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                      {option.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      {step === 3 ? (
        <fieldset className="mt-6 space-y-3 border-0 p-0">
          <legend className="sr-only">{meta.question}</legend>
          {ONBOARDING_WEEKLY_OPTIONS.map((option) => {
            const checked = weeklyGoal === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors",
                  checked
                    ? "border-ink bg-[#f0f7df] shadow-hard-sm"
                    : "border-subtle bg-cream hover:border-ink",
                )}
              >
                <input
                  type="radio"
                  name="onboarding-weekly"
                  value={option.value}
                  checked={checked}
                  onChange={() => {
                    setWeeklyGoal(option.value);
                    setStepError(null);
                  }}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                >
                  {checked ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-ink" />
                  ) : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                    {option.description}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>
      ) : null}

      {stepError ? (
        <p role="alert" className="mt-3 text-xs font-medium text-[#a6261e]">
          {stepError}
        </p>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs text-muted">{helperText}</p>
        <div className="flex w-full flex-wrap items-center justify-end gap-3 sm:w-auto">
          {step > 0 ? (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="rounded-full border-[1.5px] border-ink"
              onClick={handleBack}
              disabled={isSaving}
            >
              Kembali
            </Button>
          ) : null}
          {step < ONBOARDING_STEP_COUNT - 1 ? (
            <Button type="button" size="lg" onClick={handleNext}>
              Lanjut
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              onClick={() => void submitAnswers(false)}
              disabled={isSaving}
            >
              {savingAction === "submit" ? "Menyimpan..." : "Lihat rekomendasi"}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
