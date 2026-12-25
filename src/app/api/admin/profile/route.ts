import { NextResponse } from "next/server";
import { verifyPassword } from "better-auth/crypto";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { profileUpdateSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

export async function PATCH(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const rate = checkRateLimit({
    key: `admin-profile-update:${admin.id}:${getClientIp(request)}`,
    limit: 20,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const parsed = await parseJsonBody(request, profileUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  const account = await prisma.account.findFirst({
    where: { userId: admin.id, providerId: "credential" },
    select: { id: true, password: true },
  });
  if (!account?.password) {
    return NextResponse.json(
      { error: "Akun admin tidak memiliki kata sandi kredensial" },
      { status: 400 },
    );
  }

  const valid = await verifyPassword({
    hash: account.password,
    password: data.currentPassword,
  });
  if (!valid) {
    return NextResponse.json(
      { error: "Kata sandi saat ini salah" },
      { status: 400 },
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: admin.id },
        data: {
          name: data.name,
          phone: data.phone ? data.phone : null,
          city: data.city ? data.city : null,
        },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Memperbarui profil admin",
          target: data.name,
          detail: "Data profil admin diperbarui",
        },
        tx,
      );
    });

    return NextResponse.json({
      message: "Profil admin berhasil diperbarui.",
    });
  } catch (error) {
    if (error instanceof AdminActionError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return actionErrorResponse(error, "Gagal memperbarui profil admin.");
  }
}
