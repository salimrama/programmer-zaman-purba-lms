import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { DUPLICATE_EMAIL_MESSAGE } from "@/app/(auth)/_lib/auth";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import {
  ensureRequestBodyWithinLimit,
  requireSameOrigin,
} from "@/lib/security/http";

const handlers = toNextJsHandler(auth);
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)[\s\S]{8,128}$/;
const PASSWORD_POLICY_MESSAGE =
  "Password minimal 8 karakter serta harus memuat huruf dan angka.";
const SIGN_UP_PATH = "/api/auth/sign-up/email";
const OTP_SEND_PATH = "/api/auth/email-otp/send-verification-otp";
const OTP_VERIFY_PATH = "/api/auth/email-otp/verify-email";
const ALLOWED_EMAIL_OTP_PATHS = new Set([OTP_SEND_PATH, OTP_VERIFY_PATH]);
const OTHER_OTP_PATHS = new Set([
  "/api/auth/sign-in/email-otp",
  "/api/auth/forget-password/email-otp",
]);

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

function isBlockedEmailOtpPath(pathname: string) {
  const path = normalizedPath(pathname);
  if (OTHER_OTP_PATHS.has(path)) {
    return true;
  }
  return path.startsWith("/api/auth/email-otp/") && !ALLOWED_EMAIL_OTP_PATHS.has(path);
}

function isOtpEndpoint(pathname: string) {
  const path = normalizedPath(pathname);
  return ALLOWED_EMAIL_OTP_PATHS.has(path);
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
    /email-otp|sign-in|sign-up|two-factor|forget|reset|change-password|verify-password|send-verification-email|send-verification-otp|verify-email/i.test(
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

async function readJsonClone(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const payload = (await request.clone().json()) as unknown;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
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

function duplicateEmailResponse() {
  return NextResponse.json(
    {
      code: "USER_ALREADY_EXISTS",
      message: DUPLICATE_EMAIL_MESSAGE,
    },
    {
      status: 409,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

async function handleAuthRequest(
  request: Request,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
) {
  const pathname = new URL(request.url).pathname;
  const path = normalizedPath(pathname);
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
  if (isBlockedEmailOtpPath(pathname)) {
    return NextResponse.json(
      { error: "Endpoint OTP ini tidak tersedia." },
      { status: 403 },
    );
  }

  if (method === "POST" && isOtpEndpoint(pathname)) {
    const originError = requireSameOrigin(request);
    if (originError) {
      return originError;
    }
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

  let signupEmail: string | null = null;
  if (method === "POST" && (path === SIGN_UP_PATH || path === OTP_SEND_PATH)) {
    const payload = await readJsonClone(request);
    if (path === SIGN_UP_PATH && payload) {
      const rawEmail = payload.email;
      signupEmail =
        typeof rawEmail === "string" && rawEmail.trim()
          ? rawEmail.trim().toLowerCase()
          : null;
    }
    if (path === OTP_SEND_PATH && payload) {
      const otpType = payload.type;
      if (typeof otpType === "string" && otpType !== "email-verification") {
        return NextResponse.json(
          {
            code: "INVALID_OTP_TYPE",
            message: "Tipe kode OTP tidak didukung.",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      }
    }
  }

  if (method === "POST") {
    const invalidPassword = await validatePasswordPolicy(request);
    if (invalidPassword) {
      return invalidPassword;
    }
  }

  if (method === "POST" && path === SIGN_UP_PATH && signupEmail) {
    try {
      const existingUser = await prisma.user.findFirst({
        where: {
          email: { equals: signupEmail, mode: "insensitive" },
        },
        select: { id: true },
      });
      if (existingUser) {
        return duplicateEmailResponse();
      }
    } catch (error) {
      console.error("[auth] Gagal memeriksa email pendaftaran:", error);
    }
  }

  const response = await handlers[method](request);
  if (method === "POST" && path === SIGN_UP_PATH && response.ok) {
    if (signupEmail) {
      try {
        await auth.api.sendVerificationOTP({
          body: {
            email: signupEmail,
            type: "email-verification",
          },
          headers: request.headers,
        });
      } catch (error) {
        console.error(
          "[auth] Gagal mengirim kode OTP verifikasi:",
          error instanceof Error ? error.message : "kesalahan tidak diketahui",
        );
      }
    }
    return NextResponse.json(
      {
        success: true,
        message:
          "Pendaftaran berhasil. Kode verifikasi 6 digit sudah dikirim ke email kamu.",
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
  if (
    method === "POST" &&
    path === SIGN_UP_PATH &&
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
        return duplicateEmailResponse();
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
