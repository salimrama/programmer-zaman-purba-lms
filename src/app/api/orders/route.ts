import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notify";
import { sendTemplateEmail } from "@/lib/mailer";
import { getPaymentGateway, type PaymentInstruction } from "@/lib/payment";
import { checkProductAccess } from "@/lib/payment/access";
import { activateOrderEnrollments } from "@/lib/payment/enrollments";
import { findOrderConflict } from "@/lib/order-conflicts";
import { validateCouponForProduct } from "@/lib/payment/coupon";
import { jsonError } from "@/lib/payment/http";
import {
  readJsonBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";
import { sendOrderCreatedEmail } from "@/lib/payment/notifications";
import {
  appendTimelineLog,
  formatDateTimeId,
  formatProductLabel,
} from "@/lib/payment/order-utils";
import {
  loadCourseProduct,
  loadPackageProduct,
  type ProductSummary,
  type ProductType,
} from "@/lib/payment/products";
import { getRequestStudent } from "@/lib/payment/student";
import { generateInvoiceNumber } from "@/lib/sequence";
import { formatRupiah } from "@/lib/utils";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const createOrderSchema = z.object({
  productType: z
    .enum(["course", "package"], { error: "Jenis produk tidak valid." })
    .optional(),
  productId: z
    .string()
    .trim()
    .min(1, "Produk yang dipilih tidak valid.")
    .optional(),
  courseId: z
    .string()
    .trim()
    .min(1, "Produk yang dipilih tidak valid.")
    .optional(),
  packageId: z
    .string()
    .trim()
    .min(1, "Produk yang dipilih tidak valid.")
    .optional(),
  bankAccountId: z
    .string({ error: "Rekening bank wajib dipilih." })
    .trim()
    .min(1, "Rekening bank wajib dipilih."),
  couponCode: z.string().trim().optional().nullable(),
});

class OrderError extends Error {
  status: number;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    status = 400,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "OrderError";
    this.status = status;
    this.details = details;
  }
}

