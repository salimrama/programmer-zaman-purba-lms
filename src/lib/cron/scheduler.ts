import cron from "node-cron";
import type { ScheduledTask } from "node-cron";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { cleanupUnreferencedFiles } from "@/app/admin/_lib/article-media";
import { appendTimelineLog } from "@/lib/payment/order-utils";

const DAY_MS = 24 * 60 * 60 * 1000;

// Kebijakan retensi log operasional: AuditLog dan EmailLog disimpan 90 hari.
// Keduanya bukan data bisnis pengguna/transaksi, sehingga aman dihapus bertahap.
export const AUDIT_LOG_RETENTION_DAYS = 90;
export const EMAIL_LOG_RETENTION_DAYS = 90;

const AUDIT_PURGE_BATCH_SIZE = 1000;
const EMAIL_PURGE_BATCH_SIZE = 1000;
const MAX_RETENTION_BATCHES_PER_RUN = 20;
const RETENTION_TRANSACTION_TIMEOUT_MS = 15_000;

// Kunci advisory lock per job (unik, tidak boleh bentrok dengan kunci lain):
// 728391 pesanan kedaluwarsa, 728392 retensi AuditLog, 728393 media artikel,
// 728394 retensi EmailLog.
const ORDER_EXPIRY_LOCK_KEY = 728391;
const AUDIT_PURGE_LOCK_KEY = 728392;
const ORPHAN_ARTICLE_MEDIA_LOCK_KEY = 728393;
const EMAIL_PURGE_LOCK_KEY = 728394;

const SCHEDULER_TIMEZONE = "Asia/Jakarta";

interface SchedulerGlobal {
  __pzpSchedulerRegistered?: boolean;
}

interface SchedulerJob {
  name: string;
  expression: string;
  run: () => Promise<number>;
}

interface RetentionPurgeConfig {
  jobName: string;
  lockKey: number;
  cutoff: Date;
  batchSize: number;
  deleteBatch: (
    tx: Prisma.TransactionClient,
    cutoff: Date,
    batchSize: number,
  ) => Promise<number>;
}

const schedulerGlobal = globalThis as unknown as SchedulerGlobal;

async function purgeExpiredRowsInBatches(
  config: RetentionPurgeConfig,
): Promise<number> {
  let totalDeleted = 0;
  try {
    for (
      let batchIndex = 0;
      batchIndex < MAX_RETENTION_BATCHES_PER_RUN;
      batchIndex += 1
    ) {
      const batchResult = await prisma.$transaction(
        async (tx) => {
          const lockRows = await tx.$queryRaw<Array<{ locked: boolean }>>`
            SELECT pg_try_advisory_xact_lock(${config.lockKey}::bigint) AS locked
          `;
          if (!lockRows[0]?.locked) {
            return { deleted: 0, locked: false };
          }

          const deleted = await config.deleteBatch(
            tx,
            config.cutoff,
            config.batchSize,
          );
          return { deleted, locked: true };
        },
        { timeout: RETENTION_TRANSACTION_TIMEOUT_MS },
      );

      totalDeleted += batchResult.deleted;
      if (!batchResult.locked || batchResult.deleted < config.batchSize) {
        break;
      }
    }
  } catch (error) {
    console.error(
      `[cron] job=${config.jobName} gagal menghapus data kedaluwarsa (${totalDeleted} baris terhapus sebelum galat):`,
      error,
    );
  }
  return totalDeleted;
}

