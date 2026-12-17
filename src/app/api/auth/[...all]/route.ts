import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const handlers = toNextJsHandler(auth);
const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;

function isBlockedAuthPath(pathname: string) {
  return pathname === "/api/auth/admin" || pathname.startsWith("/api/auth/admin/");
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
  const isCredentialEndpoint = /sign-in|sign-up|two-factor|forget|reset/i.test(
    pathname,
  );
  const ip = getClientIp(request);
  return checkRateLimit({
    key: `auth:${isCredentialEndpoint ? "credential" : "general"}:${ip}`,
    limit: isCredentialEndpoint ? 20 : 120,
    windowMs: 60 * 1000,
  });
}

async function validateSignUpPassword(request: Request) {
  if (!new URL(request.url).pathname.endsWith("/sign-up/email")) {
    return null;
  }
  try {
    const payload = (await request.clone().json()) as { password?: unknown };
    const password = payload?.password;
    if (typeof password !== "string" || !PASSWORD_PATTERN.test(password)) {
      return NextResponse.json(
        {
          code: "INVALID_PASSWORD",
          message:
            "Password minimal 8 karakter serta harus memuat huruf dan angka.",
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
  if (isBlockedAuthPath(pathname)) {
    return NextResponse.json(
      { error: "Endpoint admin bawaan tidak tersedia." },
      { status: 403 },
    );
  }

  const rate = limitAuthRequest(request, pathname);
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  if (method === "POST") {
    const invalidPassword = await validateSignUpPassword(request);
    if (invalidPassword) {
      return invalidPassword;
    }
  }

  return handlers[method](request);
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
