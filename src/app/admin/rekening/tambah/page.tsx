import { connection } from "next/server";
import { AdminPageHeader } from "@/components/admin";
import { BankAccountForm } from "@/components/admin/BankAccountForm";

export const instant = false;

export default async function AdminCreateBankAccountPage() {
  await connection();
  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Rekening / Tambah rekening"
        title="Tambah rekening"
        description="Tambahkan rekening tujuan pembayaran siswa."
      />
      <BankAccountForm mode="create" />
    </div>
  );
}
