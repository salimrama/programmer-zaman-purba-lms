import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "../_lib/auth";
import { apiErrorResponse, readJsonBody } from "../_lib/errors";
import { completeMaterial } from "../_lib/learning";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const completeSchema = z.object({
  materialId: z.string().min(1, "Materi wajib dipilih"),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiSession();
    const rate = checkRateLimit({
      key: `learning-progress:${user.id}:${getClientIp(request)}`,
      limit: 120,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const body = await readJsonBody(request);
    const parsed = completeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Data permintaan tidak valid",
        },
        { status: 400 },
      );
    }

    const result = await completeMaterial(user.id, parsed.data.materialId);
    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
