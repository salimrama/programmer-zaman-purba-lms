import { NextResponse } from "next/server";
import { appendTimeline } from "@/app/admin/_lib/format";
import {
  actionErrorResponse,
  AdminActionError,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { createNotification } from "@/lib/notify";
import { sendTemplateEmail } from "@/lib/mailer";

export async function POST(
  _request: Request,
  context: { params: Promise<{ invoice: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { invoice } = await context.params;

  try {
    const order = await prisma.$transaction(async (tx) => {
      const lockedOrder = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "order" WHERE "invoiceNumber" = ${invoice} FOR UPDATE
      `;
      if (lockedOrder.length === 0) {
        throw new AdminActionError("Pesanan tidak ditemukan", 404);
      }

      const current = await tx.order.findUnique({
        where: { invoiceNumber: invoice },
        include: {
          user: { select: { id: true, name: true, email: true } },
          course: { select: { id: true, title: true } },
          package: {
            select: {
              id: true,
              title: true,
              packageCourses: { select: { courseId: true } },
            },
          },
          coupon: { select: { id: true } },
        },
      });

      if (!current) {
        throw new AdminActionError("Pesanan tidak ditemukan", 404);
      }
      if (current.status !== "PENDING_VERIFICATION") {
        throw new AdminActionError(
          "Pesanan ini tidak sedang menunggu verifikasi pembayaran",
          400,
        );
      }

      const courseIds = current.courseId
        ? [current.courseId]
        : current.package?.packageCourses.map((item) => item.courseId) ?? [];

      if (courseIds.length === 0) {
        throw new AdminActionError(
          "Produk pesanan tidak ditemukan atau paket belum memiliki kelas",
          400,
        );
      }

      const now = new Date();
      for (const courseId of courseIds) {
        const existingEnrollment = await tx.enrollment.findUnique({
          where: {
            userId_courseId: { userId: current.userId, courseId },
          },
          select: { id: true, status: true, orderId: true },
        });
        if (!existingEnrollment) {
          await tx.enrollment.create({
            data: {
              userId: current.userId,
              courseId,
              orderId: current.id,
              status: "ACTIVE",
            },
          });
        } else {
          const keepPreviousOrder =
            existingEnrollment.status === "ACTIVE" &&
            Boolean(existingEnrollment.orderId);
          await tx.enrollment.update({
            where: { id: existingEnrollment.id },
            data: {
              status: "ACTIVE",
              ...(keepPreviousOrder ? {} : { orderId: current.id }),
            },
          });
        }
      }

      if (current.couponId) {
        const lockedCoupons = await tx.$queryRaw<
          Array<{ id: string; usedCount: number; maxUsage: number }>
        >`
          SELECT id, "usedCount", "maxUsage" FROM "coupon"
          WHERE id = ${current.couponId} FOR UPDATE
        `;
        const coupon = lockedCoupons[0];
        if (!coupon || coupon.usedCount >= coupon.maxUsage) {
          throw new AdminActionError(
            "Kuota kupon untuk pesanan ini sudah habis. Tolak pesanan atau minta siswa membuat pesanan baru tanpa kupon.",
            409,
          );
        }
        await tx.coupon.update({
          where: { id: current.couponId },
          data: { usedCount: { increment: 1 } },
        });
      }

      const productLabel =
        current.course?.title ??
        current.package?.title ??
        "kelas yang dibeli";

      await tx.order.update({
        where: { id: current.id },
        data: {
          status: "APPROVED",
          verifiedAt: now,
          verifiedById: admin.id,
          rejectionReason: null,
          timelineLogs: appendTimeline(
            current.timelineLogs,
            "Pembayaran disetujui",
            "Akses kelas telah diaktifkan",
          ),
        },
      });

      await createNotification(
        {
          userId: current.userId,
          title: "Pembayaran disetujui",
          message: `Pembayaran pesanan ${current.invoiceNumber} telah disetujui. Akses ${productLabel} sudah aktif.`,
          link: "/kelas-saya",
        },
        tx,
      );

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menyetujui pesanan",
          target: current.invoiceNumber,
          detail: `Pembayaran diverifikasi dan akses ${productLabel} diaktifkan`,
        },
        tx,
      );

      return {
        invoiceNumber: current.invoiceNumber,
        studentName: current.user.name,
        studentEmail: current.user.email,
        productLabel,
      };
    });

    try {
      await sendTemplateEmail("access_granted", order.studentEmail, {
        studentName: order.studentName,
        invoiceNumber: order.invoiceNumber,
        courseTitle: order.productLabel,
      });
    } catch (error) {
      console.error("Gagal mengirim email akses kelas:", error);
    }

    return NextResponse.json({
      message: `Pembayaran ${order.invoiceNumber} disetujui dan akses kelas aktif.`,
    });
  } catch (error) {
    return actionErrorResponse(
      error,
      "Gagal menyetujui pembayaran. Coba lagi beberapa saat.",
    );
  }
}
