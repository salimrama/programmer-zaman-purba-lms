import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export interface AuditLogInput {
  actorId: string;
  action: string;
  target: string;
  detail: string;
}

type AuditClient = Prisma.TransactionClient | typeof prisma;

export async function createAuditLog(input: AuditLogInput, tx?: AuditClient) {
  const client = tx ?? prisma;
  return client.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      target: input.target,
      detail: input.detail,
    },
  });
}

export function recordAuditLog(input: AuditLogInput, tx?: AuditClient) {
  return createAuditLog(input, tx);
}
