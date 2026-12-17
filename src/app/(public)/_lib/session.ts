import { headers } from "next/headers";
import type { NavbarUser } from "@/components/layout/PublicNavbar";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export interface PublicSessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  onboardingData: unknown;
}

export async function getPublicSessionUser(): Promise<PublicSessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (!session?.user) {
      return null;
    }
    const user = session.user as Record<string, unknown>;
    return {
      id: typeof user.id === "string" ? user.id : "",
      name: typeof user.name === "string" ? user.name : "",
      email: typeof user.email === "string" ? user.email : "",
      role: typeof user.role === "string" ? user.role : "STUDENT",
      status: typeof user.status === "string" ? user.status : "ACTIVE",
      onboardingData: user.onboardingData ?? null,
    };
  } catch {
    return null;
  }
}

export async function getNavbarUser(): Promise<NavbarUser | null> {
  const user = await getPublicSessionUser();
  if (!user || !user.id) {
    return null;
  }

  let unreadNotifications = 0;
  try {
    unreadNotifications = await prisma.notification.count({
      where: { userId: user.id, isRead: false },
    });
  } catch {
    unreadNotifications = 0;
  }

  return {
    name: user.name,
    role: user.role,
    unreadNotifications,
  };
}
