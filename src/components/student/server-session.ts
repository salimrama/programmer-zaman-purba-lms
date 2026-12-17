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

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        role: true,
        status: true,
        twoFactorEnabled: true,
      },
    });
    if (!user) {
      return null;
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image ?? null,
      role: user.role,
      status: user.status,
      twoFactorEnabled: user.twoFactorEnabled,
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
