import { NextResponse } from "next/server";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { getCookies } from "better-auth/cookies";
import {
  actionErrorResponse,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { passwordChangeSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const PASSWORD_CHANGED_REDIRECT = "/admin/masuk?alasan=password-diubah";

function serializeExpiredCookie(cookie: {
  name: string;
  attributes: {
    path?: string;
    domain?: string;
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: string;
    partitioned?: boolean;
  };
}) {
  const parts = [
    `${cookie.name}=`,
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    `Path=${cookie.attributes.path ?? "/"}`,
  ];
  if (cookie.attributes.domain) {
    parts.push(`Domain=${cookie.attributes.domain}`);
  }
  if (cookie.attributes.httpOnly) {
    parts.push("HttpOnly");
  }
  if (cookie.attributes.secure) {
    parts.push("Secure");
  }
  if (cookie.attributes.sameSite) {
    const sameSite = cookie.attributes.sameSite;
    parts.push(
      `SameSite=${sameSite.charAt(0).toUpperCase()}${sameSite.slice(1).toLowerCase()}`,
    );
  }
  if (cookie.attributes.partitioned) {
    parts.push("Partitioned");
  }
  return parts.join("; ");
}

function buildClearedSessionCookies() {
  const cookies = getCookies(auth.options);
  return [
    cookies.sessionToken,
    cookies.sessionData,
    cookies.dontRememberToken,
  ].map(serializeExpiredCookie);
}

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const rate = checkRateLimit({
    key: `admin-profile-password:${admin.id}:${getClientIp(request)}`,
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const parsed = await parseJsonBody(request, passwordChangeSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  if (data.newPassword !== data.confirmPassword) {
    return NextResponse.json(
      { error: "Konfirmasi kata sandi baru tidak sama" },
      { status: 400 },
    );
  }

  const account = await prisma.account.findFirst({
    where: { userId: admin.id, providerId: "credential" },
    select: { id: true, password: true },
  });
  if (!account?.password) {
    return NextResponse.json(
      { error: "Akun admin tidak memiliki kata sandi kredensial" },
      { status: 400 },
    );
  }

  const valid = await verifyPassword({
    hash: account.password,
    password: data.currentPassword,
  });
  if (!valid) {
    return NextResponse.json(
      { error: "Kata sandi saat ini salah" },
      { status: 400 },
    );
  }

  try {
    const newHash = await hashPassword(data.newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: account.id },
        data: { password: newHash },
      });
      await tx.session.deleteMany({ where: { userId: admin.id } });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Mengganti kata sandi",
          target: admin.name,
          detail: "Kata sandi admin berhasil diperbarui",
        },
        tx,
      );
    });

    const response = NextResponse.json(
      {
        message: "Kata sandi admin berhasil diperbarui.",
        requiresReauth: true,
        redirectTo: PASSWORD_CHANGED_REDIRECT,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
    for (const cookie of buildClearedSessionCookies()) {
      response.headers.append("Set-Cookie", cookie);
    }
    return response;
  } catch (error) {
    return actionErrorResponse(error, "Gagal mengganti kata sandi.");
  }
}
