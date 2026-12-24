import { NextResponse } from "next/server";
import type { ZodError, ZodType } from "zod";
import {
  readJsonBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";

const DEFAULT_ADMIN_JSON_MAX_BYTES = 256 * 1024;

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export class AdminActionError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AdminActionError";
    this.status = status;
  }
}

export function actionErrorResponse(error: unknown, fallback: string) {
  if (error instanceof AdminActionError) {
    return jsonError(error.message, error.status);
  }
  console.error(fallback, error);
  return jsonError(fallback, 500);
}

export function firstZodMessage(error: ZodError) {
  return error.issues[0]?.message ?? "Data yang dikirim tidak valid";
}

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>,
  options?: { maxBytes?: number },
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const originError = requireSameOrigin(request);
  if (originError) {
    return { ok: false, response: originError };
  }

  const body = await readJsonBodyLimited(
    request,
    options?.maxBytes ?? DEFAULT_ADMIN_JSON_MAX_BYTES,
  );
  if (!body.ok) {
    return { ok: false, response: body.response };
  }

  const parsed = schema.safeParse(body.data);
  if (!parsed.success) {
    return { ok: false, response: jsonError(firstZodMessage(parsed.error)) };
  }
  return { ok: true, data: parsed.data };
}

export function isPrismaUniqueError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

export function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
