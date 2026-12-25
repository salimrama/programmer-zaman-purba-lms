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
import { countCouponQuotaUsage } from "@/lib/payment/coupon";
import { requireSameOrigin } from "@/lib/security/http";

function normalizeTargets(
  scope: "ALL" | "SPECIFIC_COURSES" | "SPECIFIC_PACKAGES",
  targetIds: string[],
) {
  if (scope === "ALL") {
    return [] as string[];
  }
  return Array.from(new Set(targetIds));
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  const parsed = await parseJsonBody(request, couponSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;
  const targetIds = normalizeTargets(data.scope, data.targetIds);
  const promoCode = data.promoCode.trim().toUpperCase();

  try {
    if (data.type === "PERCENT" && (data.value < 1 || data.value > 100)) {
      throw new AdminActionError("Nilai persen harus 1 sampai 100", 400);
    }
    const validFrom = new Date(data.validFrom);
    const validUntil = new Date(data.validUntil);
    if (
      Number.isNaN(validFrom.getTime()) ||
      Number.isNaN(validUntil.getTime())
    ) {
      throw new AdminActionError("Tanggal berlaku tidak valid", 400);
    }
    if (validUntil.getTime() <= validFrom.getTime()) {
      throw new AdminActionError(
        "Tanggal berlaku sampai harus setelah tanggal mulai",
        400,
      );
    }

    const promoOwner = await prisma.coupon.findFirst({
      where: {
        promoCode: { equals: promoCode, mode: "insensitive" },
        id: { not: id },
      },
      select: { id: true },
    });
    if (promoOwner) {
      return NextResponse.json(
        { error: "Kode promo sudah dipakai kupon lain." },
        { status: 409 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "coupon" WHERE id = ${id} FOR UPDATE`;
      const existing = await tx.coupon.findUnique({
        where: { id },
        select: { id: true, code: true, usedCount: true },
      });
      if (!existing) {
        throw new AdminActionError("Kupon tidak ditemukan", 404);
      }

      const pendingOrdersUsingCoupon = await countCouponQuotaUsage({
        couponId: id,
        now: new Date(),
        client: tx,
      });
      const reservedUsage = existing.usedCount + pendingOrdersUsingCoupon;
      if (data.maxUsage < existing.usedCount) {
        throw new AdminActionError(
          "Maksimal pemakaian tidak boleh lebih kecil dari jumlah pemakaian saat ini",
          400,
        );
      }
      if (data.maxUsage < reservedUsage) {
        throw new AdminActionError(
          `Maksimal pemakaian tidak boleh lebih kecil dari pemakaian saat ini dan pesanan yang masih memakai kupon (${reservedUsage})`,
          400,
        );
      }

      if (data.scope === "SPECIFIC_COURSES") {
        if (targetIds.length === 0) {
          throw new AdminActionError(
            "Pilih minimal satu kelas target kupon",
            400,
          );
        }
        const count = await tx.course.count({
          where: { id: { in: targetIds } },
        });
        if (count !== targetIds.length) {
          throw new AdminActionError(
            "Ada kelas target yang tidak ditemukan",
            400,
          );
        }
      } else if (data.scope === "SPECIFIC_PACKAGES") {
        if (targetIds.length === 0) {
          throw new AdminActionError(
            "Pilih minimal satu paket target kupon",
            400,
          );
        }
        const count = await tx.bundlePackage.count({
          where: { id: { in: targetIds } },
        });
        if (count !== targetIds.length) {
          throw new AdminActionError(
            "Ada paket target yang tidak ditemukan",
            400,
          );
        }
      }

      await tx.coupon.update({
        where: { id },
        data: {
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
      });

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Memperbarui kupon",
          target: promoCode,
          detail: `Kupon ${existing.code} diperbarui (${data.isActive ? "aktif" : "nonaktif"})`,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: `Kupon ${promoCode} berhasil diperbarui.`,
    });
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return NextResponse.json(
        { error: "Kode promo sudah dipakai kupon lain." },
        { status: 409 },
      );
    }
    return actionErrorResponse(error, "Gagal memperbarui kupon.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { id } = await context.params;

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.coupon.findUnique({
        where: { id },
        select: { id: true, code: true, promoCode: true },
      });
      if (!existing) {
        throw new AdminActionError("Kupon tidak ditemukan", 404);
      }
      await tx.coupon.delete({ where: { id } });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menghapus kupon",
          target: existing.promoCode,
          detail: `Kupon ${existing.code} dihapus permanen`,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: "Kupon berhasil dihapus permanen.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menghapus kupon.");
  }
}
