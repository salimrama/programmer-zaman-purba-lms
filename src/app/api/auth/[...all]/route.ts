import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import { ensureRequestBodyWithinLimit } from "@/lib/security/http";

const handlers = toNextJsHandler(auth);
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)[\s\S]{8,128}$/;
const PASSWORD_POLICY_MESSAGE =
  "Password minimal 8 karakter serta harus memuat huruf dan angka.";

function normalizedPath(pathname: string) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

function isBlockedAdminAuthPath(pathname: string) {
  const path = normalizedPath(pathname);
  return path === "/api/auth/admin" || path.startsWith("/api/auth/admin/");
}

function isBlockedUserUpdatePath(pathname: string) {
  return normalizedPath(pathname) === "/api/auth/update-user";
}

function shouldSkipRateLimit(pathname: string) {
  return (
    pathname === "/api/auth/get-session" ||
    pathname === "/api/auth/ok" ||
    pathname.endsWith("/get-session")
  );
}

function limitAuthRequest(request: Request, pathname: string) {
  if (shouldSkipRateLimit(pathname)) {
    return { allowed: true, remaining: 120, retryAfterSeconds: 0 };
  }
  const isCredentialEndpoint =
    /sign-in|sign-up|two-factor|forget|reset|change-password|verify-password|send-verification-email|verify-email/i.test(
      pathname,
    );
  const ip = getClientIp(request);
  return checkRateLimit({
    key: `auth:${isCredentialEndpoint ? "credential" : "general"}:${ip}`,
    limit: isCredentialEndpoint ? 20 : 120,
    windowMs: 60 * 1000,
  });
}

function passwordFieldForPath(pathname: string): "password" | "newPassword" | null {
  const path = normalizedPath(pathname);
  if (path.endsWith("/sign-up/email")) {
    return "password";
  }
  if (path.endsWith("/change-password") || path.endsWith("/reset-password")) {
    return "newPassword";
  }
  return null;
}

async function validatePasswordPolicy(request: Request) {
  const pathname = new URL(request.url).pathname;
  const field = passwordFieldForPath(pathname);
  if (!field) {
    return null;
  }
  try {
    const payload = (await request.clone().json()) as Record<string, unknown>;
    const password = payload?.[field];
    if (typeof password !== "string" || !PASSWORD_PATTERN.test(password)) {
      return NextResponse.json(
        {
          code: "INVALID_PASSWORD",
          message: PASSWORD_POLICY_MESSAGE,
        },
        { status: 400 },
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }
  return null;
}

async function handleAuthRequest(
  request: Request,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
) {
  const pathname = new URL(request.url).pathname;
  if (isBlockedAdminAuthPath(pathname)) {
    return NextResponse.json(
      { error: "Endpoint admin bawaan tidak tersedia." },
      { status: 403 },
    );
  }
  if (isBlockedUserUpdatePath(pathname)) {
    return NextResponse.json(
      {
        error:
          "Endpoint ubah profil ini tidak tersedia. Gunakan halaman profil untuk mengubah data akun.",
      },
      { status: 403 },
    );
  }

  const rate = limitAuthRequest(request, pathname);
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  if (method === "POST" || method === "PATCH" || method === "PUT") {
    const bodyLimitError = await ensureRequestBodyWithinLimit(
      request,
      64 * 1024,
    );
    if (bodyLimitError) {
      return bodyLimitError;
    }
  }

  if (method === "POST") {
    const invalidPassword = await validatePasswordPolicy(request);
    if (invalidPassword) {
      return invalidPassword;
    }
  }

  const response = await handlers[method](request);
  if (
    method === "POST" &&
    normalizedPath(pathname) === "/api/auth/sign-up/email" &&
    response.ok
  ) {
    return NextResponse.json(
      {
        token: null,
        user: null,
        message:
          "Pendaftaran kamu sedang diproses. Jika email belum terdaftar, kami sudah mengirim tautan verifikasi ke email tersebut.",
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
  if (
    method === "POST" &&
    normalizedPath(pathname) === "/api/auth/sign-up/email" &&
    (response.status === 422 || response.status === 409)
  ) {
    try {
      const payload = (await response.clone().json()) as {
        code?: unknown;
        message?: unknown;
      };
      const code = typeof payload.code === "string" ? payload.code : "";
      const message =
        typeof payload.message === "string" ? payload.message.toLowerCase() : "";
      if (
        code === "USER_ALREADY_EXISTS" ||
        code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
        message.includes("already exists")
      ) {
        return NextResponse.json(
          {
            token: null,
            user: null,
            message:
              "Pendaftaran kamu sedang diproses. Jika email belum terdaftar, kami sudah mengirim tautan verifikasi ke email tersebut.",
          },
          {
            status: 200,
            headers: { "Cache-Control": "no-store" },
          },
        );
      }
    } catch {
      // Bila body bukan JSON, kembalikan response asli.
    }
  }
  return response;
}

export function GET(request: Request) {
  return handleAuthRequest(request, "GET");
}

export function POST(request: Request) {
  return handleAuthRequest(request, "POST");
}

export function PATCH(request: Request) {
  return handleAuthRequest(request, "PATCH");
}

export function PUT(request: Request) {
  return handleAuthRequest(request, "PUT");
}

export function DELETE(request: Request) {
  return handleAuthRequest(request, "DELETE");
}
