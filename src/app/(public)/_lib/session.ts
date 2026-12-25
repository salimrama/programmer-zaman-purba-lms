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

function isNextPrerenderInterrupt(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    (error as { digest?: unknown }).digest === "HANGING_PROMISE_REJECTION"
  );
}

function isInvalidSessionError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error as {
    status?: unknown;
    statusCode?: unknown;
  };
  const statusCode =
    typeof candidate.statusCode === "number"
      ? candidate.statusCode
      : typeof candidate.status === "number"
        ? candidate.status
        : null;
  return statusCode !== null && statusCode >= 400 && statusCode < 500;
}

export async function getPublicSessionUser(): Promise<PublicSessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (!session?.user?.id) {
      return null;
    }
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        banned: true,
        onboardingData: true,
      },
    });
    if (!user || user.status !== "ACTIVE" || user.banned) {
      return null;
    }
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      onboardingData: user.onboardingData ?? null,
    };
  } catch (error) {
    if (isInvalidSessionError(error)) {
      return null;
    }
    if (isNextPrerenderInterrupt(error)) {
      throw error;
    }
    console.error("[public-session] Gagal memverifikasi sesi pengunjung:", error);
    throw error;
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
  } catch (error) {
    console.error(
      "[public-session] Gagal menghitung notifikasi belum dibaca:",
      error,
    );
    throw error;
  }

  return {
    name: user.name,
    role: user.role,
    unreadNotifications,
  };
}
