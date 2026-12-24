import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { bankAccountSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { requireSameOrigin } from "@/lib/security/http";
import { prisma } from "@/lib/db";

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

  const parsed = await parseJsonBody(request, bankAccountSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.bankAccount.findUnique({
        where: { id },
        select: { id: true, bankName: true, accountNumber: true, isActive: true },
      });
      if (!existing) {
        throw new AdminActionError("Rekening tidak ditemukan", 404);
      }
      await tx.bankAccount.update({
        where: { id },
        data: {
          bankName: data.bankName,
          accountNumber: data.accountNumber,
          accountHolder: data.accountHolder,
          isActive: data.isActive,
        },
      });
      const statusChanged = existing.isActive !== data.isActive;
      const action = statusChanged
        ? data.isActive
          ? "Mengaktifkan rekening"
          : "Menonaktifkan rekening"
        : "Memperbarui rekening";
      const detail = statusChanged
        ? `Rekening ${data.bankName} ${data.accountNumber} ${data.isActive ? "diaktifkan" : "dinonaktifkan"}`
        : `Data rekening ${data.bankName} ${data.accountNumber} diperbarui`;
      await createAuditLog(
        {
          actorId: admin.id,
          action,
          target: `${data.bankName} ${data.accountNumber}`,
          detail,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: `Rekening ${data.bankName} berhasil diperbarui.`,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal memperbarui rekening.");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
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
  const { id } = await context.params;

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.bankAccount.findUnique({
        where: { id },
        select: {
          id: true,
          bankName: true,
          accountNumber: true,
          _count: { select: { orders: true } },
        },
      });
      if (!existing) {
        throw new AdminActionError("Rekening tidak ditemukan", 404);
      }
      if (existing._count.orders > 0) {
        throw new AdminActionError(
          "Rekening sudah dipakai pada riwayat pesanan. Nonaktifkan saja agar data transaksi tetap utuh.",
          409,
        );
      }
      await tx.bankAccount.delete({ where: { id } });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menghapus rekening",
          target: `${existing.bankName} ${existing.accountNumber}`,
          detail: "Rekening yang belum dipakai transaksi dihapus permanen",
        },
        tx,
      );
    });

    return NextResponse.json({
      message: "Rekening berhasil dihapus permanen.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menghapus rekening.");
  }
}
