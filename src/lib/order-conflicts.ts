import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { resolveOrderCourses } from "@/lib/payment/order-courses";
import { formatProductLabel } from "@/lib/payment/order-utils";

type DbClient = Prisma.TransactionClient | typeof prisma;

export const BLOCKING_PENDING_ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "PENDING_VERIFICATION",
] as const;

export type BlockingPendingOrderStatus =
  (typeof BLOCKING_PENDING_ORDER_STATUSES)[number];

export type OrderConflictType =
  | "ACTIVE_ENROLLMENT"
  | "PACKAGE_CONTAINS_COURSE"
  | "PACKAGE_OVERLAP"
  | "COURSE_IN_PACKAGE"
  | "COURSE_PENDING";

export interface OrderConflictTarget {
  productType: "course" | "package";
  productId: string;
  slug?: string;
  title: string;
  courseIds: string[];
}

export interface OrderConflict {
  kind: "active_enrollment" | "pending_order";
  conflictType: OrderConflictType;
  invoiceNumber: string | null;
  status: BlockingPendingOrderStatus | "ACTIVE";
  statusLabel: string;
  productType: "course" | "package";
  productTitle: string;
  conflictingCourseIds: string[];
  conflictingCourseTitles: string[];
  redirectUrl: string;
  ctaLabel: string;
  message: string;
}

function formatCourseTitles(titles: string[]) {
  const unique = Array.from(new Set(titles.filter((title) => title.trim())));
  if (unique.length === 0) {
    return "terkait";
  }
  if (unique.length === 1) {
    return unique[0];
  }
  return `${unique.slice(0, -1).join(", ")}, dan ${unique[unique.length - 1]}`;
}

function lowerFirst(value: string) {
  if (!value) {
    return value;
  }
  return value.charAt(0).toLowerCase() + value.slice(1);
}

function getPendingStatusLabel(status: BlockingPendingOrderStatus) {
  return status === "PENDING_PAYMENT"
    ? "Menunggu pembayaran"
    : "Menunggu verifikasi";
}

export interface OrderConflictQueryOptions {
  excludeOrderId?: string;
}

