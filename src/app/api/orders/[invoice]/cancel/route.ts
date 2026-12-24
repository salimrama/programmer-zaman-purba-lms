import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/payment/http";
import { appendTimelineLog, getOrderStatusMeta } from "@/lib/payment/order-utils";
import { getRequestStudent } from "@/lib/payment/student";
import { requireSameOrigin } from "@/lib/security/http";

const CANCELLABLE_STATUSES = new Set(["PENDING_PAYMENT", "PENDING_VERIFICATION"]);

class CancelOrderError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "CancelOrderError";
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
    return jsonError("Silakan masuk terlebih dahulu untuk membatalkan pesanan.", 401);
  }
  if (student.status !== "ACTIVE") {
    return jsonError("Akun kamu tidak aktif. Hubungi admin untuk bantuan.", 403);
  }

  const initialOrder = await prisma.order.findUnique({
    where: { invoiceNumber: invoice },
    select: { id: true, userId: true },
  });

  if (!initialOrder) {
    return jsonError("Pesanan tidak ditemukan.", 404);
  }
  if (initialOrder.userId !== student.id) {
    return jsonError("Kamu tidak memiliki akses ke pesanan ini.", 403);
  }

  try {
    const updatedOrder = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "order" WHERE id = ${initialOrder.id} FOR UPDATE
      `;

      const current = await tx.order.findUnique({
        where: { id: initialOrder.id },
        select: {
          id: true,
          invoiceNumber: true,
          userId: true,
          status: true,
          timelineLogs: true,
        },
      });

      if (!current) {
        throw new CancelOrderError("Pesanan tidak ditemukan.", 404);
      }
      if (current.userId !== student.id) {
        throw new CancelOrderError(
          "Kamu tidak memiliki akses ke pesanan ini.",
          403,
        );
      }
      if (!CANCELLABLE_STATUSES.has(current.status)) {
        const statusLabel = getOrderStatusMeta(current.status).label.toLowerCase();
        throw new CancelOrderError(
          `Pesanan dengan status ${statusLabel} tidak dapat dibatalkan.`,
          400,
        );
      }

      const now = new Date();
      const updated = await tx.order.update({
        where: { id: current.id },
        data: {
          status: "CANCELLED",
          timelineLogs: appendTimelineLog(current.timelineLogs, {
            event: "Dibatalkan oleh pembeli",
            timestamp: now.toISOString(),
            note: "Pesanan dibatalkan sebelum diverifikasi admin.",
          }),
        },
        select: { invoiceNumber: true, status: true },
      });

      await tx.notification.create({
        data: {
          userId: student.id,
          title: "Pesanan dibatalkan",
          message: `Pesanan ${current.invoiceNumber} sudah dibatalkan atas permintaanmu.`,
          link: `/pesanan/${current.invoiceNumber}`,
        },
      });

      return updated;
    });

    return NextResponse.json({
      success: true,
      status: updatedOrder.status,
      invoiceNumber: updatedOrder.invoiceNumber,
    });
  } catch (error) {
    if (error instanceof CancelOrderError) {
      return jsonError(error.message, error.status);
    }
    console.error("Gagal membatalkan pesanan:", error);
    return jsonError(
      "Terjadi kesalahan saat membatalkan pesanan. Silakan coba lagi.",
      500,
    );
  }
}
