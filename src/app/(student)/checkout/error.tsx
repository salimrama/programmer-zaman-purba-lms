"use client";

import Link from "next/link";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Button, buttonVariants } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

export default function CheckoutError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar user={null} />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-16 sm:px-6">
        <EmptyState
          title="Halaman checkout gagal dimuat"
          description="Terjadi gangguan saat menyiapkan ringkasan pembayaran. Coba muat ulang halaman atau kembali ke katalog."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button type="button" onClick={reset}>
                Coba lagi
              </Button>
              <Link
                href="/kelas"
                className={buttonVariants({ variant: "secondary", size: "md" })}
              >
                Kembali ke katalog kelas
              </Link>
            </div>
          }
        />
      </main>
      <PublicFooter />
    </div>
  );
}
