import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

type DbClient = Prisma.TransactionClient | typeof prisma;

/**
 * Status order yang menandakan pembeli sudah memiliki akses (atau sedang
 * memegang akses yang belum dicabut lewat refund selesai).
 */
const OWNED_ORDER_STATUSES = [
  "APPROVED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUND_REJECTED",
] as const;

/**
 * Status order yang masih berjalan dan harus memblokir pembelian ulang produk
 * yang sama. `PENDING_PAYMENT` hanya dianggap aktif sampai `expiresAt`.
 * Status terminal negatif (`CANCELLED`, `REJECTED`, `EXPIRED`, `REFUNDED`)
 * sengaja tidak termasuk agar pembeli dapat memesan ulang.
 */
export const ACTIVE_PENDING_ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "PENDING_VERIFICATION",
] as const;

export type PendingOrderStatus = (typeof ACTIVE_PENDING_ORDER_STATUSES)[number];

export interface PendingOrderInfo {
  id: string;
  invoiceNumber: string;
  status: PendingOrderStatus;
  statusLabel: "Menunggu pembayaran" | "Menunggu verifikasi";
  ctaLabel: "Lanjutkan pembayaran" | "Lihat pesanan";
  href: string;
}

export interface ProductAccessTarget {
  productType: "course" | "package";
  productId: string;
  slug: string;
  title: string;
  courseIds: string[];
}

export interface ProductAccessResult {
  owned: boolean;
  pendingOrder: PendingOrderInfo | null;
  message?: string;
  continueHref?: string;
}

function buildPendingOrderInfo(order: {
  id: string;
  invoiceNumber: string;
  status: string;
}): PendingOrderInfo | null {
  if (
    order.status !== "PENDING_PAYMENT" &&
    order.status !== "PENDING_VERIFICATION"
  ) {
    return null;
  }

  const status: PendingOrderStatus = order.status;
  return {
    id: order.id,
    invoiceNumber: order.invoiceNumber,
    status,
    statusLabel:
      status === "PENDING_PAYMENT"
        ? "Menunggu pembayaran"
        : "Menunggu verifikasi",
    ctaLabel:
      status === "PENDING_PAYMENT" ? "Lanjutkan pembayaran" : "Lihat pesanan",
    href:
      status === "PENDING_PAYMENT"
        ? `/pesanan/${order.invoiceNumber}/bayar`
        : `/pesanan/${order.invoiceNumber}`,
  };
}

export async function checkProductAccess(
  userId: string,
  product: ProductAccessTarget,
  client: DbClient = prisma,
  now: Date = new Date(),
): Promise<ProductAccessResult> {
  if (product.productType === "course") {
    const [activeEnrollment, ownedOrder] = await Promise.all([
      client.enrollment.findFirst({
        where: {
          userId,
          courseId: product.productId,
          status: "ACTIVE",
        },
        select: { id: true },
      }),
      client.order.findFirst({
        where: {
          userId,
          courseId: product.productId,
          status: { in: [...OWNED_ORDER_STATUSES] },
        },
        select: { id: true },
      }),
    ]);

    if (activeEnrollment || ownedOrder) {
      return {
        owned: true,
        pendingOrder: null,
        message: "Kamu sudah memiliki kelas ini.",
        continueHref: `/belajar/${product.slug}`,
      };
    }
  } else {
    const uniqueCourseIds = Array.from(new Set(product.courseIds));
    const [ownedOrder, activeEnrollments] = await Promise.all([
      client.order.findFirst({
        where: {
          userId,
          packageId: product.productId,
          status: { in: [...OWNED_ORDER_STATUSES] },
        },
        select: { id: true },
      }),
      client.enrollment.findMany({
        where: {
          userId,
          courseId: { in: uniqueCourseIds },
          status: "ACTIVE",
        },
        select: { courseId: true },
      }),
    ]);

    const activeCourseIds = new Set(
      activeEnrollments.map((enrollment) => enrollment.courseId),
    );
    const ownsAllPackageCourses =
      uniqueCourseIds.length > 0 &&
      uniqueCourseIds.every((courseId) => activeCourseIds.has(courseId));

    if (ownedOrder || ownsAllPackageCourses) {
      return {
        owned: true,
        pendingOrder: null,
        message: "Kamu sudah memiliki paket ini.",
        continueHref: "/kelas-saya",
      };
    }
  }

  const pendingOrderRecord = await client.order.findFirst({
    where: {
      userId,
      ...(product.productType === "course"
        ? { courseId: product.productId }
        : { packageId: product.productId }),
      OR: [
        { status: "PENDING_PAYMENT", expiresAt: { gt: now } },
        { status: "PENDING_VERIFICATION" },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, invoiceNumber: true, status: true },
  });

  const pendingOrder = pendingOrderRecord
    ? buildPendingOrderInfo(pendingOrderRecord)
    : null;

  if (pendingOrder) {
    return {
      owned: false,
      pendingOrder,
      message:
        "Kamu masih memiliki pesanan yang menunggu diselesaikan atau diverifikasi untuk produk ini.",
      continueHref: pendingOrder.href,
    };
  }

  return { owned: false, pendingOrder: null };
}
