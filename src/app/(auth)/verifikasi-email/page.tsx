import { Suspense } from "react";
import { connection } from "next/server";
import { AnimatedAuthEntrance } from "@/components/auth/AnimatedAuthEntrance";
import {
  AuthFormCard,
  AuthInfoCard,
  AuthPageFallback,
  AuthSplitCard,
} from "../_components/AuthCards";
import { EmailOtpForm } from "../_components/EmailOtpForm";
import { isValidEmail } from "../_lib/auth";

export const metadata = {
  title: "Verifikasi email",
};

interface VerifikasiEmailPageProps {
  searchParams: Promise<{
    email?: string | string[];
  }>;
}

async function VerifikasiEmailContent({
  searchParams,
}: VerifikasiEmailPageProps) {
  await connection();
  const params = await searchParams;
  const emailValue = Array.isArray(params.email) ? params.email[0] : params.email;
  const email =
    typeof emailValue === "string" ? emailValue.trim().slice(0, 254) : "";
  const emailValid = email.length > 0 && isValidEmail(email);

  return (
    <AnimatedAuthEntrance>
      <AuthSplitCard
        info={
          <AuthInfoCard
            tone="lime"
            eyebrow="Verifikasi akun"
            number="03"
            title="Satu kode, akunmu siap dipakai."
            bullets={[
              "Kode 6 digit dikirim ke email terdaftar",
              "Berlaku 10 menit dengan maksimal 5 kali percobaan",
              "Jangan bagikan kode ini kepada siapa pun",
            ]}
            footer="SEKALI BAYAR · AKSES SELAMANYA"
          />
        }
      >
        <AuthFormCard>
          <EmailOtpForm email={email} emailValid={emailValid} />
        </AuthFormCard>
      </AuthSplitCard>
    </AnimatedAuthEntrance>
  );
}

export default function VerifikasiEmailPage({
  searchParams,
}: VerifikasiEmailPageProps) {
  return (
    <Suspense fallback={<AuthPageFallback />}>
      <VerifikasiEmailContent searchParams={searchParams} />
    </Suspense>
  );
}
