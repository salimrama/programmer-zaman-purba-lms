import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export interface StudentSessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
}

interface RawSession {
  user?: {
    id?: unknown;
    name?: unknown;
    email?: unknown;
    role?: unknown;
    status?: unknown;
  } | null;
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

function mapSessionUser(session: RawSession | null | undefined) {
  const user = session?.user;
  if (
    !user ||
    typeof user.id !== "string" ||
    typeof user.name !== "string" ||
    typeof user.email !== "string"
  ) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: typeof user.role === "string" ? user.role : "STUDENT",
    status: typeof user.status === "string" ? user.status : "ACTIVE",
  } satisfies StudentSessionUser;
}

async function resolveFreshStudent(
  session: RawSession | null | undefined,
): Promise<StudentSessionUser | null> {
  const mapped = mapSessionUser(session);
  if (!mapped) {
    return null;
  }
  const user = await prisma.user.findUnique({
    where: { id: mapped.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      banned: true,
    },
  });
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.banned ? "SUSPENDED" : user.status,
  };
}

async function loadFreshStudent(
  loadSession: () => Promise<RawSession | null>,
): Promise<StudentSessionUser | null> {
  try {
    const session = await loadSession();
    return await resolveFreshStudent(session);
  } catch (error) {
    if (isInvalidSessionError(error)) {
      return null;
    }
    if (isNextPrerenderInterrupt(error)) {
      throw error;
    }
    console.error("[payment/student] Gagal memverifikasi sesi siswa:", error);
    throw error;
  }
}

export async function getCurrentStudent(): Promise<StudentSessionUser | null> {
  return loadFreshStudent(
    async () =>
      (await auth.api.getSession({
        headers: await headers(),
      })) as RawSession | null,
  );
}

export async function getRequestStudent(
  request: Request,
): Promise<StudentSessionUser | null> {
  return loadFreshStudent(
    async () =>
      (await auth.api.getSession({
        headers: new Headers(request.headers),
      })) as RawSession | null,
  );
}

export async function getNavbarUser(user: StudentSessionUser) {
  const unreadNotifications = await prisma.notification.count({
    where: { userId: user.id, isRead: false },
  });

  return {
    name: user.name,
    role: user.role,
    unreadNotifications,
  };
}
