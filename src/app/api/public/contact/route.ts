import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CONTACT_CATEGORIES } from "@/app/(public)/_lib/contact";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";

const contactSchema = z.object({
  senderName: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(100, "Nama maksimal 100 karakter."),
  senderEmail: z
    .string()
    .trim()
    .email("Format email tidak valid.")
    .max(254, "Email terlalu panjang."),
  category: z.enum(CONTACT_CATEGORIES),
  message: z
    .string()
    .trim()
    .min(10, "Pesan minimal 10 karakter.")
    .max(5000, "Pesan maksimal 5000 karakter."),
});

export async function POST(request: Request) {
  const rate = checkRateLimit({
    key: `contact:${getClientIp(request)}`,
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 32 * 1024) {
    return NextResponse.json(
      { error: "Pesan terlalu besar. Maksimal 5000 karakter." },
      { status: 413 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = contactSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Periksa kembali isian form kontak.",
      },
      { status: 400 },
    );
  }

  const session = await auth.api
    .getSession({ headers: await headers() })
    .catch(() => null);
  const userId =
    session?.user && typeof session.user.id === "string"
      ? session.user.id
      : null;

  try {
    await prisma.supportMessage.create({
      data: {
        userId,
        senderName: parsed.data.senderName,
        senderEmail: parsed.data.senderEmail,
        category: parsed.data.category,
        message: parsed.data.message,
        isResolved: false,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Pesan gagal disimpan. Coba lagi beberapa saat." },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
