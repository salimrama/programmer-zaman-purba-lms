import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export interface NotificationInput {
  userId: string;
  title: string;
  message: string;
  link?: string | null;
}

type NotifyClient = Prisma.TransactionClient | typeof prisma;

export async function createNotification(
  input: NotificationInput,
  tx?: NotifyClient,
) {
  const client = tx ?? prisma;
  return client.notification.create({
    data: {
      userId: input.userId,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
    },
  });
}

export function notifyUser(input: NotificationInput, tx?: NotifyClient) {
  return createNotification(input, tx);
}
