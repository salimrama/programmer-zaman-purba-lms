import { NextResponse } from "next/server";
import {
  readJsonBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";
import { CertificateRenderQueueError } from "./certificate-render-queue";

const DEFAULT_JSON_MAX_BYTES = 1024 * 1024;

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function apiErrorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof CertificateRenderQueueError) {
    const response = NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
    response.headers.set("Retry-After", String(error.retryAfterSeconds));
    return response;
  }

  console.error("API error:", error);
  return NextResponse.json(
    { error: "Terjadi kesalahan pada server. Coba lagi beberapa saat." },
    { status: 500 },
  );
}

export async function readJsonBody(
  request: Request,
  options?: { maxBytes?: number },
): Promise<unknown> {
  const originError = requireSameOrigin(request);
  if (originError) {
    let message = "Permintaan lintas asal ditolak.";
    try {
      const payload = (await originError.clone().json()) as {
        error?: unknown;
      };
      if (typeof payload?.error === "string") {
        message = payload.error;
      }
    } catch {
      // Gunakan pesan default bila response tidak berisi JSON.
    }
    throw new ApiError(message, originError.status);
  }

  const body = await readJsonBodyLimited(
    request,
    options?.maxBytes ?? DEFAULT_JSON_MAX_BYTES,
  );
  if (!body.ok) {
    let message = "Format permintaan tidak valid";
    try {
      const payload = (await body.response.clone().json()) as {
        error?: unknown;
      };
      if (typeof payload?.error === "string") {
        message = payload.error;
      }
    } catch {
      // Gunakan pesan default bila response tidak berisi JSON.
    }
    throw new ApiError(message, body.response.status);
  }

  return body.data;
}

export function isUniqueConstraintError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error as { code?: string };
  return candidate.code === "P2002";
}
