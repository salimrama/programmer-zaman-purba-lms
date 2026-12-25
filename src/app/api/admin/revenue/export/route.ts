import Papa from "papaparse";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { formatDateTimeId, formatDateInputValue } from "@/app/admin/_lib/format";
import { prisma } from "@/lib/db";
import { formatRupiah } from "@/lib/utils";
import { sanitizeCsvRows } from "@/lib/security/csv";

const BATCH_SIZE = 500;
const CSV_COLUMNS = [
  "Waktu",
  "Invoice",
  "Siswa",
  "Email",
  "Produk",
  "Rekening",
  "Jumlah",
  "Status",
];

const VERIFIED_STATUSES = [
  "APPROVED",
  "REFUND_REQUESTED",
  "REFUND_PROCESSING",
  "REFUNDED",
  "REFUND_REJECTED",
] as const;

const STATUS_LABELS: Record<string, string> = {
  APPROVED: "Disetujui",
  REFUND_REQUESTED: "Refund diminta",
  REFUND_PROCESSING: "Refund diproses",
  REFUNDED: "Direfund",
  REFUND_REJECTED: "Refund ditolak",
};

const orderExportSelect = {
  id: true,
  invoiceNumber: true,
  status: true,
  totalAmount: true,
  verifiedAt: true,
  createdAt: true,
  bankAccount: {
    select: { bankName: true, accountNumber: true },
  },
  user: { select: { name: true, email: true } },
  course: { select: { title: true } },
  package: { select: { title: true } },
} satisfies Prisma.OrderSelect;

type OrderExportRow = Prisma.OrderGetPayload<{
  select: typeof orderExportSelect;
}>;

export async function GET(request: Request) {
  const authResult = await requireAdminApi();
  if (!authResult.ok) {
    return authResult.response;
  }

  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() ?? "";
  const accountId = url.searchParams.get("accountId") ?? "all";
  const courseId = url.searchParams.get("courseId") ?? "all";
  const status = url.searchParams.get("status") ?? "all";

  const where: Prisma.OrderWhereInput = {
    status: { in: [...VERIFIED_STATUSES] },
    verifiedAt: { not: null },
  };
  if (q) {
    where.OR = [
      { invoiceNumber: { contains: q, mode: "insensitive" } },
      { user: { name: { contains: q, mode: "insensitive" } } },
      { user: { email: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (accountId !== "all") {
    where.bankAccountId = accountId;
  }
  if (courseId !== "all") {
    where.courseId = courseId;
  }
  if (
    status !== "all" &&
    (VERIFIED_STATUSES as readonly string[]).includes(status)
  ) {
    where.status = status as Prisma.OrderWhereInput["status"];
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

        const orders: OrderExportRow[] = await prisma.order.findMany({
          where,
          orderBy: [{ verifiedAt: "desc" }, { id: "desc" }],
          take: BATCH_SIZE,
          ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
          select: orderExportSelect,
        });

        if (orders.length === 0) {
          finished = true;
          controller.close();
          return;
        }

        const rows = sanitizeCsvRows(
          orders.map((order) => ({
            Waktu: formatDateTimeId(order.verifiedAt ?? order.createdAt),
            Invoice: order.invoiceNumber,
            Siswa: order.user.name,
            Email: order.user.email,
            Produk: order.course?.title ?? order.package?.title ?? "-",
            Rekening: `${order.bankAccount.bankName} ${order.bankAccount.accountNumber}`,
            Jumlah: formatRupiah(order.totalAmount),
            Status: STATUS_LABELS[order.status] ?? order.status,
          })),
        );
        const csvChunk = Papa.unparse(rows, {
          columns: CSV_COLUMNS,
          header: false,
        });
        if (csvChunk) {
          controller.enqueue(encoder.encode(`${csvChunk}\r\n`));
        }

        if (orders.length < BATCH_SIZE) {
          finished = true;
          controller.close();
          return;
        }
        cursorId = orders[orders.length - 1].id;
      } catch (error) {
        console.error("Gagal mengekspor laporan pendapatan CSV:", error);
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
      "Content-Disposition": `attachment; filename="pendapatan-${fileDate}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
