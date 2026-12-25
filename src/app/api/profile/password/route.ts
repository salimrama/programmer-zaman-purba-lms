import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { requireApiSession } from "@/app/api/learning/_lib/auth";
import {
  ApiError,
  apiErrorResponse,
  readJsonBody,
} from "@/app/api/learning/_lib/errors";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
  newPassword: z
    .string()
    .min(8, "Kata sandi baru minimal 8 karakter")
    .max(128, "Kata sandi baru maksimal 128 karakter")
    .refine((value) => /[A-Za-z]/.test(value), {
      message: "Kata sandi baru harus memuat huruf",
    })
    .refine((value) => /\d/.test(value), {
      message: "Kata sandi baru harus memuat angka",
    }),
});

function extractAuthErrorMessage(error: unknown) {
  if (error && typeof error === "object") {
    const candidate = error as {
      body?: { message?: string };
      message?: string;
    };
    return candidate.body?.message ?? candidate.message ?? "";
  }
  return "";
}

export async function POST(request: Request) {
  try {
    const rate = checkRateLimit({
      key: `profile-password:${getClientIp(request)}`,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    await requireApiSession();
    const body = await readJsonBody(request);
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Data kata sandi tidak valid",
        },
        { status: 400 },
      );
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      throw new ApiError(
        "Kata sandi baru harus berbeda dari kata sandi saat ini",
        400,
      );
    }

    try {
      await auth.api.changePassword({
        headers: await headers(),
        body: {
          currentPassword: parsed.data.currentPassword,
          newPassword: parsed.data.newPassword,
          revokeOtherSessions: true,
        },
      });
    } catch (error) {
      const rawMessage = extractAuthErrorMessage(error);
      const lowerMessage = rawMessage.toLowerCase();

      if (lowerMessage.includes("invalid password")) {
        throw new ApiError("Kata sandi saat ini tidak sesuai", 400);
      }
      if (
        lowerMessage.includes("password too short") ||
        lowerMessage.includes("too short")
      ) {
        throw new ApiError(
          "Kata sandi baru minimal 8 karakter",
          400,
        );
      }
      if (lowerMessage.includes("credential account")) {
        throw new ApiError(
          "Akun ini belum memiliki kata sandi yang dapat diubah",
          400,
        );
      }
      if (
        lowerMessage.includes("same password") ||
        lowerMessage.includes("same as")
      ) {
        throw new ApiError(
          "Kata sandi baru harus berbeda dari kata sandi saat ini",
          400,
        );
      }

      console.error("Gagal mengubah kata sandi:", error);
      throw new ApiError(
        "Gagal mengubah kata sandi. Coba lagi beberapa saat.",
        500,
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
