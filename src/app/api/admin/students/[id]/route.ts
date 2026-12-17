import { NextResponse } from "next/server";
import {
  actionErrorResponse,
  AdminActionError,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { studentUpdateSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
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

  const parsed = await parseJsonBody(request, studentUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const student = await tx.user.findUnique({
        where: { id },
        select: { id: true, name: true, role: true, status: true },
      });
      if (!student || student.role !== "STUDENT") {
        throw new AdminActionError("Siswa tidak ditemukan", 404);
      }

      const isActive = data.status === "ACTIVE";
      await tx.user.update({
        where: { id },
        data: {
          name: data.name,
          phone: data.phone ? data.phone : null,
          city: data.city ? data.city : null,
          status: data.status,
          banned: !isActive,
          banReason: isActive ? null : `Akun ${data.status.toLowerCase()} oleh admin`,
          banExpires: null,
        },
      });

      if (!isActive) {
        await tx.session.deleteMany({ where: { userId: id } });
      }

      const statusChanged = student.status !== data.status;
      const action = statusChanged
        ? data.status === "ACTIVE"
          ? "Mengaktifkan siswa"
          : data.status === "SUSPENDED"
            ? "Menangguhkan siswa"
            : "Menonaktifkan siswa"
        : "Memperbarui data siswa";
      const detail = statusChanged
        ? `Status akun ${student.name} menjadi ${data.status === "ACTIVE" ? "aktif" : data.status === "SUSPENDED" ? "ditangguhkan" : "nonaktif"}`
        : `Data profil ${student.name} diperbarui`;

      await createAuditLog(
        {
          actorId: admin.id,
          action,
          target: student.name,
          detail,
        },
        tx,
      );
    });

    return NextResponse.json({
      message:
        data.status === "ACTIVE"
          ? "Akun siswa berhasil diaktifkan."
          : "Status akun siswa berhasil diperbarui.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal memperbarui data siswa.");
  }
}
