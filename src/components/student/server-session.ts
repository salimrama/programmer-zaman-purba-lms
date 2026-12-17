import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export interface StudentSessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
  status: string;
  twoFactorEnabled: boolean;
}

export async function getSessionUser(): Promise<StudentSessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return null;
    }

    const raw = session.user as typeof session.user & {
      image?: string | null;
      role?: string;
      status?: string;
      twoFactorEnabled?: boolean;
    };

    return {
      id: raw.id,
      name: raw.name,
      email: raw.email,
      image: raw.image ?? null,
      role: raw.role ?? "STUDENT",
      status: raw.status ?? "ACTIVE",
      twoFactorEnabled: Boolean(raw.twoFactorEnabled),
    };
  } catch {
    return null;
  }
}

export async function requireStudentSession(nextPath: string) {
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    redirect(`/sesi-berakhir?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}

export async function getUnreadNotificationCount(userId: string) {
  return prisma.notification.count({
    where: {
      userId,
      isRead: false,
    },
  });
}
