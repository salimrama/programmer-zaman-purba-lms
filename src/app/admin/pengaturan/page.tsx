import { connection } from "next/server";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { requireAdminPage } from "@/app/admin/_lib/auth";

export const instant = false;

export default async function AdminSettingsPage() {
  await connection();
  const admin = await requireAdminPage();
  return (
    <SettingsForm
      initial={{
        prefAdminNewOrder: admin.prefAdminNewOrder,
        prefAdminPaymentReceived: admin.prefAdminPaymentReceived,
        prefAdminDailySummary: admin.prefAdminDailySummary,
      }}
    />
  );
}
