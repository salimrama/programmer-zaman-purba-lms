"use client";

import Link from "next/link";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Button, buttonVariants } from "@/components/ui";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <div className="flex flex-1 flex-col">
      <PublicNavbar user={null} />
      <main className="flex flex-1 items-center justify-center px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-xl text-center">
          <p
            aria-hidden="true"
            className="font-serif text-7xl font-semibold leading-none tracking-tight text-ink sm:text-8xl"
          >
            500
          </p>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Ada gangguan sistem
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-base">
            Permintaanmu gagal diproses karena gangguan di server. Coba lagi
            beberapa saat lagi.
          </p>
          {error.digest ? (
            <p className="mt-2 text-xs text-muted">
              Kode referensi: {error.digest}
            </p>
          ) : null}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button type="button" variant="coral" size="md" onClick={reset}>
              Coba lagi
            </Button>
            <Link
              href="/kontak"
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              Hubungi admin
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
