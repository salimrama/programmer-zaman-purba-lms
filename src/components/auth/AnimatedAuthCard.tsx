"use client";

import { useState } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import { LoginForm } from "@/app/(auth)/_components/LoginForm";
import { RegisterForm } from "@/app/(auth)/_components/RegisterForm";
import { cn } from "@/lib/utils";

export type AuthMode = "login" | "register";

interface AnimatedAuthCardProps {
  initialMode: AuthMode;
  nextPath?: string | null;
  initialEmail?: string;
}

interface AuthPanelCopy {
  tone: string;
  number: string;
  title: string;
  bullets: string[];
  footer: string;
  path: string;
}

const PANEL_COPY: Record<AuthMode, AuthPanelCopy> = {
  login: {
    tone: "#B8E356",
    number: "01",
    title: "Lanjut belajar dengan arah yang jelas.",
    bullets: [
      "Kelas mandiri dengan modul terbuka",
      "Akses selamanya setelah pembelian",
      "Sertifikat setelah semua materi selesai",
    ],
    footer: "SEKALI BAYAR · AKSES SELAMANYA",
    path: "/masuk",
  },
  register: {
    tone: "#9E8FB2",
    number: "02",
    title: "Mulai dari nol, sampai bisa.",
    bullets: [
      "Kelas mandiri dengan modul terbuka",
      "Akses selamanya setelah pembelian",
      "Sertifikat setelah semua materi selesai",
    ],
    footer: "SEKALI BAYAR · AKSES SELAMANYA",
    path: "/daftar",
  },
};

function InfoPanelContent({ copy }: { copy: AuthPanelCopy }) {
  return (
    <div className="flex h-full flex-col justify-between">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
          Programmer Zaman Purba
        </p>
        <p className="mt-5 font-serif text-7xl font-semibold leading-none tracking-tight text-ink sm:text-8xl">
          {copy.number}
        </p>
        <h2 className="mt-6 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
          {copy.title}
        </h2>
        <ul className="mt-8 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-ink marker:text-ink">
          {copy.bullets.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <p className="mt-8 border-t border-ink/40 pt-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">
        {copy.footer}
      </p>
    </div>
  );
}

export function AnimatedAuthCard({
  initialMode,
  nextPath,
  initialEmail = "",
}: AnimatedAuthCardProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const shouldReduceMotion = useReducedMotion();
  const copy = PANEL_COPY[mode];

  function handleModeChange(nextMode: AuthMode) {
    if (nextMode === mode) {
      return;
    }

    setMode(nextMode);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const query = params.toString();
      const nextUrl = `${PANEL_COPY[nextMode].path}${query ? `?${query}` : ""}`;
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }

  const containerVariants: Variants = {
    hidden: {},
    show: {
      transition: {
        staggerChildren: shouldReduceMotion ? 0 : 0.05,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: shouldReduceMotion ? 0 : 10 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: shouldReduceMotion ? 0 : 0.24, ease: "easeOut" },
    },
  };

  const formPanelTransition = shouldReduceMotion
    ? { duration: 0 }
    : { duration: 0.24, ease: "easeOut" as const };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={
          shouldReduceMotion ? false : { opacity: 0, y: 18, scale: 0.985 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{
          duration: shouldReduceMotion ? 0 : 0.4,
          ease: "easeOut",
        }}
        className="relative mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border-2 border-[#182218] bg-surface shadow-[6px_6px_0_#182218]"
      >
        <div className="border-b-2 border-[#182218] bg-cream/60 p-3 md:hidden">
          <div
            role="group"
            aria-label="Pilih mode masuk atau daftar"
            className="relative flex rounded-xl border-[1.5px] border-[#182218] bg-surface p-1"
          >
            {(["login", "register"] as const).map((item) => {
              const active = mode === item;
              const label = item === "login" ? "Masuk" : "Daftar";
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleModeChange(item)}
                  className={cn(
                    "relative flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors",
                    active ? "text-ink" : "text-muted hover:text-ink",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="animated-auth-mobile-indicator"
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg border-[1.5px] border-[#182218] shadow-[2px_2px_0_#182218]"
                      style={{ backgroundColor: PANEL_COPY[item].tone }}
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 32 }
                      }
                    />
                  ) : null}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2">
          <div
            className={cn(
              "relative z-0 flex flex-col justify-center p-6 sm:p-8 md:min-h-[620px] md:p-10 lg:p-12",
              mode === "login"
                ? "md:col-start-1 md:row-start-1 md:border-r-2 md:border-[#182218]"
                : "md:col-start-2 md:row-start-1 md:border-l-2 md:border-[#182218]",
            )}
          >
            <AnimatePresence mode="wait">
              {mode === "login" ? (
                <motion.div
                  key="login-form"
                  initial={{
                    opacity: 0,
                    x: shouldReduceMotion ? 0 : -14,
                  }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{
                    opacity: 0,
                    x: shouldReduceMotion ? 0 : -14,
                  }}
                  transition={formPanelTransition}
                >
                  <LoginForm
                    nextPath={nextPath}
                    initialEmail={initialEmail}
                    onSwitchMode={() => handleModeChange("register")}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="register-form"
                  initial={{
                    opacity: 0,
                    x: shouldReduceMotion ? 0 : 14,
                  }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{
                    opacity: 0,
                    x: shouldReduceMotion ? 0 : 14,
                  }}
                  transition={formPanelTransition}
                >
                  <RegisterForm
                    onSwitchMode={() => handleModeChange("login")}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <motion.aside
            aria-label="Keunggulan Programmer Zaman Purba"
            className={cn(
              "absolute inset-y-0 left-0 z-10 hidden w-1/2 flex-col justify-between p-8 md:flex lg:p-10",
              mode === "login"
                ? "border-l-2 border-[#182218]"
                : "border-r-2 border-[#182218]",
            )}
            initial={false}
            animate={{
              x: mode === "login" ? "100%" : "0%",
              backgroundColor: copy.tone,
            }}
            transition={{
              x: shouldReduceMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 260, damping: 30, mass: 0.9 },
              backgroundColor: {
                duration: shouldReduceMotion ? 0 : 0.35,
                ease: "easeOut",
              },
            }}
          >
            <AnimatePresence mode="wait" custom={mode}>
              <motion.div
                key={mode}
                variants={containerVariants}
                initial={shouldReduceMotion ? "show" : "hidden"}
                animate="show"
                exit={{
                  opacity: 0,
                  y: shouldReduceMotion ? 0 : -8,
                  transition: { duration: shouldReduceMotion ? 0 : 0.14 },
                }}
                className="h-full"
              >
                <motion.div variants={itemVariants} className="h-full">
                  <InfoPanelContent copy={copy} />
                </motion.div>
              </motion.div>
            </AnimatePresence>
          </motion.aside>

          <motion.div
            className="border-t-2 border-[#182218] p-6 sm:p-8 md:hidden"
            initial={false}
            animate={{ backgroundColor: copy.tone }}
            transition={{
              backgroundColor: {
                duration: shouldReduceMotion ? 0 : 0.35,
                ease: "easeOut",
              },
            }}
          >
            <AnimatePresence mode="wait" custom={mode}>
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -8 }}
                transition={{
                  duration: shouldReduceMotion ? 0 : 0.22,
                  ease: "easeOut",
                }}
              >
                <InfoPanelContent copy={copy} />
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
      </motion.div>
    </MotionConfig>
  );
}
