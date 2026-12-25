import { NextResponse } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import {
  AdminActionError,
  actionErrorResponse,
  parseJsonBody,
} from "@/app/admin/_lib/api";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import {
  calculatePackageFinalPrice,
  effectiveCoursePrice,
} from "@/app/admin/_lib/format";
import { packageSchema } from "@/app/admin/_lib/validation";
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

  const parsed = await parseJsonBody(request, packageSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.bundlePackage.findUnique({
        where: { id },
        select: { id: true, code: true, title: true },
      });
      if (!existing) {
        throw new AdminActionError("Paket tidak ditemukan", 404);
      }

      const uniqueCourseIds = Array.from(new Set(data.courseIds));
      const courses = await tx.course.findMany({
        where: { id: { in: uniqueCourseIds } },
        select: { id: true, price: true, discountPrice: true, status: true },
      });
      if (courses.length !== uniqueCourseIds.length) {
        throw new AdminActionError(
          "Ada kelas yang dipilih tidak ditemukan",
          400,
        );
      }
      if (
        data.status === "PUBLISHED" &&
        courses.some((course) => course.status !== "PUBLISHED")
      ) {
        throw new AdminActionError(
          "Paket hanya dapat diterbitkan jika semua kelas di dalamnya berstatus Terbit",
          400,
        );
      }
      const normalPrice = courses.reduce(
        (sum, course) => sum + effectiveCoursePrice(course),
        0,
      );
      if (
        data.pricingMode === "DISCOUNT_PERCENT" &&
        (data.priceValue < 1 || data.priceValue > 100)
      ) {
        throw new AdminActionError("Diskon persen harus 1 sampai 100", 400);
      }
      if (
        data.pricingMode === "DISCOUNT_NOMINAL" &&
        (data.priceValue < 1 || data.priceValue > normalPrice)
      ) {
        throw new AdminActionError(
          "Potongan nominal harus antara 1 dan total harga normal kelas",
          400,
        );
      }
      if (data.pricingMode === "FIXED" && data.priceValue < 1) {
        throw new AdminActionError("Harga paket minimal Rp1", 400);
      }
      const finalPrice = calculatePackageFinalPrice(
        data.pricingMode,
        data.priceValue,
        normalPrice,
      );

      await tx.bundlePackage.update({
        where: { id },
        data: {
          title: data.title,
          tagline: data.tagline,
          description: data.description,
          isFeatured: data.isFeatured,
          pricingMode: data.pricingMode,
          priceValue: data.priceValue,
          finalPrice,
          cardTheme: data.cardTheme,
          status: data.status,
          requirements: data.requirements as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.packageCourse.deleteMany({ where: { packageId: id } });
      await tx.packageCourse.createMany({
        data: uniqueCourseIds.map((courseId, index) => ({
          packageId: id,
          courseId,
          order: index + 1,
        })),
      });

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Memperbarui paket",
          target: data.title,
          detail: `Paket ${existing.code} diperbarui dengan ${uniqueCourseIds.length} kelas`,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: `Perubahan paket ${data.title} berhasil disimpan.`,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal memperbarui paket.");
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
      await tx.$queryRaw`
        SELECT id FROM "bundle_package" WHERE id = ${id} FOR UPDATE
      `;
      const existing = await tx.bundlePackage.findUnique({
        where: { id },
        select: { id: true, code: true, title: true },
      });
      if (!existing) {
        throw new AdminActionError("Paket tidak ditemukan", 404);
      }
      const orderCount = await tx.order.count({ where: { packageId: id } });
      if (orderCount > 0) {
        throw new AdminActionError(
          "Paket tidak dapat dihapus karena sudah dipakai pada pesanan. Ubah status paket menjadi Draft untuk menyembunyikannya.",
          409,
        );
      }
      await tx.bundlePackage.delete({ where: { id } });
      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menghapus paket",
          target: existing.title,
          detail: `Paket ${existing.code} dihapus permanen`,
        },
        tx,
      );
    });

    return NextResponse.json({
      message: "Paket berhasil dihapus permanen.",
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal menghapus paket.");
  }
}
