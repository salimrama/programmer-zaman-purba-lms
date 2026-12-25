import { NextResponse } from "next/server";
import { z } from "zod";
import { validateCouponForProduct } from "@/lib/payment/coupon";
import { jsonError } from "@/lib/payment/http";
import {
  readJsonBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";
import { loadCourseProduct, loadPackageProduct } from "@/lib/payment/products";
import { getRequestStudent } from "@/lib/payment/student";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const validateCouponSchema = z.object({
  code: z
    .string({ error: "Kode kupon wajib diisi." })
    .trim()
    .min(1, "Kode kupon wajib diisi."),
  courseId: z
    .string()
    .trim()
    .min(1, "Produk yang dipilih tidak valid.")
    .optional(),
  packageId: z
    .string()
    .trim()
    .min(1, "Produk yang dipilih tidak valid.")
    .optional(),
  subtotal: z
    .number({ error: "Subtotal tidak valid." })
    .int("Subtotal tidak valid.")
    .nonnegative("Subtotal tidak valid.")
    .optional(),
});

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const rate = checkRateLimit({
    key: `coupon:${getClientIp(request)}`,
    limit: 30,
    windowMs: 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const student = await getRequestStudent(request);
  if (!student) {
    return jsonError("Silakan masuk terlebih dahulu untuk memakai kupon.", 401);
  }
  if (student.status !== "ACTIVE") {
    return jsonError("Akun kamu tidak aktif. Hubungi admin untuk bantuan.", 403);
  }
  if (student.role !== "STUDENT") {
    return jsonError(
      "Hanya akun siswa yang dapat menggunakan kupon.",
      403,
    );
  }

  const bodyResult = await readJsonBodyLimited(request, 16 * 1024);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }
  const body = bodyResult.data;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Data permintaan tidak valid.", 400);
  }

  const parsed = validateCouponSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      parsed.error.issues[0]?.message ?? "Data kupon tidak valid.",
      400,
    );
  }

  const { code, courseId, packageId } = parsed.data;
  if (!courseId && !packageId) {
    return jsonError("Produk yang dipilih tidak valid.", 400);
  }
  if (courseId && packageId) {
    return jsonError("Pilih salah satu produk: kelas atau paket.", 400);
  }

  if (courseId) {
    const product = await loadCourseProduct({ id: courseId });
    if (!product) {
      return jsonError("Kelas tidak ditemukan atau belum terbit.", 404);
    }

    const validation = await validateCouponForProduct({
      code,
      productType: "course",
      productId: product.productId,
      basePrice: product.basePrice,
    });

    if (!validation.valid) {
      return NextResponse.json(
        { valid: false, error: validation.error },
        { status: 400 },
      );
    }

    return NextResponse.json({
      valid: true,
      coupon: validation.coupon,
      discount: validation.discount,
      finalPrice: validation.finalPrice,
      message: validation.message,
    });
  }

  const product = await loadPackageProduct({ id: packageId as string });
  if (!product) {
    return jsonError("Paket tidak ditemukan atau belum terbit.", 404);
  }

  const validation = await validateCouponForProduct({
    code,
    productType: "package",
    productId: product.productId,
    basePrice: product.basePrice,
  });

  if (!validation.valid) {
    return NextResponse.json(
      { valid: false, error: validation.error },
      { status: 400 },
    );
  }

  return NextResponse.json({
    valid: true,
    coupon: validation.coupon,
    discount: validation.discount,
    finalPrice: validation.finalPrice,
    message: validation.message,
  });
}
