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
import { generateUniquePackageSlug } from "@/app/admin/_lib/slug";
import { packageSchema } from "@/app/admin/_lib/validation";
import { createAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { generateCode } from "@/lib/sequence";

export async function POST(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }
  const admin = authResult.admin;

  const parsed = await parseJsonBody(request, packageSchema);
  if (!parsed.ok) {
    return parsed.response;
  }
  const data = parsed.data;

  try {
    const created = await prisma.$transaction(async (tx) => {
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

      const code = await generateCode("PKT", { tx });
      const slug = await generateUniquePackageSlug(tx, data.title);
      const bundle = await tx.bundlePackage.create({
        data: {
          code,
          slug,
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
        select: { id: true, code: true, title: true },
      });

      await tx.packageCourse.createMany({
        data: uniqueCourseIds.map((courseId, index) => ({
          packageId: bundle.id,
          courseId,
          order: index + 1,
        })),
      });

      await createAuditLog(
        {
          actorId: admin.id,
          action: "Menambah paket",
          target: bundle.title,
          detail: `Paket ${bundle.code} dibuat dengan ${uniqueCourseIds.length} kelas`,
        },
        tx,
      );

      return bundle;
    });

    return NextResponse.json({
      id: created.id,
      message: `Paket ${created.title} berhasil dibuat.`,
    });
  } catch (error) {
    return actionErrorResponse(error, "Gagal membuat paket.");
  }
}
