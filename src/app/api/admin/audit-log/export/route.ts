import Papa from "papaparse";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { formatDateInputValue, formatDateTimeId } from "@/app/admin/_lib/format";
import { prisma } from "@/lib/db";
import { sanitizeCsvRows } from "@/lib/security/csv";

const BATCH_SIZE = 500;
const CSV_COLUMNS = [
  "Waktu",
  "Admin",
  "Email Admin",
  "Aksi",
  "Target",
  "Detail",
];

const auditLogExportSelect = {
  id: true,
  createdAt: true,
  action: true,
  target: true,
  detail: true,
  actor: { select: { name: true, email: true } },
} satisfies Prisma.AuditLogSelect;

type AuditLogExportRow = Prisma.AuditLogGetPayload<{
  select: typeof auditLogExportSelect;
}>;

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

  const encoder = new TextEncoder();
  const headerLine = Papa.unparse({ fields: CSV_COLUMNS, data: [] });
  let headerSent = false;
  let cursorId: string | null = null;
  let finished = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (!headerSent) {
          headerSent = true;
          controller.enqueue(encoder.encode(`\uFEFF${headerLine}`));
          return;
        }
        if (finished) {
          controller.close();
          return;
        }

        const logs: AuditLogExportRow[] = await prisma.auditLog.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: BATCH_SIZE,
          ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
          select: auditLogExportSelect,
        });

        if (logs.length === 0) {
          finished = true;
          controller.close();
          return;
        }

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
        const csvChunk = Papa.unparse(rows, {
          columns: CSV_COLUMNS,
          header: false,
        });
        if (csvChunk) {
          controller.enqueue(encoder.encode(`${csvChunk}\r\n`));
        }

        if (logs.length < BATCH_SIZE) {
          finished = true;
          controller.close();
          return;
        }
        cursorId = logs[logs.length - 1].id;
      } catch (error) {
        console.error("Gagal mengekspor audit log CSV:", error);
        controller.error(error);
      }
    },
    cancel() {
      finished = true;
    },
  });

  const fileDate = formatDateInputValue(new Date()).replaceAll("-", "");

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-log-${fileDate}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
