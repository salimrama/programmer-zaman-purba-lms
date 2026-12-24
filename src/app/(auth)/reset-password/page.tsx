import { Suspense } from "react";
import { connection } from "next/server";
import { AnimatedAuthEntrance } from "@/components/auth/AnimatedAuthEntrance";
import {
  AuthFormCard,
  AuthInfoCard,
  AuthPageFallback,
  AuthSplitCard,
} from "../_components/AuthCards";
import { ResetPasswordForm } from "../_components/ResetPasswordForm";

export const metadata = {
  title: "Atur ulang kata sandi",
};

interface ResetPasswordPageProps {
  searchParams: Promise<{
    token?: string | string[];
  }>;
}

async function ResetPasswordContent({ searchParams }: ResetPasswordPageProps) {
  await connection();
  const params = await searchParams;
  const tokenValue = Array.isArray(params.token) ? params.token[0] : params.token;
  const token = typeof tokenValue === "string" ? tokenValue.trim() : "";

  return (
    <AnimatedAuthEntrance>
      <AuthSplitCard
        info={
          <AuthInfoCard
            tone="lime"
            eyebrow="Akun"
            withLockIcon
            title="Buat kata sandi baru untuk melanjutkan belajar."
            bullets={[
              "Minimal 8 karakter dengan huruf dan angka",
              "Gunakan kata sandi yang tidak dipakai di layanan lain",
              "Semua sesi lama akan diakhiri setelah reset",
            ]}
            footer="SEKALI BAYAR · AKSES SELAMANYA"
          />
        }
      >
        <AuthFormCard>
          <ResetPasswordForm token={token || null} />
        </AuthFormCard>
      </AuthSplitCard>
    </AnimatedAuthEntrance>
  );
}

export default function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  return (
    <Suspense fallback={<AuthPageFallback />}>
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}
