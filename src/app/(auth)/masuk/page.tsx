import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import {
  AuthFormCard,
  AuthInfoCard,
  AuthPageFallback,
  AuthSplitCard,
} from "../_components/AuthCards";
import { LoginForm } from "../_components/LoginForm";
import { getSafeNextPath, resolveStudentDestination } from "../_lib/auth";

export const metadata = {
  title: "Masuk",
};

interface MasukPageProps {
  searchParams: Promise<{
    next?: string | string[];
    email?: string | string[];
  }>;
}

interface SessionUserShape {
  role?: string;
  status?: string;
}

async function MasukContent({ searchParams }: MasukPageProps) {
  await connection();
  const params = await searchParams;
  const nextValue = Array.isArray(params.next) ? params.next[0] : params.next;
  const emailValue = Array.isArray(params.email) ? params.email[0] : params.email;
  const safeNext = getSafeNextPath(nextValue);

  const session = await auth.api
    .getSession({ headers: await headers() })
    .catch(() => null);
  if (session?.user) {
    const user = session.user as SessionUserShape;
    if (user.status === "ACTIVE") {
      redirect(resolveStudentDestination(safeNext, user.role));
    }
  }

  return (
    <AuthSplitCard
      info={
        <AuthInfoCard
          tone="lime"
          number="01"
          title="Lanjut belajar dengan arah yang jelas."
          bullets={[
            "Kelas mandiri dengan modul terbuka",
            "Akses selamanya setelah pembelian",
            "Sertifikat setelah semua materi selesai",
          ]}
          footer="Sekali bayar · akses selamanya"
        />
      }
    >
      <AuthFormCard>
        <LoginForm
          nextPath={safeNext}
          initialEmail={typeof emailValue === "string" ? emailValue.slice(0, 254) : ""}
        />
      </AuthFormCard>
    </AuthSplitCard>
  );
}

export default function MasukPage({ searchParams }: MasukPageProps) {
  return (
    <Suspense fallback={<AuthPageFallback />}>
      <MasukContent searchParams={searchParams} />
    </Suspense>
  );
}
