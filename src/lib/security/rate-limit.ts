import { NextResponse } from "next/server";

interface RateLimitEntry {
  timestamps: number[];
}

interface RateLimitStore {
  __pzpRateLimitStore?: Map<string, RateLimitEntry>;
}

const storeGlobal = globalThis as unknown as RateLimitStore;

function getStore() {
  if (!storeGlobal.__pzpRateLimitStore) {
    storeGlobal.__pzpRateLimitStore = new Map();
  }
  return storeGlobal.__pzpRateLimitStore;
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

export function getClientIp(request: Request) {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1];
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

  if (store.size > 5000) {
    for (const entryKey of store.keys()) {
      if (store.size <= 4000) {
        break;
      }
      store.delete(entryKey);
    }
  }

  const existing = store.get(key);
  const timestamps = existing
    ? existing.timestamps.filter((time) => time > cutoff)
    : [];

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
