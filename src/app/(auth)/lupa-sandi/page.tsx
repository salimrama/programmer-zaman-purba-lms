import { AnimatedAuthEntrance } from "@/components/auth/AnimatedAuthEntrance";
import {
  AuthFormCard,
  AuthInfoCard,
  AuthSplitCard,
} from "../_components/AuthCards";
import { ForgotPasswordForm } from "../_components/ForgotPasswordForm";

export const metadata = {
  title: "Lupa kata sandi",
};

export default function LupaSandiPage() {
  return (
    <AnimatedAuthEntrance>
      <AuthSplitCard
        info={
          <AuthInfoCard
            tone="purple"
            eyebrow="Akun"
            number="03"
            title="Atur ulang kata sandi tanpa mengulang dari awal."
            bullets={[
              "Tautan reset dikirim ke email terdaftar",
              "Tautan berlaku terbatas dan hanya sekali pakai",
              "Kata sandi baru minimal 8 karakter dengan huruf dan angka",
            ]}
            footer="SEKALI BAYAR · AKSES SELAMANYA"
          />
        }
      >
        <AuthFormCard>
          <ForgotPasswordForm />
        </AuthFormCard>
      </AuthSplitCard>
    </AnimatedAuthEntrance>
  );
}
