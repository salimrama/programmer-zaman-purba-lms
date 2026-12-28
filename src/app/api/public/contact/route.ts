import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyContactAdmins } from "@/lib/contact-email";
import { CONTACT_CATEGORIES } from "@/app/(public)/_lib/contact";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/security/rate-limit";
import {
  readJsonBodyLimited,
  requireSameOrigin,
} from "@/lib/security/http";

const CONTACT_REQUEST_MAX_BYTES = 32 * 1024;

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
  const originError = requireSameOrigin(request);
  if (originError) {
    return originError;
  }

  const rate = checkRateLimit({
    key: `contact:${getClientIp(request)}`,
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(rate.retryAfterSeconds);
  }

  const body = await readJsonBodyLimited(request, CONTACT_REQUEST_MAX_BYTES);
  if (!body.ok) {
    return body.response;
  }

  const parsed = contactSchema.safeParse(body.data);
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

  let userId: string | null = null;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    userId =
      session?.user && typeof session.user.id === "string"
        ? session.user.id
        : null;
  } catch (error) {
    console.error("Gagal membaca sesi pada form kontak:", error);
  }

  let savedMessage: Awaited<ReturnType<typeof prisma.supportMessage.create>>;
  try {
    savedMessage = await prisma.supportMessage.create({
      data: {
        userId,
        senderName: parsed.data.senderName,
        senderEmail: parsed.data.senderEmail,
        category: parsed.data.category,
        message: parsed.data.message,
        isResolved: false,
      },
    });
  } catch (error) {
    console.error(
      `Gagal menyimpan pesan kontak (kategori: ${parsed.data.category}, pengirim: ${userId ?? "tamu"}):`,
      error,
    );
    return NextResponse.json(
      { error: "Pesan gagal disimpan. Coba lagi beberapa saat." },
      { status: 500 },
    );
  }

  void notifyContactAdmins(savedMessage).catch((error) => {
    console.error(
      `Gagal memicu notifikasi email kontak admin untuk pesan ${savedMessage.id}:`,
      error,
    );
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}
