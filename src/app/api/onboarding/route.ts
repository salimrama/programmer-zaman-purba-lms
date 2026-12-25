import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  readJsonBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";
import {
  ONBOARDING_EXPERIENCE_VALUES,
  ONBOARDING_FOCUS_VALUES,
  ONBOARDING_INTEREST_VALUES,
  ONBOARDING_WEEKLY_VALUES,
} from "@/app/(auth)/onboarding/options";

const UNSURE_INTEREST = "Belum tahu, pilihkan saja untuk saya";

const skipSchema = z.object({
  skipped: z.literal(true),
});

const completeSchema = z.object({
  skipped: z.literal(false).optional(),
  focus: z.enum(ONBOARDING_FOCUS_VALUES),
  experience: z.enum(ONBOARDING_EXPERIENCE_VALUES),
  interests: z
    .array(z.enum(ONBOARDING_INTEREST_VALUES))
    .min(1)
    .max(3)
    .refine(
      (items) => !(items.includes(UNSURE_INTEREST) && items.length > 1),
      "Opsi belum tahu tidak bisa digabung dengan pilihan lain.",
    ),
  weeklyGoal: z.enum(ONBOARDING_WEEKLY_VALUES),
});

const onboardingSchema = z.union([skipSchema, completeSchema]);

interface SessionUserShape {
  id: string;
  role?: string;
  status?: string;
}

export async function POST(request: Request) {
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const bodyResult = await readJsonBodyLimited(request, 64 * 1024);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }
  const payload: unknown = bodyResult.data;

  const parsed = onboardingSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Jawaban onboarding tidak valid.",
        issues: parsed.error.issues.map((issue) => issue.message),
      },
      { status: 400 },
    );
  }

  let session;
  try {
    session = await auth.api.getSession({ headers: await headers() });
  } catch (error) {
    console.error("Gagal memeriksa sesi onboarding:", error);
    return NextResponse.json(
      { error: "Gagal memeriksa sesi. Coba lagi beberapa saat." },
      { status: 500 },
    );
  }
  if (!session?.user) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu." },
      { status: 401 },
    );
  }

  const user = session.user as SessionUserShape;
  let dbUser;
  try {
    dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true, status: true },
    });
  } catch (error) {
    console.error("Gagal memuat akun onboarding:", error);
    return NextResponse.json(
      { error: "Gagal memuat data akun. Coba lagi beberapa saat." },
      { status: 500 },
    );
  }

  if (!dbUser) {
    return NextResponse.json(
      { error: "Akun tidak ditemukan." },
      { status: 404 },
    );
  }

  if (dbUser.role !== "STUDENT") {
    return NextResponse.json(
      { error: "Onboarding hanya tersedia untuk akun siswa." },
      { status: 403 },
    );
  }

  if (dbUser.status !== "ACTIVE") {
    return NextResponse.json(
      { error: "Akun kamu sedang tidak aktif." },
      { status: 403 },
    );
  }

  const completedAt = new Date().toISOString();
  const onboardingData: Prisma.InputJsonValue = parsed.data.skipped
    ? { skipped: true, completedAt }
    : {
        skipped: false,
        focus: parsed.data.focus,
        experience: parsed.data.experience,
        interests: parsed.data.interests,
        weeklyGoal: parsed.data.weeklyGoal,
        completedAt,
      };

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { onboardingData },
    });
  } catch (error) {
    console.error("Gagal menyimpan jawaban onboarding:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan jawaban onboarding. Coba lagi." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
