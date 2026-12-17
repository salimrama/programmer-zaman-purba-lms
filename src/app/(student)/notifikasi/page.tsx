import type { Metadata } from "next";
import { StudentShell } from "@/components/student/StudentShell";
import {
  getUnreadNotificationCount,
  requireStudentSession,
} from "@/components/student/server-session";
import {
  NotificationList,
  type NotificationItem,
} from "@/components/student/NotificationList";
import { prisma } from "@/lib/db";
import { formatRelativeTimeId } from "@/components/student/utils";

export const metadata: Metadata = {
  title: "Notifikasi",
};

export default async function NotifikasiPage() {
  const user = await requireStudentSession("/notifikasi");
  const unreadNotifications = await getUnreadNotificationCount(user.id);

  const notifications = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      title: true,
      message: true,
      link: true,
      isRead: true,
      createdAt: true,
    },
  });

  const items: NotificationItem[] = notifications.map((notification) => ({
    id: notification.id,
    title: notification.title,
    message: notification.message,
    link: notification.link,
    isRead: notification.isRead,
    createdAt: notification.createdAt.toISOString(),
    timeLabel: formatRelativeTimeId(notification.createdAt),
  }));

  return (
    <StudentShell
      user={{
        name: user.name,
        role: user.role,
        unreadNotifications,
      }}
    >
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          NOTIFIKASI
        </p>
        <h1 className="mt-1.5 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Notifikasi
        </h1>
        <p className="mt-2 text-sm text-muted">
          Pembaruan pesanan, kelas, dan pengumuman terbaru.
        </p>
      </header>

      <NotificationList initialItems={items} />
    </StudentShell>
  );
}
