import { NextResponse } from "next/server";
import { hashPassword } from "better-auth/crypto";
import {
  actionErrorResponse,
  AdminActionError,
  isPrismaUniqueError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { studentCreateSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { generateCode } from "@/lib/sequence";

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, studentCreateSchema);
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
    const student = await prisma.$transaction(async (tx) => {
      const code = await generateCode("SIS", { tx });
      const created = await tx.user.create({
        data: {
          code,
          name: data.name,
          email,
          emailVerified: true,
          phone: data.phone ? data.phone : null,
          city: data.city ? data.city : null,
          role: "STUDENT",
          status: "ACTIVE",
        },
        select: { id: true, code: true, name: true },
      });
      await tx.account.create({
        data: {
          userId: created.id,
          accountId: created.id,
          providerId: "credential",
          password: passwordHash,
        },
      });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah siswa",
          target: created.name,
          detail: `Akun siswa ${created.code} dibuat dengan email ${email}`,
        },
        tx,
      );
      return created;
    });

    return NextResponse.json({
      id: student.id,
      message: `Siswa ${student.name} berhasil ditambahkan dengan kode ${student.code}.`,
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
    return actionErrorResponse(error, "Gagal menambahkan siswa.");
  }
}
