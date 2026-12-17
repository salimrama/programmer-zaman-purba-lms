import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiSession } from "@/app/api/learning/_lib/auth";
import {
  ApiError,
  apiErrorResponse,
  readJsonBody,
} from "@/app/api/learning/_lib/errors";

const markReadSchema = z.object({
  id: z.string().min(1, "Notifikasi tidak valid").optional(),
  all: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiSession();
    const body = await readJsonBody(request);
    const parsed = markReadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Data notifikasi tidak valid",
        },
        { status: 400 },
      );
    }

    if (!parsed.data.all && !parsed.data.id) {
      throw new ApiError("Pilih notifikasi yang ingin ditandai", 400);
    }

    const result = parsed.data.all
      ? await prisma.notification.updateMany({
          where: {
            userId: user.id,
            isRead: false,
          },
          data: { isRead: true },
        })
      : await prisma.notification.updateMany({
          where: {
            userId: user.id,
            id: parsed.data.id,
            isRead: false,
          },
          data: { isRead: true },
        });

    return NextResponse.json({
      success: true,
      updated: result.count,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
