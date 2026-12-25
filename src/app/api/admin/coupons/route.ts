import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import {
  AdminActionError,
  actionErrorResponse,
  isPrismaUniqueError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { couponSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { generateCode } from "@/lib/sequence";

export function normalizeCouponTargets(
  scope: "ALL" | "SPECIFIC_COURSES" | "SPECIFIC_PACKAGES",
  targetIds: string[],
) {
  if (scope === "ALL") {
    return [] as string[];
  }
  return Array.from(new Set(targetIds));
}

export async function validateCouponPayload(input: {
  type: "PERCENT" | "NOMINAL";
  value: number;
  scope: "ALL" | "SPECIFIC_COURSES" | "SPECIFIC_PACKAGES";
  targetIds: string[];
  validFrom: string;
  validUntil: string;
  maxUsage: number;
  usedCount?: number;
  excludeId?: string;
}) {
  if (input.type === "PERCENT" && (input.value < 1 || input.value > 100)) {
    throw new AdminActionError("Nilai persen harus 1 sampai 100", 400);
  }
  const validFrom = new Date(input.validFrom);
  const validUntil = new Date(input.validUntil);
  if (Number.isNaN(validFrom.getTime()) || Number.isNaN(validUntil.getTime())) {
    throw new AdminActionError("Tanggal berlaku tidak valid", 400);
  }
  if (validUntil.getTime() <= validFrom.getTime()) {
    throw new AdminActionError(
      "Tanggal berlaku sampai harus setelah tanggal mulai",
      400,
    );
  }
  if (
    input.usedCount !== undefined &&
    input.maxUsage < input.usedCount
  ) {
    throw new AdminActionError(
      "Maksimal pemakaian tidak boleh lebih kecil dari jumlah pemakaian saat ini",
      400,
    );
  }
  return { validFrom, validUntil };
}

async function ensureTargetsExist(
  tx: Prisma.TransactionClient | typeof prisma,
  scope: "ALL" | "SPECIFIC_COURSES" | "SPECIFIC_PACKAGES",
  targetIds: string[],
) {
  if (scope === "ALL") {
    return;
  }
  if (targetIds.length === 0) {
    throw new AdminActionError(
      scope === "SPECIFIC_COURSES"
        ? "Pilih minimal satu kelas target kupon"
        : "Pilih minimal satu paket target kupon",
      400,
    );
  }
  if (scope === "SPECIFIC_COURSES") {
    const count = await tx.course.count({ where: { id: { in: targetIds } } });
    if (count !== targetIds.length) {
      throw new AdminActionError("Ada kelas target yang tidak ditemukan", 400);
    }
  } else {
    const count = await tx.bundlePackage.count({
      where: { id: { in: targetIds } },
    });
    if (count !== targetIds.length) {
      throw new AdminActionError("Ada paket target yang tidak ditemukan", 400);
    }
  }
}

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, couponSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;
  const targetIds = normalizeCouponTargets(data.scope, data.targetIds);

  try {
    const promoCode = data.promoCode.trim().toUpperCase();
    const { validFrom, validUntil } = await validateCouponPayload({
      type: data.type,
      value: data.value,
      scope: data.scope,
      targetIds,
      validFrom: data.validFrom,
      validUntil: data.validUntil,
      maxUsage: data.maxUsage,
    });

    const existing = await prisma.coupon.findFirst({
      where: { promoCode: { equals: promoCode, mode: "insensitive" } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Kode promo sudah dipakai kupon lain." },
        { status: 409 },
      );
    }

    const coupon = await prisma.$transaction(async (tx) => {
      await ensureTargetsExist(tx, data.scope, targetIds);
      const code = await generateCode("KPN", { tx });
      const created = await tx.coupon.create({
        data: {
          code,
          promoCode,
          type: data.type,
          value: data.value,
          scope: data.scope,
          targetIds: targetIds as unknown as Prisma.InputJsonValue,
          minPurchase: data.minPurchase,
          validFrom,
          validUntil,
          maxUsage: data.maxUsage,
          isActive: data.isActive,
        },
        select: { id: true, code: true, promoCode: true },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah kupon",
          target: created.promoCode,
          detail: `Kupon ${created.code} dibuat dengan cakupan ${data.scope}`,
        },
        tx,
      );
      return created;
    });

    return NextResponse.json({
      id: coupon.id,
      message: `Kupon ${coupon.promoCode} berhasil dibuat.`,
    });
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return NextResponse.json(
        { error: "Kode promo sudah dipakai kupon lain." },
        { status: 409 },
      );
    }
    return actionErrorResponse(error, "Gagal membuat kupon.");
  }
}
