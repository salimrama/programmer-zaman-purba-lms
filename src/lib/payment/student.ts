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
    select: { id: true, name: true, email: true, role: true, status: true },
  });
  return user;
}

export async function getCurrentStudent(): Promise<StudentSessionUser | null> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    return resolveFreshStudent(session as RawSession | null);
  } catch {
    return null;
  }
}

export async function getRequestStudent(
  request: Request,
): Promise<StudentSessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: new Headers(request.headers),
    });
    return resolveFreshStudent(session as RawSession | null);
  } catch {
    return null;
  }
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