interface CreateOrderResult {
  order: {
    id: string;
    invoiceNumber: string;
    status: string;
    totalAmount: number;
    expiresAt: Date;
  };
  paymentInstruction: PaymentInstruction | null;
  productName: string;
  isFreeOrder: boolean;
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const rate = checkRateLimit({
    key: `order-create:${getClientIp(request)}`,
    limit: 15,
    windowMs: 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const student = await getRequestStudent(request);
  if (!student) {
    return jsonError(
      "Silakan masuk terlebih dahulu untuk membuat pesanan.",
      401,
    );
  }
  if (student.status !== "ACTIVE") {
    return jsonError("Akun kamu tidak aktif. Hubungi admin untuk bantuan.", 403);
  }
  if (student.role !== "STUDENT") {
    return jsonError(
      "Hanya akun siswa yang dapat melakukan pembelian.",
      403,
    );
  }

  const bodyResult = await readJsonBodyLimited(request, 64 * 1024);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }
  const body = bodyResult.data;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Data permintaan tidak valid.", 400);
  }

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Data pesanan tidak valid.",
      400,
    );
  }

  const data = parsed.data;
  const productType: ProductType | null =
    data.productType ??
    (data.packageId ? "package" : data.courseId ? "course" : null);
  const productId =
    productType === "package"
      ? (data.packageId ?? data.productId ?? null)
      : productType === "course"
        ? (data.courseId ?? data.productId ?? null)
        : null;

  if (!productType || !productId) {
    return jsonError("Produk yang dipilih tidak valid.", 400);
  }

  try {
    const result = await prisma.$transaction(async (tx): Promise<CreateOrderResult> => {
      await tx.$queryRaw`
        SELECT id FROM "user" WHERE id = ${student.id} FOR UPDATE
      `;

      const now = new Date();
      const product: ProductSummary | null =
        productType === "course"
          ? await loadCourseProduct({ id: productId }, tx)
          : await loadPackageProduct({ id: productId }, tx);

      if (!product) {
        throw new OrderError(
          productType === "course"
            ? "Kelas tidak ditemukan atau belum terbit."
            : "Paket tidak ditemukan atau belum terbit.",
          404,
        );
      }

      const bankAccount = await tx.bankAccount.findFirst({
        where: { id: data.bankAccountId, isActive: true },
        select: {
          id: true,
          bankName: true,
          accountNumber: true,
          accountHolder: true,
        },
      });

      if (!bankAccount) {
        throw new OrderError(
          "Rekening bank yang dipilih tidak tersedia atau sudah nonaktif.",
          400,
        );
      }

      const access = await checkProductAccess(student.id, product, tx, now);
      if (access.owned) {
        const continueHref =
          access.continueHref ??
          (product.productType === "course"
            ? `/belajar/${product.slug}`
            : "/kelas-saya");
        throw new OrderError(
          product.productType === "course"
            ? "Kamu sudah memiliki kelas ini."
            : "Kamu sudah memiliki paket ini.",
          409,
          {
            code: "PRODUCT_ALREADY_OWNED",
            productType: product.productType,
            slug: product.slug,
            continueHref,
          },
        );
      }

      if (access.pendingOrder) {
        const pendingOrder = access.pendingOrder;
        throw new OrderError(
          "Kamu masih memiliki pesanan yang menunggu diselesaikan atau diverifikasi untuk produk ini.",
          409,
          {
            code: "PENDING_ORDER_EXISTS",
            productType: product.productType,
            slug: product.slug,
            existingOrderId: pendingOrder.id,
            existingOrderInvoiceNumber: pendingOrder.invoiceNumber,
            existingOrderStatus: pendingOrder.status,
            existingOrderHref: pendingOrder.href,
            existingInvoice: pendingOrder.invoiceNumber,
            redirectUrl: pendingOrder.href,
            continueHref: pendingOrder.href,
          },
        );
      }

      const conflict = await findOrderConflict(
        student.id,
        product,
        tx,
        now,
      );
      if (conflict) {
        throw new OrderError(conflict.message, 409, {
          code:
            conflict.kind === "pending_order"
              ? "ORDER_CONFLICT"
              : "PRODUCT_OWNED_CONFLICT",
          conflictType: conflict.conflictType,
          productType: product.productType,
          slug: product.slug,
          existingInvoice: conflict.invoiceNumber,
          existingOrderInvoiceNumber: conflict.invoiceNumber,
          existingOrderStatus: conflict.status,
          existingProductTitle: conflict.productTitle,
          conflictingCourseIds: conflict.conflictingCourseIds,
          conflictingCourseTitles: conflict.conflictingCourseTitles,
          redirectUrl: conflict.redirectUrl,
          existingOrderHref: conflict.redirectUrl,
          continueHref: conflict.redirectUrl,
        });
      }

      let couponId: string | null = null;
      let couponDiscount = 0;
      const couponCode = data.couponCode?.trim();

      if (couponCode) {
        const normalizedCouponCode = couponCode.toUpperCase();
        await tx.$queryRaw`SELECT id FROM "coupon" WHERE UPPER("promoCode") = ${normalizedCouponCode} FOR UPDATE`;

        const couponResult = await validateCouponForProduct({
          code: couponCode,
          productType: product.productType,
          productId: product.productId,
          basePrice: product.basePrice,
          now,
          client: tx,
        });

        if (!couponResult.valid) {
          throw new OrderError(couponResult.error, 400);
        }

        couponId = couponResult.coupon.id;
        couponDiscount = couponResult.discount;
      }

      const totalAmount = Math.max(0, product.basePrice - couponDiscount);
      const invoiceNumber = await generateInvoiceNumber({ tx, date: now });
      const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const productLabel = formatProductLabel(
        product.productType,
        product.title,
      );

      if (totalAmount === 0) {
        if (couponId) {
          const lockedCoupons = await tx.$queryRaw<
            Array<{ id: string; usedCount: number; maxUsage: number }>
          >`
            SELECT id, "usedCount", "maxUsage" FROM "coupon"
            WHERE id = ${couponId} FOR UPDATE
          `;
          const lockedCoupon = lockedCoupons[0];
          if (
            !lockedCoupon ||
            lockedCoupon.usedCount >= lockedCoupon.maxUsage
          ) {
            throw new OrderError(
              "Kuota kupon sudah habis. Silakan buat pesanan tanpa kupon.",
              409,
            );
          }
        }

        const timelineLogs = appendTimelineLog(
          [],
          {
            event: "Pesanan dibuat",
            timestamp: now.toISOString(),
            note: `Pesanan untuk ${productLabel} berhasil dibuat.`,
          },
          {
            event: "Pesanan aktif otomatis",
            timestamp: now.toISOString(),
            note: "Pesanan gratis/aktif otomatis tanpa transfer.",
          },
        );

        const order = await tx.order.create({
          data: {
            invoiceNumber,
            userId: student.id,
            courseId:
              product.productType === "course" ? product.productId : null,
            packageId:
              product.productType === "package" ? product.productId : null,
            bankAccountId: bankAccount.id,
            couponId,
            subtotal: product.regularPrice,
            productDiscount: product.productDiscount,
            couponDiscount,
            totalAmount,
            status: "APPROVED",
            expiresAt,
            verifiedAt: now,
            verifiedById: null,
            timelineLogs,
            createdAt: now,
          },
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            expiresAt: true,
          },
        });

        if (product.courses.length > 0) {
          await tx.orderCourse.createMany({
            data: product.courses.map((course, index) => ({
              orderId: order.id,
              courseId: course.courseId,
              orderIndex: index + 1,
              titleSnapshot: course.title,
              priceSnapshot: course.effectivePrice,
              createdAt: now,
            })),
            skipDuplicates: true,
          });
        }

        await activateOrderEnrollments({
          tx,
          userId: student.id,
          courseIds: product.courseIds,
          orderId: order.id,
          now,
        });

        if (couponId) {
          await tx.coupon.update({
            where: { id: couponId },
            data: { usedCount: { increment: 1 } },
          });
        }

        await createNotification(
          {
            userId: student.id,
            title: "Pesanan gratis aktif",
            message: `Pesanan ${invoiceNumber} untuk ${productLabel} aktif otomatis tanpa transfer karena total Rp0. Akses kelas sudah bisa dibuka.`,
            link: `/pesanan/${invoiceNumber}`,
          },
          tx,
        );

        return {
          order,
          paymentInstruction: null,
          productName: product.title,
          isFreeOrder: true,
        };
      }

      const gateway = getPaymentGateway();
      const paymentInstruction = gateway.createPaymentInstruction({
        invoiceNumber,
        amount: totalAmount,
        expiresAt,
        product: {
          type: product.productType,
          id: product.productId,
          name: product.title,
        },
        bankAccount,
      });

      const timelineLogs = appendTimelineLog(
        [],
        {
          event: "Pesanan dibuat",
          timestamp: now.toISOString(),
          note: `Pesanan untuk ${productLabel} berhasil dibuat.`,
        },
        {
          event: "Menunggu pembayaran",
          timestamp: now.toISOString(),
          note: `Transfer ke ${bankAccount.bankName} ${bankAccount.accountNumber} sebelum ${formatDateTimeId(expiresAt)}.`,
        },
      );

      const order = await tx.order.create({
        data: {
          invoiceNumber,
          userId: student.id,
          courseId:
            product.productType === "course" ? product.productId : null,
          packageId:
            product.productType === "package" ? product.productId : null,
          bankAccountId: bankAccount.id,
          couponId,
          subtotal: product.regularPrice,
          productDiscount: product.productDiscount,
          couponDiscount,
          totalAmount,
          status: "PENDING_PAYMENT",
          expiresAt,
          timelineLogs,
          createdAt: now,
        },
        select: {
          id: true,
          invoiceNumber: true,
          status: true,
          totalAmount: true,
          expiresAt: true,
        },
      });

      if (product.courses.length > 0) {
        await tx.orderCourse.createMany({
          data: product.courses.map((course, index) => ({
            orderId: order.id,
            courseId: course.courseId,
            orderIndex: index + 1,
            titleSnapshot: course.title,
            priceSnapshot: course.effectivePrice,
            createdAt: now,
          })),
          skipDuplicates: true,
        });
      }

      await createNotification(
        {
          userId: student.id,
          title: "Pesanan menunggu pembayaran",
          message: `Pesanan ${invoiceNumber} untuk ${productLabel} sudah dibuat dengan total ${formatRupiah(totalAmount)}. Selesaikan pembayaran sebelum batas waktu.`,
          link: `/pesanan/${invoiceNumber}/bayar`,
        },
        tx,
      );

      return {
        order,
        paymentInstruction,
        productName: product.title,
        isFreeOrder: false,
      };
    });

    if (result.isFreeOrder) {
      try {
        await sendTemplateEmail("access_granted", student.email, {
          studentName: student.name,
          invoiceNumber: result.order.invoiceNumber,
          courseTitle: result.productName,
        });
      } catch (error) {
        console.error("Gagal mengirim email akses kelas gratis:", error);
      }
    } else {
      await sendOrderCreatedEmail(
        { name: student.name, email: student.email },
        {
          invoiceNumber: result.order.invoiceNumber,
          totalAmount: result.order.totalAmount,
        },
        result.productName,
      );
    }

    return NextResponse.json(
      {
        success: true,
        order: {
          id: result.order.id,
          invoiceNumber: result.order.invoiceNumber,
          status: result.order.status,
          totalAmount: result.order.totalAmount,
          expiresAt: result.order.expiresAt.toISOString(),
        },
        payment: result.paymentInstruction
          ? {
              ...result.paymentInstruction,
              expiresAt: result.paymentInstruction.expiresAt.toISOString(),
            }
          : null,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof OrderError) {
      return NextResponse.json(
        { error: error.message, ...(error.details ?? {}) },
        { status: error.status },
      );
    }
    console.error("Gagal membuat pesanan:", error);
    return jsonError(
      "Terjadi kesalahan saat membuat pesanan. Silakan coba lagi.",
      500,
    );
  }
}
