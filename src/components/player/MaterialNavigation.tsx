"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/Button";

export interface MaterialNavigationProps {
  courseSlug: string;
  materialId: string;
  materialType: string;
  materialTitle: string;
  materialMeta: string;
  isCompleted: boolean;
  previousHref: string | null;
  nextHref: string | null;
  nextLocked: boolean;
  nextTitle?: string | null;
  hideHeading?: boolean;
}

export function MaterialNavigation({
  courseSlug,
  materialId,
  materialType,
  materialTitle,
  materialMeta,
  isCompleted,
  previousHref,
  nextHref,
  nextLocked,
  nextTitle,
  hideHeading = false,
}: MaterialNavigationProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const isQuiz = materialType === "QUIZ";

  async function handleMarkComplete() {
    if (pending || isCompleted) {
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/learning/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ materialId }),
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            success?: boolean;
            progressPercent?: number;
            certificateWarning?: string | null;
            error?: string;
          }
        | null;

      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Gagal menandai materi selesai");
      }

      toast.success("Materi ditandai selesai", {
        description:
          typeof payload.progressPercent === "number"
            ? `Progres kelas sekarang ${payload.progressPercent}%.`
            : undefined,
      });

      if (payload.certificateWarning) {
        toast.warning("Sertifikat belum dapat dibuat", {
          description: payload.certificateWarning,
        });
      }

      if ((payload.progressPercent ?? 0) >= 100) {
        router.push(`/belajar/${courseSlug}/selesai`);
      }
      router.refresh();
    } catch (error) {
      toast.error("Gagal menandai materi selesai", {
        description:
          error instanceof Error
            ? error.message
            : "Periksa koneksi lalu coba lagi.",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      {!hideHeading && (
        <div>
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {materialTitle}
          </h2>
          <p className="mt-1 text-xs text-muted">{materialMeta}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {previousHref ? (
            <Link
              href={previousHref}
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              Sebelumnya
            </Link>
          ) : (
            <Button variant="secondary" disabled>
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              Sebelumnya
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isQuiz ? (
            isCompleted ? (
              <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-lime px-5 text-sm font-medium text-ink">
                <Check aria-hidden="true" className="h-4 w-4" />
                Selesai
              </span>
            ) : null
          ) : isCompleted ? (
            <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-lime px-5 text-sm font-medium text-ink">
              <Check aria-hidden="true" className="h-4 w-4" />
              Selesai
            </span>
          ) : (
            <Button
              onClick={() => void handleMarkComplete()}
              disabled={pending}
            >
              {pending ? (
                <>
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Check aria-hidden="true" className="h-4 w-4" />
                  Tandai selesai
                </>
              )}
            </Button>
          )}

          {nextHref ? (
            <Link
              href={nextHref}
              className={buttonVariants({ variant: "dark", size: "md" })}
              title={nextTitle ? `Lanjut ke ${nextTitle}` : undefined}
            >
              Selanjutnya
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          ) : nextLocked ? (
            <button
              type="button"
              disabled
              title={
                isQuiz
                  ? "Kirim jawaban kuis ini untuk membuka materi berikutnya"
                  : "Selesaikan materi ini untuk membuka materi berikutnya"
              }
              className={buttonVariants({ variant: "dark", size: "md" })}
            >
              <Lock aria-hidden="true" className="h-3.5 w-3.5" />
              Selanjutnya
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled
              className={buttonVariants({ variant: "dark", size: "md" })}
            >
              Selanjutnya
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
