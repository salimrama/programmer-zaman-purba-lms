import { isIP } from "node:net";
import { NextResponse } from "next/server";

interface RateLimitEntry {
  timestamps: number[];
}

interface RateLimitStore {
  __pzpRateLimitStore?: Map<string, RateLimitEntry>;
}

const storeGlobal = globalThis as unknown as RateLimitStore;
const MAX_STORE_ENTRIES = 5000;
const STALE_ENTRY_MS = 24 * 60 * 60 * 1000;
const TRUST_X_REAL_IP = process.env.TRUST_X_REAL_IP === "true";

function getStore() {
  if (!storeGlobal.__pzpRateLimitStore) {
    storeGlobal.__pzpRateLimitStore = new Map();
  }
  return storeGlobal.__pzpRateLimitStore;
}

function normalizeIp(rawValue: string | null | undefined): string | null {
  if (!rawValue) {
    return null;
  }
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return null;
  }
  const withoutBrackets =
    trimmed.startsWith("[") && trimmed.endsWith("]")
      ? trimmed.slice(1, -1)
      : trimmed;
  return isIP(withoutBrackets) ? withoutBrackets.toLowerCase() : null;
}

function pruneStore(store: Map<string, RateLimitEntry>, now: number) {
  const staleCutoff = now - STALE_ENTRY_MS;
  for (const [entryKey, entry] of store.entries()) {
    const latest = entry.timestamps[entry.timestamps.length - 1] ?? 0;
    if (latest <= staleCutoff) {
      store.delete(entryKey);
    }
  }

  if (store.size > MAX_STORE_ENTRIES) {
    for (const entryKey of store.keys()) {
      if (store.size <= MAX_STORE_ENTRIES - 500) {
        break;
      }
      store.delete(entryKey);
    }
  }
}

export interface RateLimitOptions {
  key: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Hanya header X-Forwarded-For yang dibaca default. Header X-Real-IP dapat
 * berasal dari klien bila reverse proxy tidak menimpanya, sehingga hanya
 * dipakai bila TRUST_X_REAL_IP=true secara eksplisit. Nilai selalu divalidasi
 * sebagai alamat IP sebelum dijadikan bagian dari kunci rate limit.
 */
export function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const candidates = forwarded.split(",");
    for (let index = candidates.length - 1; index >= 0; index -= 1) {
      const ip = normalizeIp(candidates[index]);
      if (ip) {
        return ip;
      }
    }
  }

  if (TRUST_X_REAL_IP) {
    const realIp = normalizeIp(request.headers.get("x-real-ip"));
    if (realIp) {
      return realIp;
    }
  }

  return "unknown";
}

export function checkRateLimit({
  key,
  limit,
  windowMs,
}: RateLimitOptions): RateLimitResult {
  const store = getStore();
  const now = Date.now();
  const cutoff = now - windowMs;

  if (store.size > MAX_STORE_ENTRIES) {
    pruneStore(store, now);
  }

  const existing = store.get(key);
  const timestamps = existing
    ? existing.timestamps.filter((time) => time > cutoff)
    : [];

  if (timestamps.length === 0) {
    store.delete(key);
  }

  if (timestamps.length >= limit) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    store.set(key, { timestamps });
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  timestamps.push(now);
  store.set(key, { timestamps });

  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStoreForTests() {
  storeGlobal.__pzpRateLimitStore?.clear();
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      error:
        "Terlalu banyak permintaan dalam waktu singkat. Silakan coba lagi beberapa saat lagi.",
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}
