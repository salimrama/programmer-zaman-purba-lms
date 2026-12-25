import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiSession } from "../_lib/auth";
import { ApiError, apiErrorResponse, readJsonBody } from "../_lib/errors";
import { issueCertificateIfMissing } from "../_lib/learning";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const claimSchema = z.object({
  courseId: z.string().min(1, "Kelas wajib dipilih"),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiSession();
    const rate = checkRateLimit({
      key: `learning-certificate:${user.id}:${getClientIp(request)}`,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const body = await readJsonBody(request);
    const parsed = claimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Data permintaan tidak valid",
        },
        { status: 400 },
      );
    }

    const course = await prisma.course.findUnique({
      where: { id: parsed.data.courseId },
      select: { id: true },
    });
    if (!course) {
      throw new ApiError("Kelas tidak ditemukan", 404);
    }

    const enrollment = await prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: user.id,
          courseId: course.id,
        },
      },
      select: { id: true, status: true },
    });
    if (!enrollment || enrollment.status !== "ACTIVE") {
      throw new ApiError(
        "Kamu tidak memiliki akses aktif ke kelas ini",
        403,
      );
    }

    const result = await issueCertificateIfMissing(
      user.id,
      course.id,
      enrollment.id,
    );

    return NextResponse.json({
      success: true,
      issued: result.issued,
      certificate: {
        id: result.certificate.id,
        certificateCode: result.certificate.certificateCode,
        pdfPath: result.certificate.pdfPath,
        issuedAt: result.certificate.issuedAt,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
