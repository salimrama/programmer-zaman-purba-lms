import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { adminSettingsSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";

export async function PATCH(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, adminSettingsSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: admin.id },
        data: {
          prefAdminNewOrder: data.prefAdminNewOrder,
          prefAdminPaymentReceived: data.prefAdminPaymentReceived,
          prefAdminDailySummary: data.prefAdminDailySummary,
        },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Memperbarui pengaturan akun",
          target: admin.name,
          detail: `Preferensi email admin diperbarui (pesanan baru: ${data.prefAdminNewOrder ? "aktif" : "nonaktif"}, pembayaran masuk: ${data.prefAdminPaymentReceived ? "aktif" : "nonaktif"}, ringkasan harian: ${data.prefAdminDailySummary ? "aktif" : "nonaktif"})`,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: "Pengaturan akun berhasil disimpan.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menyimpan pengaturan akun.");
  }
}
