import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { ProductSummary } from "./products";

type DbClient = Prisma.TransactionClient | typeof prisma;

export interface ProductAccessResult {
  owned: boolean;
  message?: string;
  continueHref?: string;
}

export async function checkProductAccess(
  userId: string,
  product: ProductSummary,
  client: DbClient = prisma,
): Promise<ProductAccessResult> {
  if (product.productType === "course") {
    const enrollment = await client.enrollment.findFirst({
      where: {
        userId,
        courseId: product.productId,
        status: "ACTIVE",
      },
      select: { id: true },
    });

    if (enrollment) {
      return {
        owned: true,
        message: `Kamu sudah memiliki akses aktif untuk kelas ${product.title}.`,
        continueHref: `/belajar/${product.slug}`,
      };
    }

    return { owned: false };
  }

  const approvedOrder = await client.order.findFirst({
    where: {
      userId,
      packageId: product.productId,
      status: "APPROVED",
    },
    select: { id: true },
  });

  if (approvedOrder) {
    return {
      owned: true,
      message: `Paket ${product.title} sudah pernah kamu beli dan aksesnya aktif.`,
      continueHref: "/kelas-saya",
    };
  }

  if (product.courseIds.length > 0) {
    const activeEnrollments = await client.enrollment.findMany({
      where: {
        userId,
        courseId: { in: product.courseIds },
        status: "ACTIVE",
      },
      select: { courseId: true },
    });
    const activeCourseIds = new Set(
      activeEnrollments.map((enrollment) => enrollment.courseId),
    );

    if (activeCourseIds.size === product.courseIds.length) {
      return {
        owned: true,
        message: `Semua kelas dalam paket ${product.title} sudah kamu miliki.`,
        continueHref: "/kelas-saya",
      };
    }
  }

  return { owned: false };
}
