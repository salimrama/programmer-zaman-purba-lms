import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StudentShell } from "@/components/student/StudentShell";
import {
  getUnreadNotificationCount,
  requireStudentSession,
} from "@/components/student/server-session";
import { ProfileClient } from "@/components/student/ProfileClient";
import { prisma } from "@/lib/db";
import { formatDateId } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Profil",
};

export default async function ProfilPage() {
  const sessionUser = await requireStudentSession("/profil");

  const [dbUser, activeCourseCount, orderCount, certificateCount, unread] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: sessionUser.id },
        select: {
          id: true,
          code: true,
          name: true,
          email: true,
          image: true,
          phone: true,
          city: true,
          role: true,
          status: true,
          emailVerified: true,
          twoFactorEnabled: true,
          prefWeeklySummary: true,
          prefPromo: true,
          createdAt: true,
        },
      }),
      prisma.enrollment.count({
        where: {
          userId: sessionUser.id,
          status: "ACTIVE",
        },
      }),
      prisma.order.count({
        where: { userId: sessionUser.id },
      }),
      prisma.certificate.count({
        where: { userId: sessionUser.id },
      }),
      getUnreadNotificationCount(sessionUser.id),
    ]);

  if (!dbUser) {
    redirect("/sesi-berakhir");
  }

  return (
    <StudentShell
      user={{
        name: dbUser.name,
        role: dbUser.role,
        unreadNotifications: unread,
      }}
    >
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          AKUN SAYA
        </p>
        <h1 className="mt-1.5 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Profil
        </h1>
        <p className="mt-2 text-sm text-muted">
          Kelola data pribadi, keamanan akun, dan preferensi emailmu.
        </p>
      </header>

      <div className="mt-6">
        <ProfileClient
          profile={{
            id: dbUser.id,
            code: dbUser.code,
            name: dbUser.name,
            email: dbUser.email,
            image: dbUser.image,
            phone: dbUser.phone ?? "",
            city: dbUser.city ?? "",
            role: dbUser.role,
            emailVerified: dbUser.emailVerified,
            twoFactorEnabled: dbUser.twoFactorEnabled,
            prefWeeklySummary: dbUser.prefWeeklySummary,
            prefPromo: dbUser.prefPromo,
            joinedLabel: formatDateId(dbUser.createdAt),
            activeCourseCount,
            orderCount,
            certificateCount,
          }}
        />
      </div>
    </StudentShell>
  );
}
