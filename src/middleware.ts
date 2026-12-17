import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  if (isAdminRoute && pathname === "/admin/masuk") {
    return NextResponse.next();
  }

  const isStudentRoute = [
    "/kelas-saya",
    "/belajar",
    "/checkout",
    "/pesanan",
    "/profil",
    "/notifikasi",
  ].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  if (!sessionCookiePresent(request)) {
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
  }

  return NextResponse.next();
}

function sessionCookiePresent(request: NextRequest) {
  return Boolean(getSessionCookie(request));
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
