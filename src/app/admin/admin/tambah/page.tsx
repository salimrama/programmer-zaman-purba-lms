import { AdminPageHeader } from "@/components/admin";
import { AdminAccountForm } from "@/components/admin/AdminAccountForm";
import { getSequencePreview } from "@/app/admin/_lib/format";

export const instant = false;

import { connection } from "next/server";

export default async function AdminCreateAdminPage() {
  await connection();
  const previewCode = await getSequencePreview("ADM");
  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Admin / Tambah admin"
        title="Tambah admin"
        description="Buat akun admin baru untuk tim Anda."
      />
      <AdminAccountForm mode="create" previewCode={previewCode} />
    </div>
  );
}
