import { connection } from "next/server";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin";
import { BankAccountForm } from "@/components/admin/BankAccountForm";
import { prisma } from "@/lib/db";

export const instant = false;

export default async function AdminEditBankAccountPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const account = await prisma.bankAccount.findUnique({
    where: { id },
    include: { _count: { select: { orders: true } } },
  });
  if (!account) {
    notFound();
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Rekening / Edit rekening"
        title="Edit rekening"
        description="Perbarui data rekening tujuan pembayaran siswa."
      />
      <BankAccountForm
        mode="edit"
        initial={{
          id: account.id,
          bankName: account.bankName,
          accountNumber: account.accountNumber,
          accountHolder: account.accountHolder,
          isActive: account.isActive,
          orderCount: account._count.orders,
        }}
      />
    </div>
  );
}
