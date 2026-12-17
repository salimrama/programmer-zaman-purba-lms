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
    console.error("[instrumentation] Scheduler gagal didaftarkan:", error);
  }
}
