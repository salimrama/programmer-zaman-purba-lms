import type { ReactNode } from "react";
import { AdminSidebar } from "@/components/layout/AdminSidebar";
import { prisma } from "@/lib/db";
import { requireAdminPage } from "@/app/admin/_lib/auth";

export const instant = false;

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await requireAdminPage();
  const [pendingForumCount, pendingMessageCount] = await Promise.all([
    prisma.forumThread.count({
      where: { isAnsweredByAdmin: false },
    }),
    prisma.supportMessage.count({
      where: { isResolved: false },
    }),
  ]);

  return (
    <div className="min-h-screen bg-cream lg:flex">
      <AdminSidebar
        admin={{
          name: admin.name,
          username: admin.name,
          role: admin.role,
        }}
        pendingForumCount={pendingForumCount}
        pendingMessageCount={pendingMessageCount}
      />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
