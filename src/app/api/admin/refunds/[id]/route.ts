import { NextResponse } from "next/server";
import { appendTimeline } from "@/app/admin/_lib/format";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { refundProcessSchema } from "@/app/admin/_lib/validation";
import { sendOperationalEmail } from "@/app/admin/_lib/email";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { createNotification } from "@/lib/notify";
import { resolveOrderCourseIds } from "@/lib/payment/order-courses";
import { formatRupiah } from "@/lib/utils";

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

  const parsed = await parseJsonBody(request, refundProcessSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const { action, approvedPercent, adminNote } = parsed.data;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const refundLookup = await tx.refundRequest.findUnique({
        where: { id },
        select: { orderId: true },
      });
      if (!refundLookup) {
        throw new AdminActionError("Pengajuan refund tidak ditemukan", 404);
      }

      await tx.$queryRaw`
        SELECT id FROM "order" WHERE id = ${refundLookup.orderId} FOR UPDATE
      `;
      await tx.$queryRaw`
        SELECT id FROM "refund_request" WHERE id = ${id} FOR UPDATE
      `;

      const refund = await tx.refundRequest.findUnique({
        where: { id },
        include: {
          order: {
            select: {
              id: true,
              invoiceNumber: true,
              totalAmount: true,
              status: true,
              userId: true,
              courseId: true,
              couponId: true,
              timelineLogs: true,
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
              user: { select: { name: true, email: true } },
            },
          },
        },
      });

      if (!refund) {
        throw new AdminActionError("Pengajuan refund tidak ditemukan", 404);
      }

      if (refund.status === "COMPLETED" || refund.status === "REJECTED") {
        throw new AdminActionError(
          "Pengajuan refund ini sudah selesai diproses",
          400,
        );
      }

      if (
        action === "PROCESS" &&
        (refund.status !== "PENDING_REVIEW" ||
          refund.order.status !== "REFUND_REQUESTED")
      ) {
        throw new AdminActionError(
          "Hanya pengajuan refund berstatus menunggu review yang dapat diproses.",
          409,
        );
      }
      if (
        action === "COMPLETE" &&
        (refund.status !== "PROCESSING" ||
          refund.order.status !== "REFUND_PROCESSING")
      ) {
        throw new AdminActionError(
          "Refund harus diproses terlebih dahulu sebelum diselesaikan.",
          409,
        );
      }
      if (
        action === "REJECT" &&
        refund.status !== "PENDING_REVIEW" &&
        refund.status !== "PROCESSING"
      ) {
        throw new AdminActionError(
          "Status refund ini tidak dapat ditolak.",
          409,
        );
      }

      const invoice = refund.order.invoiceNumber;
      const totalAmount = refund.order.totalAmount;
      const now = new Date();

      if (action === "REJECT") {
        if (!adminNote || adminNote.trim().length < 3) {
          throw new AdminActionError(
            "Tuliskan alasan penolakan refund minimal 3 karakter",
            400,
          );
        }
        await tx.refundRequest.update({
          where: { id: refund.id },
          data: {
            status: "REJECTED",
            approvedPercent: null,
            refundedAmount: null,
            adminNote: adminNote.trim(),
            processedAt: now,
            processedById: admin.id,
          },
        });
        await tx.order.update({
          where: { id: refund.order.id },
          data: {
            status: "REFUND_REJECTED",
            timelineLogs: appendTimeline(
              refund.order.timelineLogs,
              "Refund ditolak",
              adminNote.trim(),
            ),
          },
        });
        await createNotification(
          {
            userId: refund.order.userId,
            title: "Pengajuan refund ditolak",
            message: `Pengajuan refund pesanan ${invoice} ditolak. Catatan admin: ${adminNote.trim()}`,
            link: `/pesanan/${invoice}`,
          },
          tx,
        );
        await createAuditLog(
          {
            actorId: admin.id,
            action: "Menolak refund",
            target: invoice,
            detail: `Refund ditolak: ${adminNote.trim()}`,
          },
          tx,
        );
        return { invoice, status: "REJECTED" as const };
      }

      const finalPercent =
        approvedPercent ??
        refund.approvedPercent ??
        refund.recommendedPercent;

      if (
        !Number.isInteger(finalPercent) ||
        finalPercent < 0 ||
        finalPercent > 100
      ) {
        throw new AdminActionError(
          "Persentase pengembalian harus antara 0 sampai 100",
          400,
        );
      }

      const refundedAmount = Math.round((totalAmount * finalPercent) / 100);
      const noteText = adminNote?.trim() ? adminNote.trim() : refund.adminNote;

      if (action === "PROCESS") {
        await tx.refundRequest.update({
          where: { id: refund.id },
          data: {
            status: "PROCESSING",
            approvedPercent: finalPercent,
            refundedAmount,
            adminNote: noteText ?? null,
            processedById: admin.id,
          },
        });
        await tx.order.update({
          where: { id: refund.order.id },
          data: {
            status: "REFUND_PROCESSING",
            timelineLogs: appendTimeline(
              refund.order.timelineLogs,
              "Refund diproses",
              `Persentase pengembalian ${finalPercent}% (${formatRupiah(refundedAmount)})`,
            ),
          },
        });
        await createNotification(
          {
            userId: refund.order.userId,
            title: "Refund sedang diproses",
            message: `Pengajuan refund pesanan ${invoice} sedang diproses. Persentase pengembalian ${finalPercent}%.`,
            link: `/pesanan/${invoice}`,
          },
          tx,
        );
        await createAuditLog(
          {
            actorId: admin.id,
            action: "Memproses refund",
            target: invoice,
            detail: `Refund diproses dengan persentase ${finalPercent}% (${formatRupiah(refundedAmount)})`,
          },
          tx,
        );
        return { invoice, status: "PROCESSING" as const, refundedAmount, finalPercent };
      }

      await tx.$queryRaw`
        SELECT id FROM "user" WHERE id = ${refund.order.userId} FOR UPDATE
      `;

      const snapshotCourseIds = resolveOrderCourseIds(refund.order);
      const enrollmentsToRevoke = await tx.enrollment.findMany({
        where: {
          userId: refund.order.userId,
          OR: [
            { orderId: refund.order.id },
            ...(snapshotCourseIds.length > 0
              ? [
                  {
                    orderId: null,
                    courseId: { in: snapshotCourseIds },
                  },
                ]
              : []),
          ],
        },
        select: { id: true, courseId: true },
      });

      if (enrollmentsToRevoke.length > 0) {
        await tx.enrollment.updateMany({
          where: {
            id: { in: enrollmentsToRevoke.map((enrollment) => enrollment.id) },
          },
          data: { status: "REVOKED" },
        });
      }

      const revokedCourseIds = Array.from(
        new Set(enrollmentsToRevoke.map((enrollment) => enrollment.courseId)),
      );
      if (revokedCourseIds.length > 0) {
        await tx.certificate.updateMany({
          where: {
            userId: refund.order.userId,
            courseId: { in: revokedCourseIds },
          },
          data: { revokedAt: now, activeKey: null },
        });
      }

      if (refund.order.couponId) {
        await tx.coupon.updateMany({
          where: {
            id: refund.order.couponId,
            usedCount: { gt: 0 },
          },
          data: { usedCount: { decrement: 1 } },
        });
      }

      await tx.refundRequest.update({
        where: { id: refund.id },
        data: {
          status: "COMPLETED",
          approvedPercent: finalPercent,
          refundedAmount,
          adminNote: noteText ?? null,
          processedAt: now,
          processedById: admin.id,
        },
      });

      await tx.order.update({
        where: { id: refund.order.id },
        data: {
          status: "REFUNDED",
          timelineLogs: appendTimeline(
            refund.order.timelineLogs,
            "Refund selesai",
            `Dana dikembalikan ${finalPercent}% (${formatRupiah(refundedAmount)})`,
          ),
        },
      });

      await createNotification(
        {
          userId: refund.order.userId,
          title: "Refund selesai",
          message: `Refund pesanan ${invoice} telah selesai. Dana yang dikembalikan ${formatRupiah(refundedAmount)} (${finalPercent}%) dan akses kelas telah dicabut.`,
          link: `/pesanan/${invoice}`,
        },
        tx,
      );

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menyelesaikan refund",
          target: invoice,
          detail: `Refund selesai dengan pengembalian ${finalPercent}% (${formatRupiah(refundedAmount)}) dan akses kelas dicabut`,
        },
        tx,
      );

      return {
        invoice,
        status: "COMPLETED" as const,
        refundedAmount,
        finalPercent,
        studentEmail: refund.order.user.email,
        studentName: refund.order.user.name,
      };
    });

    if (result.status === "COMPLETED") {
      await sendOperationalEmail({
        recipient: result.studentEmail,
        subject: `Refund pesanan ${result.invoice} selesai`,
        title: "Refund kamu sudah selesai",
        template: "refund_processed",
        paragraphs: [
          `Halo ${result.studentName}, refund untuk pesanan ${result.invoice} sudah selesai diproses.`,
          `Nominal yang dikembalikan sebesar ${formatRupiah(result.refundedAmount)} (${result.finalPercent}% dari total pembayaran).`,
          "Akses kelas untuk pesanan ini sudah dicabut. Hubungi admin bila kamu membutuhkan bantuan lain.",
        ],
      });
    }

    const message =
      result.status === "PROCESSING"
        ? `Refund ${result.invoice} masuk tahap diproses.`
        : result.status === "COMPLETED"
          ? `Refund ${result.invoice} selesai dan akses kelas telah dicabut.`
          : `Pengajuan refund ${result.invoice} ditolak.`;

    return NextResponse.json({ message });
  } catch (error) {
    return actionErrorResponse(
      error,
      "Gagal memproses pengajuan refund. Coba lagi beberapa saat.",
    );
  }
}
