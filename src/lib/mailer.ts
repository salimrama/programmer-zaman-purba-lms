import nodemailer from "nodemailer";
import { prisma } from "@/lib/db";

export type EmailTemplate =
  | "order_created"
  | "access_granted"
  | "certificate_issued"
  | "password_reset";

export const EMAIL_TEMPLATES: readonly EmailTemplate[] = [
  "order_created",
  "access_granted",
  "certificate_issued",
  "password_reset",
];

export interface SendEmailInput {
  template: EmailTemplate;
  recipient: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SendEmailResult {
  success: boolean;
  logId: string;
  error?: string;
}

function createTransporter() {
  const host = process.env.SMTP_HOST?.trim() || "localhost";
  const port = Number(process.env.SMTP_PORT ?? "1025");
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user && pass ? { user, pass } : undefined,
  });
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const log = await prisma.emailLog.create({
    data: {
      template: input.template,
      recipient: input.recipient,
      status: "PENDING",
    },
  });

  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from:
        process.env.SMTP_FROM?.trim() ||
        "Programmer Zaman Purba <no-reply@programmerzamanpurba.id>",
      to: input.recipient,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });

    await prisma.emailLog.update({
      where: { id: log.id },
      data: { status: "SENT", errorMessage: null },
    });

    return { success: true, logId: log.id };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengirim email";

    await prisma.emailLog.update({
      where: { id: log.id },
      data: { status: "FAILED", errorMessage: message },
    });

    return { success: false, logId: log.id, error: message };
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function wrapEmailBody(title: string, body: string) {
  return `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background:#F4F2EC;color:#182218;font-family:Arial,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#FAF9F5;border:2px solid #182218;border-radius:16px;padding:24px;">
      <p style="margin:0 0 16px;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#5C635A;">Programmer Zaman Purba</p>
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;">${title}</h1>
      <div style="font-size:15px;line-height:1.6;">${body}</div>
    </div>
  </body>
</html>`;
}

export async function sendTemplateEmail(
  template: EmailTemplate,
  recipient: string,
  data: Record<string, string>,
) {
  const safe = (key: string) => escapeHtml(data[key] ?? "");

  switch (template) {
    case "order_created": {
      const invoice = safe("invoiceNumber");
      const product = safe("productName");
      const amount = safe("totalAmount");
      return sendEmail({
        template,
        recipient,
        subject: `Pesanan ${invoice} menunggu pembayaran`,
        html: wrapEmailBody(
          `Pesanan ${invoice} berhasil dibuat`,
          `<p>Terima kasih, ${safe("studentName")}. Pesanan <strong>${product}</strong> sudah kami catat dengan total <strong>Rp${amount}</strong>.</p>
           <p>Silakan selesaikan pembayaran sebelum batas waktu yang tertera di halaman pesanan, lalu unggah bukti transfer.</p>`,
        ),
        text: `Pesanan ${invoice} untuk ${product} sudah dibuat. Total Rp${amount}. Selesaikan pembayaran sebelum batas waktu.`,
      });
    }
    case "access_granted": {
      const course = safe("courseTitle");
      return sendEmail({
        template,
        recipient,
        subject: "Akses kelas kamu sudah aktif",
        html: wrapEmailBody(
          "Akses belajar sudah aktif",
          `<p>Halo ${safe("studentName")}, pembayaran pesanan <strong>${safe("invoiceNumber")}</strong> sudah disetujui.</p>
           <p>Kamu sekarang dapat membuka kelas <strong>${course}</strong> dari halaman Kelas Saya.</p>`,
        ),
        text: `Pembayaran pesanan ${safe("invoiceNumber")} disetujui. Kelas ${course} sudah bisa diakses.`,
      });
    }
    case "certificate_issued": {
      const course = safe("courseTitle");
      const code = safe("certificateCode");
      return sendEmail({
        template,
        recipient,
        subject: "Sertifikat kelulusan kamu sudah terbit",
        html: wrapEmailBody(
          "Sertifikat kelulusan sudah terbit",
          `<p>Selamat ${safe("studentName")}, kamu sudah menyelesaikan kelas <strong>${course}</strong>.</p>
           <p>Kode sertifikat: <strong>${code}</strong>. Unduh berkas sertifikatnya dari halaman kelulusan kelas.</p>`,
        ),
        text: `Selamat ${safe("studentName")}, sertifikat kelas ${course} dengan kode ${code} sudah terbit.`,
      });
    }
    case "password_reset": {
      const resetUrl = safe("resetUrl");
      return sendEmail({
        template,
        recipient,
        subject: "Atur ulang kata sandi akun kamu",
        html: wrapEmailBody(
          "Atur ulang kata sandi",
          `<p>Kami menerima permintaan untuk mengatur ulang kata sandi akun ${safe("email")}.</p>
           <p>Buka tautan berikut untuk membuat kata sandi baru: <a href="${resetUrl}" style="color:#182218;font-weight:700;">${resetUrl}</a></p>
           <p>Jika kamu tidak meminta perubahan ini, abaikan email ini.</p>`,
        ),
        text: `Atur ulang kata sandi akun ${safe("email")}: ${resetUrl}`,
      });
    }
  }
}