export async function findOrderConflict(
  userId: string,
  target: OrderConflictTarget,
  client: DbClient = prisma,
  now: Date = new Date(),
  options: OrderConflictQueryOptions = {},
): Promise<OrderConflict | null> {
  const excludeOrderId = options.excludeOrderId;
  const targetCourseIds = Array.from(
    new Set(target.courseIds.filter((courseId) => courseId.trim().length > 0)),
  );

  if (targetCourseIds.length === 0) {
    return null;
  }

  const activeEnrollments = await client.enrollment.findMany({
    where: {
      userId,
      status: "ACTIVE",
      courseId: { in: targetCourseIds },
      ...(excludeOrderId
        ? { OR: [{ orderId: null }, { orderId: { not: excludeOrderId } }] }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      courseId: true,
      course: { select: { id: true, slug: true, title: true } },
      order: {
        select: {
          invoiceNumber: true,
        },
      },
    },
  });

  if (activeEnrollments.length > 0) {
    const firstEnrollment = activeEnrollments[0];
    const conflictingCourseTitles = Array.from(
      new Set(activeEnrollments.map((enrollment) => enrollment.course.title)),
    );
    const titleText = formatCourseTitles(conflictingCourseTitles);
    const isSingleCourseTarget = target.productType === "course";

    return {
      kind: "active_enrollment",
      conflictType: "ACTIVE_ENROLLMENT",
      invoiceNumber: firstEnrollment.order?.invoiceNumber ?? null,
      status: "ACTIVE",
      statusLabel: "Sudah dimiliki",
      productType: "course",
      productTitle: firstEnrollment.course.title,
      conflictingCourseIds: Array.from(
        new Set(activeEnrollments.map((enrollment) => enrollment.courseId)),
      ),
      conflictingCourseTitles,
      redirectUrl: isSingleCourseTarget
        ? `/belajar/${firstEnrollment.course.slug}`
        : "/kelas-saya",
      ctaLabel: isSingleCourseTarget ? "Buka kelas" : "Buka kelas saya",
      message: isSingleCourseTarget
        ? `Kamu sudah memiliki akses aktif ke kelas ${titleText}.`
        : `Paket ini tidak dapat dipesan karena kelas ${titleText} sudah kamu miliki dan aktif di akun ini.`,
    };
  }

  const activeOrders = await client.order.findMany({
    where: {
      userId,
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
      OR: [
        { status: "PENDING_PAYMENT", expiresAt: { gt: now } },
        { status: "PENDING_VERIFICATION" },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      courseId: true,
      packageId: true,
      course: { select: { id: true, slug: true, title: true } },
      package: {
        select: {
          id: true,
          slug: true,
          title: true,
          packageCourses: {
            orderBy: { order: "asc" },
            select: {
              courseId: true,
              order: true,
              course: { select: { id: true, slug: true, title: true } },
            },
          },
        },
      },
      orderCourses: {
        orderBy: { orderIndex: "asc" },
        select: {
          courseId: true,
          orderIndex: true,
          titleSnapshot: true,
          priceSnapshot: true,
          course: { select: { id: true, slug: true, title: true } },
        },
      },
    },
  });

  const targetCourseSet = new Set(targetCourseIds);

  for (const order of activeOrders) {
    const orderCourseEntries = resolveOrderCourses(order).map((course) => ({
      id: course.courseId,
      title: course.title,
    }));

    const uniqueOrderCourses = Array.from(
      new Map(orderCourseEntries.map((course) => [course.id, course])).values(),
    );
    const overlappingCourses = uniqueOrderCourses.filter((course) =>
      targetCourseSet.has(course.id),
    );

    if (overlappingCourses.length === 0) {
      continue;
    }

    const orderStatus = order.status as BlockingPendingOrderStatus;
    const orderProductType: "course" | "package" = order.packageId
      ? "package"
      : "course";
    const orderProductTitle =
      order.package?.title ?? order.course?.title ?? "Produk terkait";
    const orderProductLabel = lowerFirst(
      formatProductLabel(orderProductType, orderProductTitle),
    );
    const waitingText =
      orderStatus === "PENDING_PAYMENT"
        ? "menunggu pembayaran"
        : "menunggu verifikasi admin";
    const conflictingCourseTitles = overlappingCourses.map(
      (course) => course.title,
    );
    const conflictingCourseIds = overlappingCourses.map((course) => course.id);
    const titleText = formatCourseTitles(conflictingCourseTitles);
    const redirectUrl =
      orderStatus === "PENDING_PAYMENT"
        ? `/pesanan/${order.invoiceNumber}/bayar`
        : `/pesanan/${order.invoiceNumber}`;

    let conflictType: OrderConflictType;
    let message: string;

    if (orderProductType === "package" && target.productType === "course") {
      conflictType = "PACKAGE_CONTAINS_COURSE";
      message = `Kelas ini sudah termasuk dalam pesanan ${orderProductLabel} (${order.invoiceNumber}) yang sedang ${waitingText}.`;
    } else if (target.productType === "package") {
      conflictType =
        orderProductType === "package"
          ? "PACKAGE_OVERLAP"
          : "COURSE_IN_PACKAGE";
      message = `Paket ini tidak dapat dipesan karena kelas ${titleText} masih tertahan di pesanan ${orderProductLabel} (${order.invoiceNumber}) yang sedang ${waitingText}.`;
    } else {
      conflictType = "COURSE_PENDING";
      message = `Kelas ${titleText} masih tertahan di pesanan ${orderProductLabel} (${order.invoiceNumber}) yang sedang ${waitingText}.`;
    }

    return {
      kind: "pending_order",
      conflictType,
      invoiceNumber: order.invoiceNumber,
      status: orderStatus,
      statusLabel: getPendingStatusLabel(orderStatus),
      productType: orderProductType,
      productTitle: orderProductTitle,
      conflictingCourseIds,
      conflictingCourseTitles,
      redirectUrl,
      ctaLabel:
        orderProductType === "package"
          ? "Lihat pesanan paket"
          : "Lihat pesanan kelas",
      message,
    };
  }

  return null;
}
