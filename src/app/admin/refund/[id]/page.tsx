import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";

export const instant = false;

export default async function AdminRefundRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const refund = await prisma.refundRequest.findUnique({
    where: { id },
    select: { order: { select: { invoiceNumber: true } } },
  });
  if (!refund) {
    notFound();
  }
  redirect(`/admin/pesanan/${encodeURIComponent(refund.order.invoiceNumber)}/refund`);
}
