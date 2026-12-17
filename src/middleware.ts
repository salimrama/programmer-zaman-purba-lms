import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

const ADMIN_ROLES = new Set(["ADMIN", "SUPER_ADMIN"]);

interface SessionUser {
  role?: string;
  status?: string;
}

interface SessionPayload {
  user?: SessionUser | null;
}

async function readSession(request: NextRequest): Promise<SessionUser | null> {
  try {
    const sessionUrl = new URL("/api/auth/get-session", request.url);
    const response = await fetch(sessionUrl, {
      headers: {
        cookie: request.headers.get("cookie") ?? "",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as SessionPayload | null;
    return payload?.user ?? null;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdminRoute && pathname === "/admin/masuk") {
    return NextResponse.next();
  }

  const sessionCookie = getSessionCookie(request);
  const isStudentRoute = [
    "/kelas-saya",
    "/belajar",
    "/checkout",
    "/pesanan",
    "/profil",
    "/notifikasi",
  ].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  if (!sessionCookie) {
    if (isAdminRoute) {
      const loginUrl = new URL("/admin/masuk", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    if (isStudentRoute) {
      const expiredUrl = new URL("/sesi-berakhir", request.url);
      expiredUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(expiredUrl);
    }
    return NextResponse.next();
  }

  const user = await readSession(request);

  if (isAdminRoute) {
    if (!user) {
      const loginUrl = new URL("/admin/masuk", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }

    const isAllowedRole = Boolean(user.role && ADMIN_ROLES.has(user.role));
    if (!isAllowedRole || user.status !== "ACTIVE") {
      const loginUrl = new URL("/admin/masuk", request.url);
      loginUrl.searchParams.set("alasan", "akses");
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  if (isStudentRoute) {
    if (!user || user.status !== "ACTIVE") {
      const expiredUrl = new URL("/sesi-berakhir", request.url);
      expiredUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(expiredUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin",
    "/admin/:path*",
    "/kelas-saya",
    "/kelas-saya/:path*",
    "/belajar",
    "/belajar/:path*",
    "/checkout",
    "/checkout/:path*",
    "/pesanan",
    "/pesanan/:path*",
    "/profil",
    "/profil/:path*",
    "/notifikasi",
    "/notifikasi/:path*",
  ],
};
