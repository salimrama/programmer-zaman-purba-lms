import cron from "node-cron";
import { prisma } from "@/lib/db";
import { cleanupUnreferencedFiles } from "@/app/admin/_lib/article-media";
import { appendTimelineLog } from "@/lib/payment/order-utils";

const AUDIT_PURGE_BATCH_SIZE = 1000;

interface SchedulerGlobal {
  __pzpSchedulerRegistered?: boolean;
}

const schedulerGlobal = globalThis as unknown as SchedulerGlobal;

export async function expireOverdueOrders() {
  const now = new Date();
  try {
    return await prisma.$transaction(
      async (tx) => {
        const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
          SELECT pg_try_advisory_xact_lock(728391) AS locked
        `;
        if (!lock[0]?.locked) {
          return 0;
        }

        const overdueOrders = await tx.$queryRaw<
          Array<{ id: string; timelineLogs: unknown }>
        >`
          SELECT id, "timelineLogs" FROM "order"
          WHERE status = 'PENDING_PAYMENT'
            AND "paymentProofPath" IS NULL
            AND "expiresAt" < ${now}
          ORDER BY "expiresAt" ASC
          LIMIT 50
          FOR UPDATE SKIP LOCKED
        `;

        if (overdueOrders.length === 0) {
          return 0;
        }

        const freshNow = new Date();
        let updatedCount = 0;
        for (const order of overdueOrders) {
          const updated = await tx.order.updateMany({
            where: {
              id: order.id,
              status: "PENDING_PAYMENT",
              paymentProofPath: null,
              expiresAt: { lt: freshNow },
            },
            data: {
              status: "EXPIRED",
              timelineLogs: appendTimelineLog(order.timelineLogs, {
                event: "Pesanan kedaluwarsa",
                timestamp: freshNow.toISOString(),
                note: "Batas waktu pembayaran 24 jam telah terlewati",
              }),
            },
          });
          updatedCount += updated.count;
        }
        return updatedCount;
      },
      { timeout: 15_000 },
    );
  } catch (error) {
    console.error("[cron] Gagal memperbarui pesanan kedaluwarsa:", error);
    return 0;
  }
}

export async function purgeOldAuditLogs() {
  const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  try {
    return await prisma.$transaction(
      async (tx) => {
        const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
          SELECT pg_try_advisory_xact_lock(728392) AS locked
        `;
        if (!lock[0]?.locked) {
          return 0;
        }
        const batch = await tx.auditLog.findMany({
          where: { createdAt: { lt: cutoff } },
          select: { id: true },
          orderBy: { createdAt: "asc" },
          take: AUDIT_PURGE_BATCH_SIZE,
        });
        if (batch.length === 0) {
          return 0;
        }
        const result = await tx.auditLog.deleteMany({
          where: { id: { in: batch.map((row) => row.id) } },
        });
        return result.count;
      },
      { timeout: 15_000 },
    );
  } catch (error) {
    console.error("[cron] Gagal menghapus audit log lama:", error);
    return 0;
  }
}

export async function purgeOrphanArticleMedia() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  try {
    const orphanRows = await prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(728393) AS locked
      `;
      if (!lock[0]?.locked) {
        return [] as Array<{ id: string; path: string }>;
      }

      const rows = await tx.articleMedia.findMany({
        where: {
          materialId: null,
          createdAt: { lt: cutoff },
        },
        select: { id: true, path: true },
        take: 500,
      });
      if (rows.length === 0) {
        return [] as Array<{ id: string; path: string }>;
      }

      await tx.articleMedia.deleteMany({
        where: {
          id: { in: rows.map((row) => row.id) },
          materialId: null,
        },
      });
      return rows;
    });

    if (orphanRows.length === 0) {
      return 0;
    }

    await cleanupUnreferencedFiles(orphanRows.map((row) => row.path));
    return orphanRows.length;
  } catch (error) {
    console.error("[cron] Gagal membersihkan media artikel sementara:", error);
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

  cron.schedule(
    "30 2 * * *",
    async () => {
      const count = await purgeOrphanArticleMedia();
      if (count > 0) {
        console.log(
          `[cron] ${count} media artikel sementara berusia lebih dari 24 jam dibersihkan.`,
        );
      }
    },
    { timezone: "Asia/Jakarta" },
  );

  console.log(
    "[cron] Worker terdaftar: cek pesanan kedaluwarsa tiap 5 menit, bersihkan AuditLog pukul 02.00 WIB, dan media artikel sementara pukul 02.30 WIB.",
  );

  return true;
}
