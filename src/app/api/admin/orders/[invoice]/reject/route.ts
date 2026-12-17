import { NextResponse } from "next/server";
import { appendTimeline } from "@/app/admin/_lib/format";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { orderRejectSchema } from "@/app/admin/_lib/validation";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { createNotification } from "@/lib/notify";

export async function POST(
  request: Request,
  context: { params: Promise<{ invoice: string }> },
) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;
  const { invoice } = await context.params;

  const parsed = await parseJsonBody(request, orderRejectSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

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
        select: {
          id: true,
          invoiceNumber: true,
          status: true,
          userId: true,
          timelineLogs: true,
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

      await tx.order.update({
        where: { id: current.id },
        data: {
          status: "REJECTED",
          rejectionReason: parsed.data.reason,
          timelineLogs: appendTimeline(
            current.timelineLogs,
            "Pembayaran ditolak",
            parsed.data.reason,
          ),
        },
      });

      await createNotification(
        {
          userId: current.userId,
          title: "Pembayaran ditolak",
          message: `Pembayaran pesanan ${current.invoiceNumber} ditolak. Alasan: ${parsed.data.reason}. Silakan unggah bukti transfer yang sesuai.`,
          link: `/pesanan/${current.invoiceNumber}`,
        },
        tx,
      );

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menolak pesanan",
          target: current.invoiceNumber,
          detail: `Pembayaran ditolak: ${parsed.data.reason}`,
        },
        tx,
      );

      return current.invoiceNumber;
    });

    return NextResponse.json({
      message: `Pembayaran ${order} ditolak dan siswa sudah diberi notifikasi.`,
    });
  } catch (error) {
    return actionErrorResponse(
      error,
      "Gagal menolak pembayaran. Coba lagi beberapa saat.",
    );
  }
}
