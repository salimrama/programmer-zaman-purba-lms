import { NextResponse } from "next/server";

const JSON_BODY_TOO_LARGE = "Ukuran permintaan terlalu besar.";
const INVALID_JSON_BODY = "Format permintaan tidak valid.";
const INVALID_FORM_DATA = "Data unggahan tidak valid.";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function originFromValue(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function getAllowedOrigins(request: Request): Set<string> {
  const origins = new Set<string>();
  const requestOrigin = originFromValue(request.url);
  if (requestOrigin) {
    origins.add(requestOrigin);
  }
  const configuredOrigin = originFromValue(
    process.env.BETTER_AUTH_URL?.trim() || null,
  );
  if (configuredOrigin) {
    origins.add(configuredOrigin);
  }
  return origins;
}

/**
 * Pemeriksaan defense-in-depth CSRF untuk route mutasi custom. Request tanpa
 * Origin/Referer/Sec-Fetch-Site (misalnya klien API non-browser) diizinkan;
 * browser yang mengirim header lintas asal ditolak dengan 403.
 */
export function requireSameOrigin(request: Request): NextResponse | null {
  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return jsonError("Permintaan lintas asal ditolak.", 403);
  }

  const allowedOrigins = getAllowedOrigins(request);
  const originHeader = request.headers.get("origin");
  if (originHeader) {
    const origin = originFromValue(originHeader);
    if (!origin || !allowedOrigins.has(origin)) {
      return jsonError("Permintaan lintas asal ditolak.", 403);
    }
    return null;
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader) {
    const refererOrigin = originFromValue(refererHeader);
    if (!refererOrigin || !allowedOrigins.has(refererOrigin)) {
      return jsonError("Permintaan lintas asal ditolak.", 403);
    }
  }

  return null;
}

export async function ensureRequestBodyWithinLimit(
  request: Request,
  maxBytes: number,
): Promise<NextResponse | null> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return jsonError(JSON_BODY_TOO_LARGE, 413);
  }

  let clone: Request;
  try {
    clone = request.clone();
  } catch {
    return null;
  }
  if (!clone.body) {
    return null;
  }

  const reader = clone.body.getReader();
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value || value.byteLength === 0) {
        continue;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return jsonError(JSON_BODY_TOO_LARGE, 413);
      }
    }
  } catch {
    return jsonError("Gagal membaca data permintaan.", 400);
  }

  return null;
}

async function readBodyBufferLimited(
  request: Request,
  maxBytes: number,
): Promise<
  | { ok: true; buffer: Buffer }
  | { ok: false; response: NextResponse }
> {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      ok: false,
      response: jsonError(JSON_BODY_TOO_LARGE, 413),
    };
  }

  if (!request.body) {
    return { ok: true, buffer: Buffer.alloc(0) };
  }

  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value || value.byteLength === 0) {
        continue;
      }
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return {
          ok: false,
          response: jsonError(JSON_BODY_TOO_LARGE, 413),
        };
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    return {
      ok: false,
      response: jsonError("Gagal membaca data permintaan.", 400),
    };
  }

  return { ok: true, buffer: Buffer.concat(chunks, totalBytes) };
}

export async function readJsonBodyLimited<T = unknown>(
  request: Request,
  maxBytes: number,
): Promise<
  | { ok: true; data: T }
  | { ok: false; response: NextResponse }
> {
  const body = await readBodyBufferLimited(request, maxBytes);
  if (!body.ok) {
    return body;
  }

  try {
    const text = body.buffer.toString("utf8");
    const data = JSON.parse(text) as T;
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: jsonError(INVALID_JSON_BODY, 400),
    };
  }
}

export async function readFormDataBodyLimited(
  request: Request,
  maxBytes: number,
): Promise<
  | { ok: true; formData: FormData }
  | { ok: false; response: NextResponse }
> {
  const body = await readBodyBufferLimited(request, maxBytes);
  if (!body.ok) {
    return body;
  }

  const contentType = request.headers.get("content-type");
  if (!contentType) {
    return {
      ok: false,
      response: jsonError(INVALID_FORM_DATA, 400),
    };
  }

  try {
    const arrayBuffer = body.buffer.buffer.slice(
      body.buffer.byteOffset,
      body.buffer.byteOffset + body.buffer.byteLength,
    ) as ArrayBuffer;
    const formData = await new Response(arrayBuffer, {
      headers: { "content-type": contentType },
    }).formData();
    return { ok: true, formData };
  } catch {
    return {
      ok: false,
      response: jsonError(INVALID_FORM_DATA, 400),
    };
  }
}
