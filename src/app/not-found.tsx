import Link from "next/link";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { buttonVariants } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col">
      <PublicNavbar user={null} />
      <main className="flex flex-1 items-center justify-center px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-xl text-center">
          <p
            aria-hidden="true"
            className="font-serif text-7xl font-semibold leading-none tracking-tight text-ink sm:text-8xl"
          >
            404
          </p>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Halaman tidak ditemukan
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-base">
            Alamat ini tidak ada atau halamannya sudah dipindah. Periksa
            tautanmu atau mulai dari beranda.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className={buttonVariants({ variant: "coral", size: "md" })}
            >
              Kembali ke beranda
            </Link>
            <Link
              href="/kelas"
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              Jelajahi kelas
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
