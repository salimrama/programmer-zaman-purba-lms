import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

export type SequenceCodeType =
  | "INV"
  | "KLS"
  | "PKT"
  | "KPN"
  | "SIS"
  | "ADM"
  | "PZP";

export interface GenerateCodeOptions {
  tx?: Prisma.TransactionClient;
  date?: Date;
  certPrefix?: string;
}

function formatYearMonth(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "2-digit",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value ?? "";
  const month = parts.find((part) => part.type === "month")?.value ?? "";
  return `${year}${month}`;
}

function padSequence(value: number) {
  return value.toString().padStart(4, "0");
}

async function bumpSequence(tx: Prisma.TransactionClient, key: string) {
  await tx.sequence.createMany({
    data: [{ key, value: 0 }],
    skipDuplicates: true,
  });
  const updated = await tx.sequence.update({
    where: { key },
    data: { value: { increment: 1 } },
  });
  return updated.value;
}

async function runInTransaction<T>(
  tx: Prisma.TransactionClient | undefined,
  callback: (client: Prisma.TransactionClient) => Promise<T>,
) {
  if (tx) {
    return callback(tx);
  }
  return prisma.$transaction((transaction) => callback(transaction));
}

export async function generateCode(
  type: SequenceCodeType,
  options: GenerateCodeOptions = {},
) {
  if (type === "PZP") {
    const certPrefix = options.certPrefix?.trim();
    if (!certPrefix) {
      throw new Error("certPrefix wajib diisi untuk kode sertifikat");
    }

    return runInTransaction(options.tx, async (tx) => {
      const counter = await bumpSequence(tx, `PZP:${certPrefix}`);
      return `${certPrefix}-${padSequence(counter)}`;
    });
  }

  const period = formatYearMonth(options.date ?? new Date());

  return runInTransaction(options.tx, async (tx) => {
    const counter = await bumpSequence(tx, `${type}:${period}`);
    return `${type}-${period}-${padSequence(counter)}`;
  });
}

export function generateInvoiceNumber(options?: GenerateCodeOptions) {
  return generateCode("INV", options);
}

export function generateCourseCode(options?: GenerateCodeOptions) {
  return generateCode("KLS", options);
}

export function generatePackageCode(options?: GenerateCodeOptions) {
  return generateCode("PKT", options);
}

export function generateCouponCode(options?: GenerateCodeOptions) {
  return generateCode("KPN", options);
}

export function generateStudentCode(options?: GenerateCodeOptions) {
  return generateCode("SIS", options);
}

export function generateAdminCode(options?: GenerateCodeOptions) {
  return generateCode("ADM", options);
}

export function generateCertificateCode(
  certPrefix: string,
  options?: Omit<GenerateCodeOptions, "certPrefix">,
) {
  return generateCode("PZP", { ...options, certPrefix });
}
