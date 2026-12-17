import cron from "node-cron";
import { prisma } from "@/lib/db";
import { appendTimeline } from "@/app/admin/_lib/format";

interface SchedulerGlobal {
  __pzpSchedulerRegistered?: boolean;
}

const schedulerGlobal = globalThis as unknown as SchedulerGlobal;

export async function expireOverdueOrders() {
  const now = new Date();
  try {
    const overdueOrders = await prisma.order.findMany({
      where: {
        status: "PENDING_PAYMENT",
        expiresAt: { lt: now },
      },
      select: { id: true, timelineLogs: true },
    });

    if (overdueOrders.length === 0) {
      return 0;
    }

    return await prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(728391) AS locked
      `;
      if (!lock[0]?.locked) {
        return 0;
      }

      let updatedCount = 0;
      for (const order of overdueOrders) {
        const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM "order"
          WHERE id = ${order.id}
            AND status = 'PENDING_PAYMENT'
            AND "expiresAt" < ${now}
          FOR UPDATE SKIP LOCKED
        `;
        if (lockedRows.length === 0) {
          continue;
        }
        const current = await tx.order.findUnique({
          where: { id: order.id },
          select: { timelineLogs: true },
        });
        if (!current) {
          continue;
        }
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "EXPIRED",
            timelineLogs: appendTimeline(
              current.timelineLogs,
              "Pesanan kedaluwarsa",
              "Batas waktu pembayaran 24 jam telah terlewati",
            ),
          },
        });
        updatedCount += 1;
      }
      return updatedCount;
    });
  } catch (error) {
    console.error("[cron] Gagal memperbarui pesanan kedaluwarsa:", error);
    return 0;
  }
}

export async function purgeOldAuditLogs() {
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  try {
    return await prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(728392) AS locked
      `;
      if (!lock[0]?.locked) {
        return 0;
      }
      const result = await tx.auditLog.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });
      return result.count;
    });
  } catch (error) {
    console.error("[cron] Gagal menghapus audit log lama:", error);
    return 0;
  }
}

export function registerScheduler() {
  if (schedulerGlobal.__pzpSchedulerRegistered) {
    return false;
  }

  if (typeof window !== "undefined") {
    return false;
  }

  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") {
    return false;
  }

  if (process.env.NEXT_PHASE === "phase-production-build") {
    return false;
  }

  schedulerGlobal.__pzpSchedulerRegistered = true;

  cron.schedule(
    "*/5 * * * *",
    async () => {
      const count = await expireOverdueOrders();
      if (count > 0) {
        console.log(`[cron] ${count} pesanan kedaluwarsa diperbarui.`);
      }
    },
    { timezone: "Asia/Jakarta" },
  );

  cron.schedule(
    "0 2 * * *",
    async () => {
      const count = await purgeOldAuditLogs();
      if (count > 0) {
        console.log(`[cron] ${count} audit log berusia lebih dari 90 hari dihapus.`);
      }
    },
    { timezone: "Asia/Jakarta" },
  );

  console.log(
    "[cron] Worker terdaftar: cek pesanan kedaluwarsa tiap 5 menit dan bersihkan AuditLog pukul 02.00 WIB.",
  );

  return true;
}
