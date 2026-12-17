import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Lock } from "lucide-react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { buttonVariants } from "@/components/ui";
import { getSafeNextPath } from "@/app/(auth)/_lib/auth";

export const metadata = {
  title: "Sesi berakhir",
};

interface SesiBerakhirPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

function SesiBerakhirBody({ nextPath }: { nextPath: string | null }) {
  const loginHref = nextPath
    ? `/masuk?next=${encodeURIComponent(nextPath)}`
    : "/masuk";

  return (
    <>
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border-[1.5px] border-ink bg-surface shadow-hard">
        <Lock
          aria-hidden="true"
          strokeWidth={1.5}
          className="h-9 w-9 text-ink"
        />
      </div>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        Sesi kamu berakhir
      </h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-base">
        Waktu masukmu sudah habis demi keamanan akun. Masuk kembali untuk
        melanjutkan.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href={loginHref}
          className={buttonVariants({ variant: "coral", size: "md" })}
        >
          Masuk
        </Link>
        <Link
          href="/"
          className={buttonVariants({ variant: "secondary", size: "md" })}
        >
          Kembali ke beranda
        </Link>
      </div>
    </>
  );
}

async function SesiBerakhirContent({ searchParams }: SesiBerakhirPageProps) {
  await connection();
  const params = await searchParams;
  const nextValue = Array.isArray(params.next) ? params.next[0] : params.next;
  const safeNext = getSafeNextPath(nextValue);
  return <SesiBerakhirBody nextPath={safeNext} />;
}

export default function SesiBerakhirPage({
  searchParams,
}: SesiBerakhirPageProps) {
  return (
    <div className="flex flex-1 flex-col">
      <PublicNavbar user={null} />
      <main className="flex flex-1 items-center justify-center px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-xl text-center">
          <Suspense fallback={<SesiBerakhirBody nextPath={null} />}>
            <SesiBerakhirContent searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
