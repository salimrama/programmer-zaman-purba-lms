import type { ReactNode } from "react";
import { requireSuperAdminPage } from "@/app/admin/_lib/auth";

export const instant = false;

export default async function SuperAdminOnlyLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireSuperAdminPage();
  return <>{children}</>;
}
