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

export async function getSessionUser(): Promise<StudentSessionUser | null> {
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
        image: true,
        role: true,
        status: true,
        banned: true,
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
      status: user.banned ? "SUSPENDED" : user.status,
      twoFactorEnabled: user.twoFactorEnabled,
    };
  } catch (error) {
    if (isInvalidSessionError(error)) {
      return null;
    }
    if (isNextPrerenderInterrupt(error)) {
      throw error;
    }
    console.error("[student-session] Gagal memverifikasi sesi siswa:", error);
    throw error;
  }
}

export async function requireStudentSession(nextPath: string) {
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    redirect(`/sesi-berakhir?next=${encodeURIComponent(nextPath)}`);
  }
  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
    redirect("/admin");
  }
  if (user.role !== "STUDENT") {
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
