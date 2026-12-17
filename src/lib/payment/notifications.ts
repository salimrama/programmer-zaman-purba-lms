import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { sendTemplateEmail } from "@/lib/mailer";

export async function sendOrderCreatedEmail(
  user: { name: string; email: string },
  order: { invoiceNumber: string; totalAmount: number },
  productName: string,
) {
  try {
    const formattedAmount = new Intl.NumberFormat("id-ID").format(
      order.totalAmount,
    );
    await sendTemplateEmail("order_created", user.email, {
      invoiceNumber: order.invoiceNumber,
      productName,
      totalAmount: formattedAmount,
      studentName: user.name,
    });
  } catch (error) {
    console.error("Gagal mengirim email order_created:", error);
  }
}

export async function notifyActiveAdmins(
  input: { title: string; message: string; link?: string },
  client: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const admins = await client.user.findMany({
    where: {
      role: { in: ["ADMIN", "SUPER_ADMIN"] },
      status: "ACTIVE",
    },
    select: { id: true },
  });

  if (admins.length === 0) {
    return;
  }

  await client.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      title: input.title,
      message: input.message,
      link: input.link ?? null,
    })),
  });
}
