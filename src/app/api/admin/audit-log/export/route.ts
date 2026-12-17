import Papa from "papaparse";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { formatDateInputValue, formatDateTimeId } from "@/app/admin/_lib/format";
import { prisma } from "@/lib/db";
import { sanitizeCsvRows } from "@/lib/security/csv";

export async function GET(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }

  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const actorId = url.searchParams.get("actorId") ?? "all";
  const action = url.searchParams.get("action") ?? "all";

  const where: Prisma.AuditLogWhereInput = {};
  if (q) {
    where.OR = [
      { action: { contains: q, mode: "insensitive" } },
      { target: { contains: q, mode: "insensitive" } },
      { detail: { contains: q, mode: "insensitive" } },
      { actor: { name: { contains: q, mode: "insensitive" } } },
      { actor: { email: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (actorId !== "all") {
    where.actorId = actorId;
  }
  if (action !== "all") {
    where.action = action;
  }

  const logs = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: { actor: { select: { name: true, email: true } } },
  });

  const rows = sanitizeCsvRows(
    logs.map((log) => ({
      Waktu: formatDateTimeId(log.createdAt),
      Admin: log.actor.name,
      "Email Admin": log.actor.email,
      Aksi: log.action,
      Target: log.target,
      Detail: log.detail,
    })),
  );

  const csv = `\uFEFF${Papa.unparse(rows, {
    columns: ["Waktu", "Admin", "Email Admin", "Aksi", "Target", "Detail"],
  })}`;
  const fileDate = formatDateInputValue(new Date()).replaceAll("-", "");

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-log-${fileDate}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
