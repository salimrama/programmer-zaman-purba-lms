import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { AnimatedAuthEntrance } from "@/components/auth/AnimatedAuthEntrance";
import {
  AuthFormCard,
  AuthInfoCard,
  AuthPageFallback,
  AuthSplitCard,
} from "../../_components/AuthCards";
import { AdminLoginForm } from "../../_components/AdminLoginForm";
import { getSafeNextPath } from "../../_lib/auth";

export const metadata = {
  title: "Masuk admin",
};

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);

interface AdminMasukPageProps {
  searchParams: Promise<{
    next?: string | string[];
    alasan?: string | string[];
  }>;
}

interface SessionUserShape {
  role?: string;
  status?: string;
}

async function AdminMasukContent({ searchParams }: AdminMasukPageProps) {
  await connection();
  const params = await searchParams;
  const nextValue = Array.isArray(params.next) ? params.next[0] : params.next;
  const alasanValue = Array.isArray(params.alasan)
    ? params.alasan[0]
    : params.alasan;
  const safeNext = getSafeNextPath(nextValue);

  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user) {
    const user = session.user as SessionUserShape;
    if (
      user.role &&
      ADMIN_ROLES.has(user.role) &&
      user.status === "ACTIVE"
    ) {
      redirect(safeNext?.startsWith("/admin") ? safeNext : "/admin");
    }
  }

  return (
    <AnimatedAuthEntrance>
      <AuthSplitCard
        info={
          <AuthInfoCard
            tone="lime"
            eyebrow="Panel admin"
            withLockIcon
            title="Kelola pesanan, kelas, dan siswa dari satu tempat."
            bullets={[
              "Verifikasi pembayaran dan refund",
              "Kelola kelas, paket, dan kupon",
              "Semua aksi tercatat di audit log",
            ]}
            footer="Khusus admin · akses terbatas"
          />
        }
      >
        <AuthFormCard>
          <AdminLoginForm
            nextPath={safeNext}
            initialError={alasanValue === "akses" ? "akses" : null}
            passwordChanged={alasanValue === "password-diubah"}
          />
        </AuthFormCard>
      </AuthSplitCard>
    </AnimatedAuthEntrance>
  );
}

export default function AdminMasukPage({
  searchParams,
}: AdminMasukPageProps) {
  return (
    <Suspense fallback={<AuthPageFallback />}>
      <AdminMasukContent searchParams={searchParams} />
    </Suspense>
  );
}
