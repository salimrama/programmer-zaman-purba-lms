export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  if (process.env.NEXT_PHASE === "phase-production-build") {
    return;
  }

  try {
    const { registerScheduler } = await import("./lib/cron/scheduler");
    registerScheduler();
  } catch (error) {
    const runtime = process.env.NEXT_RUNTIME ?? "tidak diketahui";
    const phase = process.env.NEXT_PHASE ?? "runtime";
    console.error(
      `[instrumentation] Gagal memuat atau mendaftarkan scheduler cron (runtime=${runtime}, phase=${phase}). Server tetap berjalan tanpa cron:`,
      error,
    );
  }
}
