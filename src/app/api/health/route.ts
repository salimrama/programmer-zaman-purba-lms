import { io } from "next/cache";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  await io();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok", database: "ok" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      "[health] Pemeriksaan koneksi database gagal:",
      error instanceof Error ? error.message : "kesalahan tidak diketahui",
    );
    return NextResponse.json(
      { status: "error", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
