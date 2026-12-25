const DEFAULT_MAX_CONCURRENCY = 1;
const HARD_MAX_CONCURRENCY = 4;
const MAX_QUEUE_LENGTH = 12;
const WAIT_TIMEOUT_MS = 60_000;
const DEFAULT_RETRY_AFTER_SECONDS = 10;

interface RenderQueueWaiter {
  resolve: (release: () => void) => void;
  reject: (error: CertificateRenderQueueError) => void;
  timer: ReturnType<typeof setTimeout>;
  settled: boolean;
}

interface RenderQueueState {
  active: number;
  waiters: RenderQueueWaiter[];
}

interface RenderQueueGlobal {
  __pzpCertificateRenderQueue?: RenderQueueState;
}

const queueGlobal = globalThis as typeof globalThis & RenderQueueGlobal;

export class CertificateRenderQueueError extends Error {
  readonly status: number;
  readonly retryAfterSeconds: number;

  constructor(
    message: string,
    status = 503,
    retryAfterSeconds = DEFAULT_RETRY_AFTER_SECONDS,
  ) {
    super(message);
    this.name = "CertificateRenderQueueError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function resolveMaxConcurrency() {
  const raw = process.env.CERTIFICATE_RENDER_MAX_CONCURRENCY?.trim();
  if (!raw || !/^\d+$/.test(raw)) {
    return DEFAULT_MAX_CONCURRENCY;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return DEFAULT_MAX_CONCURRENCY;
  }
  return Math.min(parsed, HARD_MAX_CONCURRENCY);
}

function getQueueState(): RenderQueueState {
  if (!queueGlobal.__pzpCertificateRenderQueue) {
    queueGlobal.__pzpCertificateRenderQueue = {
      active: 0,
      waiters: [],
    };
  }
  return queueGlobal.__pzpCertificateRenderQueue;
}

function createRelease(state: RenderQueueState) {
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    state.active = Math.max(0, state.active - 1);
    drainWaiters(state);
  };
}

function drainWaiters(state: RenderQueueState) {
  const maxConcurrency = resolveMaxConcurrency();
  while (state.active < maxConcurrency && state.waiters.length > 0) {
    const waiter = state.waiters.shift();
    if (!waiter) {
      break;
    }
    if (waiter.settled) {
      continue;
    }
    waiter.settled = true;
    clearTimeout(waiter.timer);
    state.active += 1;
    waiter.resolve(createRelease(state));
  }
}

async function acquireSlot(): Promise<() => void> {
  const state = getQueueState();
  drainWaiters(state);

  const maxConcurrency = resolveMaxConcurrency();
  if (state.active < maxConcurrency && state.waiters.length === 0) {
    state.active += 1;
    return createRelease(state);
  }

  if (state.waiters.length >= MAX_QUEUE_LENGTH) {
    throw new CertificateRenderQueueError(
      "Antrean pembuatan sertifikat sedang penuh. Silakan coba lagi beberapa saat lagi.",
      503,
      DEFAULT_RETRY_AFTER_SECONDS,
    );
  }

  return await new Promise<() => void>((resolve, reject) => {
    const waiter: RenderQueueWaiter = {
      resolve,
      reject,
      settled: false,
      timer: setTimeout(() => {
        if (waiter.settled) {
          return;
        }
        waiter.settled = true;
        const index = state.waiters.indexOf(waiter);
        if (index >= 0) {
          state.waiters.splice(index, 1);
        }
        reject(
          new CertificateRenderQueueError(
            "Waktu tunggu antrean pembuatan sertifikat habis. Silakan coba lagi beberapa saat lagi.",
            503,
            DEFAULT_RETRY_AFTER_SECONDS,
          ),
        );
      }, WAIT_TIMEOUT_MS),
    };
    state.waiters.push(waiter);
  });
}

/**
 * Menjalankan operasi render sertifikat di bawah antrean proses Node yang
 * dibatasi. Slot selalu dilepas di blok finally agar antrean tidak macet.
 */
export async function withCertificateRenderSlot<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const release = await acquireSlot();
  try {
    return await operation();
  } finally {
    release();
  }
}
