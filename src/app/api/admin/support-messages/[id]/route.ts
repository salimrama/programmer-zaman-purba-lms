import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { toSupportMessageRow } from "@/app/admin/_lib/support-messages";
import { supportMessageUpdateSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { requireSameOrigin } from "@/lib/security/http";
import { prisma } from "@/lib/db";

const USER_SUMMARY_SELECT = {
  id: true,
  code: true,
  name: true,
  email: true,
} as const;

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

  const parsed = await parseJsonBody(request, supportMessageUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const { isResolved } = parsed.data;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.supportMessage.findUnique({
        where: { id },
        select: {
          id: true,
          senderName: true,
          senderEmail: true,
          category: true,
          isResolved: true,
        },
      });
      if (!existing) {
        throw new AdminActionError("Pesan kontak tidak ditemukan", 404);
      }

      if (existing.isResolved === isResolved) {
        return tx.supportMessage.findUniqueOrThrow({
          where: { id },
          include: { user: { select: USER_SUMMARY_SELECT } },
        });
      }

      const message = await tx.supportMessage.update({
        where: { id },
        data: { isResolved },
        include: { user: { select: USER_SUMMARY_SELECT } },
      });

      await createAuditLog(
        {
          actorId: admin.id,
          action: isResolved
            ? "Menandai pesan kontak selesai"
            : "Membuka kembali pesan kontak",
          target: `${existing.senderName} (${existing.senderEmail})`,
          detail: `Pesan kontak kategori ${existing.category} ${
            isResolved ? "ditandai selesai" : "dibuka kembali"
          }`,
        },
        tx,
      );

      return message;
    });

    return NextResponse.json({
      message: isResolved
        ? "Pesan ditandai selesai."
        : "Pesan dibuka kembali.",
      isResolved: updated.isResolved,
      item: toSupportMessageRow(updated),
    });
  } catch (error) {
    return actionErrorResponse(
      error,
      "Gagal memperbarui status pesan kontak.",
    );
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
  if (admin.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Hanya admin utama yang dapat menghapus pesan kontak." },
      { status: 403 },
    );
  }
  const { id } = await context.params;

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.supportMessage.findUnique({
        where: { id },
        select: {
          id: true,
          senderName: true,
          senderEmail: true,
          category: true,
        },
      });
      if (!existing) {
        throw new AdminActionError("Pesan kontak tidak ditemukan", 404);
      }

      await tx.supportMessage.delete({ where: { id } });

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menghapus pesan kontak",
          target: `${existing.senderName} (${existing.senderEmail})`,
          detail: `Pesan kontak kategori ${existing.category} dihapus permanen`,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: "Pesan kontak berhasil dihapus permanen.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menghapus pesan kontak.");
  }
}
