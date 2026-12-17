import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiSession } from "@/app/api/learning/_lib/auth";
import {
  ApiError,
  apiErrorResponse,
  readJsonBody,
} from "@/app/api/learning/_lib/errors";

const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter")
    .max(100, "Nama maksimal 100 karakter")
    .optional(),
  phone: z
    .string()
    .trim()
    .max(25, "Nomor WhatsApp maksimal 25 karakter")
    .regex(
      /^[0-9+\-\s()]*$/,
      "Nomor WhatsApp hanya boleh berisi angka, spasi, tanda hubung, dan tanda plus",
    )
    .optional(),
  city: z
    .string()
    .trim()
    .max(60, "Nama kota maksimal 60 karakter")
    .optional(),
  prefWeeklySummary: z.boolean().optional(),
  prefPromo: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requireApiSession();
    const profile = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        city: true,
        image: true,
        prefWeeklySummary: true,
        prefPromo: true,
      },
    });

    if (!profile) {
      throw new ApiError("Akun tidak ditemukan", 404);
    }

    return NextResponse.json({ user: profile });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireApiSession();
    const body = await readJsonBody(request);
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Data profil tidak valid",
        },
        { status: 400 },
      );
    }

    const data: {
      name?: string;
      phone?: string | null;
      city?: string | null;
      prefWeeklySummary?: boolean;
      prefPromo?: boolean;
    } = {};

    if (parsed.data.name !== undefined) {
      data.name = parsed.data.name;
    }
    if (parsed.data.phone !== undefined) {
      data.phone = parsed.data.phone.length > 0 ? parsed.data.phone : null;
    }
    if (parsed.data.city !== undefined) {
      data.city = parsed.data.city.length > 0 ? parsed.data.city : null;
    }
    if (parsed.data.prefWeeklySummary !== undefined) {
      data.prefWeeklySummary = parsed.data.prefWeeklySummary;
    }
    if (parsed.data.prefPromo !== undefined) {
      data.prefPromo = parsed.data.prefPromo;
    }

    if (Object.keys(data).length === 0) {
      throw new ApiError("Tidak ada perubahan yang dikirim", 400);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        city: true,
        prefWeeklySummary: true,
        prefPromo: true,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
