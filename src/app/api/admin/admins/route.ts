import { NextResponse } from "next/server";
import { hashPassword } from "better-auth/crypto";
import {
  actionErrorResponse,
  AdminActionError,
  isPrismaUniqueError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireSuperAdminApi } from "@/app/admin/_lib/auth";
import { sendOperationalEmail } from "@/app/admin/_lib/email";
import { adminCreateSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { generateCode } from "@/lib/sequence";

export async function POST(request: Request) {
  const authResult = await requireSuperAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, adminCreateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;
  const email = data.email.toLowerCase();

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Email sudah terdaftar. Gunakan email lain." },
      { status: 409 },
    );
  }

  try {
    const passwordHash = await hashPassword(data.password);
    const created = await prisma.$transaction(async (tx) => {
      const code = await generateCode("ADM", { tx });
      const user = await tx.user.create({
        data: {
          code,
          name: data.name,
          email,
          emailVerified: true,
          phone: data.phone ? data.phone : null,
          role: data.role,
          status: "ACTIVE",
        },
        select: { id: true, code: true, name: true },
      });
      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: passwordHash,
        },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah admin",
          target: user.name,
          detail: `Akun ${data.role === "SUPER_ADMIN" ? "admin utama" : "admin"} ${user.code} dibuat dengan email ${email}`,
        },
        tx,
      );
      return user;
    });

    if (data.sendEmail) {
      await sendOperationalEmail({
        recipient: email,
        subject: "Akun admin Programmer Zaman Purba sudah dibuat",
        title: "Akun admin kamu sudah dibuat",
        template: "admin_invitation",
        paragraphs: [
          `Halo ${created.name}, akun admin kamu di Programmer Zaman Purba sudah dibuat dengan kode ${created.code}.`,
          `Peran akun: ${data.role === "SUPER_ADMIN" ? "Admin utama" : "Admin"}.`,
          "Silakan masuk melalui halaman /admin/masuk menggunakan email ini dan kata sandi yang diberikan oleh admin utama.",
          "Hubungi admin utama bila kamu perlu mengatur ulang kata sandi atau mengubah data akun.",
        ],
      });
    }

    return NextResponse.json({
      id: created.id,
      message: `Admin ${created.name} berhasil ditambahkan dengan kode ${created.code}.`,
    });
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return NextResponse.json(
        { error: "Email sudah terdaftar. Gunakan email lain." },
        { status: 409 },
      );
    }
    if (error instanceof AdminActionError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    return actionErrorResponse(error, "Gagal menambah admin.");
  }
}
