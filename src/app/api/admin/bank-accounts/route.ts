import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { bankAccountSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, bankAccountSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  try {
    const account = await prisma.$transaction(async (tx) => {
      const created = await tx.bankAccount.create({
        data: {
          bankName: data.bankName,
          accountNumber: data.accountNumber,
          accountHolder: data.accountHolder,
          isActive: data.isActive,
        },
        select: { id: true, bankName: true, accountNumber: true },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah rekening",
          target: `${created.bankName} ${created.accountNumber}`,
          detail: `Rekening ${created.bankName} atas nama ${data.accountHolder} ditambahkan`,
        },
        tx,
      );
      return created;
    });

    return NextResponse.json({
      id: account.id,
      message: `Rekening ${account.bankName} ${account.accountNumber} berhasil ditambahkan.`,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menambahkan rekening.");
  }
}
