import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { Role, UserStatus } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export interface AdminSessionUser {
  id: string;
  code: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  phone: string | null;
  city: string | null;
  createdAt: Date;
  lastActiveAt: Date | null;
  prefAdminNewOrder: boolean;
  prefAdminPaymentReceived: boolean;
  prefAdminDailySummary: boolean;
}

const ADMIN_SELECT = {
  id: true,
  code: true,
  name: true,
  email: true,
  role: true,
  status: true,
  banned: true,
  phone: true,
  city: true,
  createdAt: true,
  lastActiveAt: true,
  prefAdminNewOrder: true,
  prefAdminPaymentReceived: true,
  prefAdminDailySummary: true,
} as const;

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

export async function getSessionAdmin(): Promise<AdminSessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (!session?.user?.id) {
      return null;
    }
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: ADMIN_SELECT,
    });
    if (!user) {
      return null;
    }
    const { banned, ...admin } = user;
    return {
      ...admin,
      status: banned ? "SUSPENDED" : admin.status,
    };
  } catch (error) {
    if (isInvalidSessionError(error)) {
      return null;
    }
    if (isNextPrerenderInterrupt(error)) {
      throw error;
    }
    console.error("[admin-auth] Gagal memverifikasi sesi admin:", error);
    throw error;
  }
}

export function isAdminRole(role: string) {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

export async function requireAdminPage(): Promise<AdminSessionUser> {
  const user = await getSessionAdmin();
  if (!user) {
    redirect("/admin/masuk");
  }
  if (user.status !== "ACTIVE") {
    redirect("/sesi-berakhir");
  }
  if (!isAdminRole(user.role)) {
    redirect("/admin/masuk?alasan=akses");
  }
  return user;
}

export async function requireSuperAdminPage(): Promise<AdminSessionUser> {
  const user = await requireAdminPage();
  if (user.role !== "SUPER_ADMIN") {
    redirect("/admin");
  }
  return user;
}

export type ApiAuthResult =
  | { ok: true; admin: AdminSessionUser }
  | { ok: false; response: NextResponse };

function apiError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function requireAdminApi(): Promise<ApiAuthResult> {
  const user = await getSessionAdmin();
  if (!user) {
    return {
      ok: false,
      response: apiError("Sesi tidak ditemukan. Silakan masuk kembali.", 401),
    };
  }
  if (!isAdminRole(user.role)) {
    return {
      ok: false,
      response: apiError("Kamu tidak memiliki akses ke panel admin.", 403),
    };
  }
  if (user.status !== "ACTIVE") {
    return {
      ok: false,
      response: apiError("Akun admin tidak aktif.", 403),
    };
  }
  return { ok: true, admin: user };
}

export async function requireSuperAdminApi(): Promise<ApiAuthResult> {
  const result = await requireAdminApi();
  if (!result.ok) {
    return result;
  }
  if (result.admin.role !== "SUPER_ADMIN") {
    return {
      ok: false,
      response: apiError(
        "Hanya admin utama yang dapat mengelola akun admin.",
        403,
      ),
    };
  }
  return result;
}
