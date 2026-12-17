import Papa from "papaparse";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdminApi } from "@/app/admin/_lib/auth";
import { formatDateTimeId, formatDateInputValue } from "@/app/admin/_lib/format";
import { prisma } from "@/lib/db";
import { formatRupiah } from "@/lib/utils";
import { sanitizeCsvRows } from "@/lib/security/csv";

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

  const orders = await prisma.order.findMany({
    where,
    orderBy: { verifiedAt: "desc" },
    select: {
      invoiceNumber: true,
      status: true,
      totalAmount: true,
      verifiedAt: true,
      createdAt: true,
      bankAccount: { select: { bankName: true, accountNumber: true } },
      user: { select: { name: true, email: true } },
      course: { select: { title: true } },
      package: { select: { title: true } },
    },
  });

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

  const csv = `\uFEFF${Papa.unparse(rows, {
    columns: [
      "Waktu",
      "Invoice",
      "Siswa",
      "Email",
      "Produk",
      "Rekening",
      "Jumlah",
      "Status",
    ],
  })}`;
  const fileDate = formatDateInputValue(new Date()).replaceAll("-", "");

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pendapatan-${fileDate}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
