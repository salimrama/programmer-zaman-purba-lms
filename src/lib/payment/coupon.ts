import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { formatDateId, formatRupiah } from "@/lib/utils";
import type { ProductType } from "./products";

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface AppliedCoupon {
  id: string;
  promoCode: string;
  type: "PERCENT" | "NOMINAL";
  value: number;
}

export type CouponValidationResult =
  | {
      valid: true;
      coupon: AppliedCoupon;
      discount: number;
      finalPrice: number;
      message: string;
    }
  | { valid: false; error: string };

export interface CouponValidationInput {
  code: string;
  productType: ProductType;
  productId: string;
  basePrice: number;
  now?: Date;
  client?: DbClient;
}

export function parseCouponTargetIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is string => typeof item === "string" && item.trim().length > 0,
  );
}

export async function countCouponQuotaUsage(input: {
  couponId: string;
  now?: Date;
  client?: DbClient;
}): Promise<number> {
  const now = input.now ?? new Date();
  const client = input.client ?? prisma;

  return client.order.count({
    where: {
      couponId: input.couponId,
      OR: [
        { status: "PENDING_VERIFICATION" },
        {
          status: "PENDING_PAYMENT",
          expiresAt: { gt: now },
        },
      ],
    },
  });
}

export async function validateCouponForProduct(
  input: CouponValidationInput,
): Promise<CouponValidationResult> {
  const client = input.client ?? prisma;
  const code = input.code.trim().toUpperCase();

  if (!code) {
    return { valid: false, error: "Kode kupon wajib diisi." };
  }

  const coupon = await client.coupon.findFirst({
    where: {
      promoCode: { equals: code, mode: "insensitive" },
    },
  });

  if (!coupon) {
    return { valid: false, error: "Kode kupon tidak ditemukan." };
  }

  if (!coupon.isActive) {
    return { valid: false, error: "Kupon sudah tidak aktif." };
  }

  const now = input.now ?? new Date();

  if (now.getTime() < coupon.validFrom.getTime()) {
    return {
      valid: false,
      error: `Kupon belum berlaku. Mulai berlaku pada ${formatDateId(coupon.validFrom)}.`,
    };
  }

  if (now.getTime() > coupon.validUntil.getTime()) {
    return {
      valid: false,
      error: `Kupon sudah kedaluwarsa pada ${formatDateId(coupon.validUntil)}.`,
    };
  }

  const quotaUsage = await countCouponQuotaUsage({
    couponId: coupon.id,
    now,
    client,
  });
  if (coupon.usedCount + quotaUsage >= coupon.maxUsage) {
    return { valid: false, error: "Kuota kupon sudah habis." };
  }

  if (input.basePrice < coupon.minPurchase) {
    return {
      valid: false,
      error: `Minimal belanja ${formatRupiah(coupon.minPurchase)} untuk memakai kupon ini.`,
    };
  }

  if (coupon.scope === "SPECIFIC_COURSES") {
    if (input.productType !== "course") {
      return {
        valid: false,
        error: "Kupon ini hanya berlaku untuk pembelian kelas tertentu.",
      };
    }
    const targets = parseCouponTargetIds(coupon.targetIds);
    if (!targets.includes(input.productId)) {
      return {
        valid: false,
        error: "Kupon ini tidak berlaku untuk kelas yang dipilih.",
      };
    }
  }

  if (coupon.scope === "SPECIFIC_PACKAGES") {
    if (input.productType !== "package") {
      return {
        valid: false,
        error: "Kupon ini hanya berlaku untuk pembelian paket tertentu.",
      };
    }
    const targets = parseCouponTargetIds(coupon.targetIds);
    if (!targets.includes(input.productId)) {
      return {
        valid: false,
        error: "Kupon ini tidak berlaku untuk paket yang dipilih.",
      };
    }
  }

  if (
    !Number.isInteger(coupon.value) ||
    coupon.value <= 0 ||
    (coupon.type === "PERCENT" && coupon.value > 100)
  ) {
    return { valid: false, error: "Nilai potongan kupon tidak valid." };
  }

  let discount = 0;
  if (coupon.type === "PERCENT") {
    discount = Math.round((input.basePrice * coupon.value) / 100);
  } else {
    discount = coupon.value;
  }

  discount = Math.max(0, Math.min(input.basePrice, discount));
  if (discount <= 0) {
    return {
      valid: false,
      error: "Kupon tidak menghasilkan potongan untuk pesanan ini.",
    };
  }

  return {
    valid: true,
    coupon: {
      id: coupon.id,
      promoCode: coupon.promoCode,
      type: coupon.type,
      value: coupon.value,
    },
    discount,
    finalPrice: input.basePrice - discount,
    message: `Kupon ${coupon.promoCode} diterapkan. Potongan ${formatRupiah(discount)}.`,
  };
}
