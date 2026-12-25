import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/payment/http";
import {
  readJsonBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";
import { getPaymentGateway } from "@/lib/payment";
import { notifyActiveAdmins } from "@/lib/payment/notifications";
import { resolveOrderCourseIds } from "@/lib/payment/order-courses";
import {
  appendTimelineLog,
  calculateRecommendedRefundPercent,
  formatDateTimeId,
  getOrderStatusMeta,
} from "@/lib/payment/order-utils";
import { getRequestStudent } from "@/lib/payment/student";

const refundSchema = z.object({
  reason: z
    .string({ error: "Alasan pengajuan refund wajib diisi." })
    .trim()
    .min(1, "Alasan pengajuan refund wajib diisi.")
    .max(1000, "Alasan pengajuan refund terlalu panjang."),
  studentBankInfo: z
    .string({ error: "Informasi rekening bank wajib diisi." })
    .trim()
    .min(1, "Informasi rekening bank wajib diisi.")
    .max(300, "Informasi rekening bank terlalu panjang."),
});

class RefundRequestError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "RefundRequestError";
    this.status = status;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ invoice: string }> },
) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const { invoice } = await context.params;
  const student = await getRequestStudent(request);

  if (!student) {
    return jsonError("Silakan masuk terlebih dahulu untuk mengajukan refund.", 401);
  }
  if (student.status !== "ACTIVE") {
    return jsonError("Akun kamu tidak aktif. Hubungi admin untuk bantuan.", 403);
  }

  const bodyResult = await readJsonBodyLimited(request, 16 * 1024);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }
  const body = bodyResult.data;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Data permintaan tidak valid.", 400);
  }

  const parsed = refundSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Data pengajuan refund tidak valid.",
      400,
    );
  }

  const { reason, studentBankInfo } = parsed.data;

  const ownedOrder = await prisma.order.findFirst({
    where: { invoiceNumber: invoice, userId: student.id },
    select: { id: true },
  });
  if (!ownedOrder) {
    return jsonError("Pesanan tidak ditemukan.", 404);
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const lockedOrder = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "order" WHERE id = ${ownedOrder.id} FOR UPDATE
      `;
      if (lockedOrder.length === 0) {
        throw new RefundRequestError("Pesanan tidak ditemukan.", 404);
      }

      const order = await tx.order.findUnique({
        where: { id: ownedOrder.id },
        include: {
          course: { select: { id: true, title: true } },
          package: {
            select: {
              id: true,
              title: true,
              packageCourses: {
                orderBy: { order: "asc" },
                select: {
                  courseId: true,
                  order: true,
                  course: { select: { title: true } },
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
              course: { select: { title: true } },
            },
          },
          refundRequest: { select: { id: true } },
        },
      });

      if (!order) {
        throw new RefundRequestError("Pesanan tidak ditemukan.", 404);
      }
      if (order.userId !== student.id) {
        throw new RefundRequestError("Pesanan tidak ditemukan.", 404);
      }
      if (order.refundRequest) {
        throw new RefundRequestError(
          "Refund untuk pesanan ini sudah pernah diajukan.",
          409,
        );
      }
      if (order.status !== "APPROVED") {
        const statusLabel = getOrderStatusMeta(order.status).label.toLowerCase();
        throw new RefundRequestError(
          `Refund hanya dapat diajukan untuk pesanan yang sudah terverifikasi. Status pesanan saat ini: ${statusLabel}.`,
          400,
        );
      }
      if (!order.verifiedAt) {
        throw new RefundRequestError(
          "Waktu verifikasi pesanan belum tercatat. Hubungi admin untuk bantuan.",
          400,
        );
      }

      const now = new Date();
      const deadline = new Date(
        order.verifiedAt.getTime() + 24 * 60 * 60 * 1000,
      );
      if (now.getTime() > deadline.getTime()) {
        throw new RefundRequestError(
          `Batas pengajuan refund 24 jam setelah pembayaran diverifikasi sudah lewat (${formatDateTimeId(deadline)}).`,
          400,
        );
      }

      const courseIds = resolveOrderCourseIds(order);
      const progressEnrollments =
        courseIds.length > 0
          ? await tx.enrollment.findMany({
              where: {
                userId: order.userId,
                courseId: { in: courseIds },
              },
              select: { progressPercent: true },
            })
          : [];
      const averageProgress =
        progressEnrollments.length > 0
          ? progressEnrollments.reduce(
              (total, enrollment) => total + enrollment.progressPercent,
              0,
            ) / progressEnrollments.length
          : 0;
      const progressAtRequest =
        Math.round(Math.max(0, Math.min(100, averageProgress)) * 100) / 100;
      const recommendedPercent =
        calculateRecommendedRefundPercent(progressAtRequest);

      const gateway = getPaymentGateway();
      const refundInstruction = gateway.createRefundInstruction({
        invoiceNumber: order.invoiceNumber,
        amount: order.totalAmount,
        reason,
        studentBankInfo,
        progressPercent: progressAtRequest,
        recommendedPercent,
      });

      const refundRequest = await tx.refundRequest.create({
        data: {
          orderId: order.id,
          reason,
          studentBankInfo,
          progressAtRequest,
          recommendedPercent,
          status: refundInstruction.status,
        },
        select: {
          id: true,
          status: true,
          progressAtRequest: true,
          recommendedPercent: true,
          createdAt: true,
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: "REFUND_REQUESTED",
          timelineLogs: appendTimelineLog(order.timelineLogs, {
            event: "Pengajuan refund dikirim",
            timestamp: now.toISOString(),
            note: `Progres belajar ${progressAtRequest}%, rekomendasi pengembalian ${recommendedPercent}%. ${refundInstruction.note}`,
          }),
        },
        select: { status: true },
      });

      await tx.notification.create({
        data: {
          userId: student.id,
          title: "Pengajuan refund diterima",
          message: `Pengajuan refund untuk pesanan ${order.invoiceNumber} sedang ditinjau admin. Rekomendasi pengembalian ${recommendedPercent}%.`,
          link: `/pesanan/${order.invoiceNumber}`,
        },
      });

      await notifyActiveAdmins(
        {
          title: "Pengajuan refund baru",
          message: `${student.name} mengajukan refund untuk pesanan ${order.invoiceNumber} dengan rekomendasi pengembalian ${recommendedPercent}%.`,
          link: `/admin/pesanan/${order.invoiceNumber}`,
        },
        tx,
      );

      return {
        orderStatus: updatedOrder.status,
        refundRequest,
      };
    });

    return NextResponse.json({
      success: true,
      status: result.orderStatus,
      refund: {
        id: result.refundRequest.id,
        status: result.refundRequest.status,
        reason,
        studentBankInfo,
        progressAtRequest: result.refundRequest.progressAtRequest,
        recommendedPercent: result.refundRequest.recommendedPercent,
        approvedPercent: null,
        refundedAmount: null,
        adminNote: null,
        createdAt: result.refundRequest.createdAt.toISOString(),
      },
    });
  } catch (error) {
    if (error instanceof RefundRequestError) {
      return jsonError(error.message, error.status);
    }
    console.error("Gagal mengajukan refund:", error);
    return jsonError(
      "Terjadi kesalahan saat mengajukan refund. Silakan coba lagi.",
      500,
    );
  }
}
