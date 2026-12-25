import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/components/student/server-session";

export const instant = false;

export default async function StudentLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    redirect("/sesi-berakhir");
  }
  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
    redirect("/admin");
  }
  if (user.role !== "STUDENT") {
    redirect("/sesi-berakhir");
  }
  return <>{children}</>;
}
