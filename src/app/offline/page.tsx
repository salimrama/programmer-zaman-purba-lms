import Link from "next/link";
import { WifiOff } from "lucide-react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { buttonVariants } from "@/components/ui";
import { OfflineRetryButton } from "./OfflineRetryButton";

export const metadata = {
  title: "Koneksi terputus",
};

export default function OfflinePage() {
  return (
    <div className="flex flex-1 flex-col">
      <PublicNavbar user={null} />
      <main className="flex flex-1 items-center justify-center px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-xl text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border-[1.5px] border-ink bg-surface shadow-hard">
            <WifiOff
              aria-hidden="true"
              strokeWidth={1.5}
              className="h-9 w-9 text-ink"
            />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Koneksi terputus
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-base">
            Perangkatmu sedang tanpa koneksi internet. Sambungkan kembali lalu
            muat ulang halaman.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <OfflineRetryButton />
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
