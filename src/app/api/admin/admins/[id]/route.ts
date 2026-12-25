import { headers } from "next/headers";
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
import { adminUpdateSchema } from "@/app/admin/_lib/validation";
import { auth } from "@/lib/auth";
import { createAuditLog } from "@/lib/audit";
import { requireSameOrigin } from "@/lib/security/http";
import { prisma } from "@/lib/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const authResult = await requireSuperAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const actingAdmin = authResult.admin;
  const { id } = await context.params;

  const parsed = await parseJsonBody(request, adminUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;
  const email = data.email.toLowerCase();

  if (
    id === actingAdmin.id &&
    (data.role !== actingAdmin.role || data.status !== "ACTIVE")
  ) {
    return NextResponse.json(
      {
        error:
          "Kamu tidak dapat menurunkan peran atau menonaktifkan akun sendiri",
      },
      { status: 400 },
    );
  }

  const existing = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
    },
  });
  if (
    !existing ||
    (existing.role !== "ADMIN" && existing.role !== "SUPER_ADMIN")
  ) {
    return NextResponse.json(
      { error: "Admin tidak ditemukan" },
      { status: 404 },
    );
  }

  const emailOwner = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (emailOwner && emailOwner.id !== id) {
    return NextResponse.json(
      { error: "Email sudah dipakai akun lain." },
      { status: 409 },
    );
  }

  try {
    const newPasswordHash = data.password
      ? await hashPassword(data.password)
      : null;
    let currentSessionId: string | null = null;
    let currentSessionLookupFailed = false;
    if (newPasswordHash && id === actingAdmin.id) {
      try {
        const currentSession = await auth.api.getSession({
          headers: await headers(),
        });
        currentSessionId = currentSession?.session?.id ?? null;
      } catch (error) {
        currentSessionLookupFailed = true;
        console.error(
          "Gagal membaca sesi admin aktif untuk pencabutan sesi:",
          error,
        );
      }
    }
    let sessionRevocationNote = "";

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "user" WHERE role = 'SUPER_ADMIN' FOR UPDATE
      `;
      const currentTarget = await tx.user.findUnique({
        where: { id },
        select: { role: true, status: true },
      });
      if (!currentTarget) {
        throw new AdminActionError("Admin tidak ditemukan", 404);
      }
      if (
        currentTarget.role === "SUPER_ADMIN" &&
        (data.role !== "SUPER_ADMIN" || data.status !== "ACTIVE")
      ) {
        const otherActiveSuperAdmins = await tx.user.count({
          where: {
            role: "SUPER_ADMIN",
            status: "ACTIVE",
            id: { not: id },
          },
        });
        if (otherActiveSuperAdmins === 0) {
          throw new AdminActionError(
            "Minimal harus ada satu admin utama aktif",
            400,
          );
        }
      }

      const isActive = data.status === "ACTIVE";
      await tx.user.update({
        where: { id },
        data: {
          name: data.name,
          email,
          phone: data.phone ? data.phone : null,
          role: data.role,
          status: data.status,
          banned: !isActive,
          banReason: isActive ? null : `Akun ${data.status.toLowerCase()} oleh admin`,
          banExpires: null,
        },
      });

      if (newPasswordHash) {
        const account = await tx.account.findFirst({
          where: { userId: id, providerId: "credential" },
          select: { id: true },
        });
        if (account) {
          await tx.account.update({
            where: { id: account.id },
            data: { password: newPasswordHash },
          });
        } else {
          await tx.account.create({
            data: {
              userId: id,
              accountId: id,
              providerId: "credential",
              password: newPasswordHash,
            },
          });
        }
      }

      const requiresSessionRevocation =
        data.status !== "ACTIVE" ||
        Boolean(newPasswordHash) ||
        data.role !== existing.role;
      if (requiresSessionRevocation) {
        if (id === actingAdmin.id) {
          if (newPasswordHash) {
            if (currentSessionId) {
              await tx.session.deleteMany({
                where: {
                  userId: id,
                  id: { not: currentSessionId },
                },
              });
              sessionRevocationNote =
                "Sesi lain milik admin ini diputus setelah perubahan kata sandi.";
            } else {
              const deletedSessions = await tx.session.deleteMany({
                where: { userId: id },
              });
              sessionRevocationNote = currentSessionLookupFailed
                ? `Sesi aktif tidak dapat diperiksa; seluruh ${deletedSessions.count} sesi admin diputus.`
                : `Seluruh ${deletedSessions.count} sesi admin diputus.`;
              console.warn(
                `[admin] Sesi aktif admin ${id} tidak dapat diidentifikasi saat perubahan kata sandi; seluruh sesi diputus.`,
              );
            }
          }
        } else {
          await tx.session.deleteMany({ where: { userId: id } });
        }
      }

      const statusChanged = existing.status !== data.status;
      const action = statusChanged
        ? data.status === "ACTIVE"
          ? "Mengaktifkan admin"
          : "Menonaktifkan admin"
        : "Memperbarui admin";
      const baseDetail = statusChanged
        ? `Status akun ${data.name} menjadi ${data.status === "ACTIVE" ? "aktif" : "nonaktif"}`
        : `Data admin ${data.name} diperbarui (${data.role === "SUPER_ADMIN" ? "admin utama" : "admin"})`;
      const detail = sessionRevocationNote
        ? `${baseDetail}. ${sessionRevocationNote}`
        : baseDetail;

      await createAuditLog(
        {
          actorId: actingAdmin.id,
          action,
          target: data.name,
          detail,
        },
        tx,
      );
    });

    if (data.sendEmail) {
      await sendOperationalEmail({
        recipient: email,
        subject: "Data akun admin kamu diperbarui",
        title: "Data akun admin diperbarui",
        template: "admin_account_updated",
        paragraphs: [
          `Halo ${data.name}, data akun admin kamu di Programmer Zaman Purba sudah diperbarui oleh admin utama.`,
          `Peran saat ini: ${data.role === "SUPER_ADMIN" ? "Admin utama" : "Admin"}. Status akun: ${data.status === "ACTIVE" ? "Aktif" : "Nonaktif"}.`,
          newPasswordHash
            ? "Kata sandi akun kamu juga sudah diperbarui. Gunakan kata sandi baru untuk masuk berikutnya."
            : "Hubungi admin utama bila ada data yang perlu disesuaikan.",
        ],
      });
    }

    return NextResponse.json({
      message: `Data admin ${data.name} berhasil diperbarui.`,
    });
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return NextResponse.json(
        { error: "Email sudah dipakai akun lain." },
        { status: 409 },
      );
    }
    return actionErrorResponse(error, "Gagal memperbarui data admin.");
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

  const authResult = await requireSuperAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const actingAdmin = authResult.admin;
  const { id } = await context.params;

  if (id === actingAdmin.id) {
    return NextResponse.json(
      { error: "Kamu tidak dapat menghapus akun sendiri" },
      { status: 400 },
    );
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, role: true, status: true },
  });
  if (!target || (target.role !== "ADMIN" && target.role !== "SUPER_ADMIN")) {
    return NextResponse.json(
      { error: "Admin tidak ditemukan" },
      { status: 404 },
    );
  }

  if (target.role === "SUPER_ADMIN") {
    const otherActiveSuperAdmins = await prisma.user.count({
      where: {
        role: "SUPER_ADMIN",
        status: "ACTIVE",
        id: { not: target.id },
      },
    });
    if (otherActiveSuperAdmins === 0) {
      return NextResponse.json(
        { error: "Minimal harus ada satu admin utama aktif" },
        { status: 400 },
      );
    }
  }

  const auditCount = await prisma.auditLog.count({
    where: { actorId: target.id },
  });
  if (auditCount > 0) {
    return NextResponse.json(
      {
        error:
          "Admin ini memiliki riwayat audit log. Nonaktifkan akunnya agar jejak audit tetap tersimpan.",
      },
      { status: 409 },
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM "user" WHERE role = 'SUPER_ADMIN' FOR UPDATE
      `;
      const currentTarget = await tx.user.findUnique({
        where: { id },
        select: { role: true, status: true },
      });
      if (!currentTarget) {
        throw new AdminActionError("Admin tidak ditemukan", 404);
      }
      if (currentTarget.role === "SUPER_ADMIN") {
        const otherActiveSuperAdmins = await tx.user.count({
          where: {
            role: "SUPER_ADMIN",
            status: "ACTIVE",
            id: { not: id },
          },
        });
        if (otherActiveSuperAdmins === 0) {
          throw new AdminActionError(
            "Minimal harus ada satu admin utama aktif",
            400,
          );
        }
      }
      await tx.user.delete({ where: { id } });
      await createAuditLog(
        {
          actorId: actingAdmin.id,
          action: "Menghapus admin",
          target: target.name,
          detail: `Akun admin ${target.name} dihapus permanen`,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: "Akun admin berhasil dihapus permanen.",
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2003"
    ) {
      return NextResponse.json(
        {
          error:
            "Admin masih terhubung dengan data transaksi. Nonaktifkan akunnya agar data tetap tersimpan.",
        },
        { status: 409 },
      );
    }
    return actionErrorResponse(error, "Gagal menghapus admin.");
  }
}
