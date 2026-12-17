import type { ReactNode } from "react";
import Link from "next/link";
import { PublicFooter } from "@/components/layout/PublicFooter";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-6 sm:px-6">
        <Link
          href="/"
          className="font-serif text-base font-semibold tracking-tight text-ink sm:text-lg"
        >
          Programmer Zaman Purba
        </Link>
        <Link
          href="/kontak"
          className="inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
        >
          Butuh bantuan?
        </Link>
      </header>
      <main className="flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>
      <PublicFooter />
    </div>
  );
}
