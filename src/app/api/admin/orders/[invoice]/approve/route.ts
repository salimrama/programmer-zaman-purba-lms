import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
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
import { checkProductAccess } from "@/lib/payment/access";
import { resolveOrderCourses } from "@/lib/payment/order-courses";
import { findOrderConflict } from "@/lib/order-conflicts";
import { requireSameOrigin } from "@/lib/security/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ invoice: string }> },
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
  const { invoice } = await context.params;

  try {
    const order = await prisma.$transaction(
      async (tx) => {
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

        const courseIds = Array.from(
          new Set(
            resolveOrderCourses(current).map((course) => course.courseId),
          ),
        );

        if (courseIds.length === 0) {
          throw new AdminActionError(
            "Produk pesanan tidak ditemukan atau paket belum memiliki kelas",
            400,
          );
        }

        await tx.$queryRaw`
          SELECT id FROM "user" WHERE id = ${current.userId} FOR UPDATE
        `;

        const now = new Date();
        const productLabel =
          current.course?.title ??
          current.package?.title ??
          "kelas yang dibeli";
        const productType: "course" | "package" = current.packageId
          ? "package"
          : "course";
        const productId =
          current.packageId ?? current.courseId ?? courseIds[0] ?? "";
        const target = {
          productType,
          productId,
          slug:
            (productType === "package"
              ? current.package?.slug
              : current.course?.slug) ?? "",
          title: productLabel,
          courseIds,
        };

        const access = await checkProductAccess(current.userId, target, tx, now, {
          excludeOrderId: current.id,
        });
        if (access.owned) {
          throw new AdminActionError(
            `Siswa sudah memiliki akses aktif untuk ${productLabel}. Pesanan ini tidak dapat disetujui agar tidak terjadi akses ganda.`,
            409,
          );
        }
        if (access.pendingOrder) {
          throw new AdminActionError(
            `Siswa masih memiliki pesanan ${access.pendingOrder.invoiceNumber} (${access.pendingOrder.statusLabel.toLowerCase()}) untuk produk ini. Selesaikan atau tolak pesanan tersebut sebelum menyetujui pesanan ini.`,
            409,
          );
        }

        const conflict = await findOrderConflict(
          current.userId,
          target,
          tx,
          now,
          { excludeOrderId: current.id },
        );
        if (conflict) {
          throw new AdminActionError(
            `Pesanan tidak dapat disetujui: ${conflict.message}`,
            409,
          );
        }

        const existingEnrollments = await tx.enrollment.findMany({
          where: {
            userId: current.userId,
            courseId: { in: courseIds },
          },
          select: { id: true, courseId: true, status: true, orderId: true },
        });
        const existingByCourseId = new Map(
          existingEnrollments.map((enrollment) => [
            enrollment.courseId,
            enrollment,
          ]),
        );
        const enrollmentsToCreate: Prisma.EnrollmentCreateManyInput[] = [];
        const enrollmentIdsToActivate: string[] = [];

        for (const courseId of courseIds) {
          const existingEnrollment = existingByCourseId.get(courseId);
          if (!existingEnrollment) {
            enrollmentsToCreate.push({
              userId: current.userId,
              courseId,
              orderId: current.id,
              status: "ACTIVE",
            });
            continue;
          }
          const keepPreviousOrder =
            existingEnrollment.status === "ACTIVE" &&
            Boolean(existingEnrollment.orderId);
          if (!keepPreviousOrder) {
            enrollmentIdsToActivate.push(existingEnrollment.id);
          }
        }

        if (enrollmentsToCreate.length > 0) {
          await tx.enrollment.createMany({ data: enrollmentsToCreate });
        }
        if (enrollmentIdsToActivate.length > 0) {
          await tx.enrollment.updateMany({
            where: { id: { in: enrollmentIdsToActivate } },
            data: { status: "ACTIVE", orderId: current.id },
          });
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
      },
      { timeout: 15_000 },
    );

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
