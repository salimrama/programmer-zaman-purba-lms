import { connection } from "next/server";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin";
import { AdminAccountForm } from "@/components/admin/AdminAccountForm";
import { requireSuperAdminPage } from "@/app/admin/_lib/auth";
import { prisma } from "@/lib/db";

export const instant = false;

export default async function AdminEditAdminPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const currentAdmin = await requireSuperAdminPage();
  const target = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      status: true,
    },
  });

  if (
    !target ||
    (target.role !== "ADMIN" && target.role !== "SUPER_ADMIN")
  ) {
    notFound();
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Admin / Edit admin"
        title="Edit admin"
        description="Perbarui data admin atau atur perannya."
      />
      <AdminAccountForm
        mode="edit"
        isSelf={currentAdmin.id === target.id}
        initial={{
          id: target.id,
          code: target.code,
          name: target.name,
          email: target.email,
          phone: target.phone,
          role: target.role,
          status: target.status,
        }}
      />
    </div>
  );
}
