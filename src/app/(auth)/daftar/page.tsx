import { AuthFormCard, AuthInfoCard } from "../_components/AuthCards";
import { RegisterForm } from "../_components/RegisterForm";

export const metadata = {
  title: "Daftar",
};

export default function DaftarPage() {
  return (
    <div className="mx-auto grid max-w-4xl grid-cols-1 items-stretch gap-6 md:grid-cols-2">
      <AuthInfoCard
        tone="purple"
        number="02"
        title="Mulai dari nol, sampai bisa."
        bullets={[
          "Kelas mandiri dengan modul terbuka",
          "Akses selamanya setelah pembelian",
          "Sertifikat setelah semua materi selesai",
        ]}
        footer="Sekali bayar · akses selamanya"
        className="order-2 md:order-1"
      />
      <AuthFormCard className="order-1 md:order-2">
        <RegisterForm />
      </AuthFormCard>
    </div>
  );
}