export async function expireOverdueOrders() {
  const now = new Date();
  try {
    return await prisma.$transaction(
      async (tx) => {
        const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
          SELECT pg_try_advisory_xact_lock(${ORDER_EXPIRY_LOCK_KEY}::bigint) AS locked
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
    console.error(
      "[cron] job=expire-overdue-orders gagal memperbarui pesanan kedaluwarsa:",
      error,
    );
    return 0;
  }
}

export async function purgeOldAuditLogs() {
  const cutoff = new Date(Date.now() - AUDIT_LOG_RETENTION_DAYS * DAY_MS);
  return purgeExpiredRowsInBatches({
    jobName: "purge-old-audit-logs",
    lockKey: AUDIT_PURGE_LOCK_KEY,
    cutoff,
    batchSize: AUDIT_PURGE_BATCH_SIZE,
    deleteBatch: async (tx, batchCutoff, batchSize) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "audit_log"
        WHERE "createdAt" < ${batchCutoff}
        ORDER BY "createdAt" ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
      if (rows.length === 0) {
        return 0;
      }
      const result = await tx.auditLog.deleteMany({
        where: {
          id: { in: rows.map((row) => row.id) },
          createdAt: { lt: batchCutoff },
        },
      });
      return result.count;
    },
  });
}

export async function purgeOldEmailLogs() {
  const cutoff = new Date(Date.now() - EMAIL_LOG_RETENTION_DAYS * DAY_MS);
  return purgeExpiredRowsInBatches({
    jobName: "purge-old-email-logs",
    lockKey: EMAIL_PURGE_LOCK_KEY,
    cutoff,
    batchSize: EMAIL_PURGE_BATCH_SIZE,
    deleteBatch: async (tx, batchCutoff, batchSize) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "email_log"
        WHERE "createdAt" < ${batchCutoff}
        ORDER BY "createdAt" ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
      if (rows.length === 0) {
        return 0;
      }
      const result = await tx.emailLog.deleteMany({
        where: {
          id: { in: rows.map((row) => row.id) },
          createdAt: { lt: batchCutoff },
        },
      });
      return result.count;
    },
  });
}

export async function purgeOrphanArticleMedia() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  try {
    const orphanRows = await prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(${ORPHAN_ARTICLE_MEDIA_LOCK_KEY}::bigint) AS locked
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
    console.error(
      "[cron] job=purge-orphan-article-media gagal membersihkan media artikel sementara:",
      error,
    );
    return 0;
  }
}

async function runScheduledJob(
  jobName: string,
  run: () => Promise<number>,
): Promise<void> {
  const startedAt = Date.now();
  try {
    const count = await run();
    const durationMs = Date.now() - startedAt;
    console.log(
      `[cron] job=${jobName} selesai durasi=${durationMs}ms jumlah=${count}`,
    );
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    console.error(`[cron] job=${jobName} gagal durasi=${durationMs}ms:`, error);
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

  const jobs: SchedulerJob[] = [
    {
      name: "expire-overdue-orders",
      expression: "*/5 * * * *",
      run: expireOverdueOrders,
    },
    {
      name: "purge-old-audit-logs",
      expression: "0 2 * * *",
      run: purgeOldAuditLogs,
    },
    {
      name: "purge-old-email-logs",
      expression: "15 2 * * *",
      run: purgeOldEmailLogs,
    },
    {
      name: "purge-orphan-article-media",
      expression: "30 2 * * *",
      run: purgeOrphanArticleMedia,
    },
  ];

  for (const job of jobs) {
    if (!cron.validate(job.expression)) {
      throw new Error(
        `Ekspresi cron tidak valid untuk job ${job.name}: "${job.expression}"`,
      );
    }
  }

  const scheduledTasks: ScheduledTask[] = [];
  try {
    for (const job of jobs) {
      const task = cron.schedule(
        job.expression,
        () => {
          void runScheduledJob(job.name, job.run).catch((error) => {
            console.error(
              `[cron] job=${job.name} gagal menangani galat terjadwal:`,
              error,
            );
          });
        },
        { timezone: SCHEDULER_TIMEZONE },
      );
      scheduledTasks.push(task);
    }
  } catch (error) {
    for (const task of scheduledTasks) {
      try {
        void Promise.resolve(task.destroy()).catch((cleanupError) => {
          console.error(
            "[cron] Gagal membersihkan tugas cron saat rollback registrasi:",
            cleanupError,
          );
        });
      } catch (cleanupError) {
        console.error(
          "[cron] Gagal membersihkan tugas cron saat rollback registrasi:",
          cleanupError,
        );
      }
    }
    schedulerGlobal.__pzpSchedulerRegistered = false;
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Registrasi scheduler cron gagal: ${reason}`);
  }

  schedulerGlobal.__pzpSchedulerRegistered = true;

  console.log(
    "[cron] Worker terdaftar: cek pesanan kedaluwarsa tiap 5 menit, bersihkan AuditLog pukul 02.00 WIB, EmailLog pukul 02.15 WIB, dan media artikel sementara pukul 02.30 WIB.",
  );

  return true;
}
