import { connection } from "next/server";
import { ProfileClient } from "@/components/admin/ProfileClient";
import { requireAdminPage } from "@/app/admin/_lib/auth";
import { formatShortDateId } from "@/app/admin/_lib/format";
import { prisma } from "@/lib/db";

export const instant = false;

export default async function AdminProfilePage() {
  await connection();
  const admin = await requireAdminPage();
  const [account, sessionCount] = await Promise.all([
    prisma.account.findFirst({
      where: { userId: admin.id, providerId: "credential" },
      select: { updatedAt: true },
    }),
    prisma.session.count({
      where: { userId: admin.id, expiresAt: { gt: new Date() } },
    }),
  ]);

  return (
    <ProfileClient
      admin={{
        id: admin.id,
        code: admin.code,
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
        city: admin.city,
        role: admin.role,
        status: admin.status,
        joinedLabel: formatShortDateId(admin.createdAt),
      }}
      security={{
        passwordUpdatedLabel: account
          ? formatShortDateId(account.updatedAt)
          : "belum tercatat",
        sessionCount,
      }}
    />
  );
}
