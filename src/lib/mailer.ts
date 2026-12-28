import nodemailer from "nodemailer";
import { prisma } from "@/lib/db";

export type TransactionalEmailTemplate =
  | "order_created"
  | "access_granted"
  | "certificate_issued"
  | "password_reset"
  | "email_verification"
  | "email_verification_otp";

export type EmailTemplate =
  | TransactionalEmailTemplate
  | "contact_admin_notification";

export const EMAIL_TEMPLATES: readonly EmailTemplate[] = [
  "order_created",
  "access_granted",
  "certificate_issued",
  "password_reset",
  "email_verification",
  "email_verification_otp",
  "contact_admin_notification",
];

export interface SendEmailInput {
  template: EmailTemplate;
  recipient: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

export interface SendEmailResult {
  success: boolean;
  logId: string;
  error?: string;
}

function readTimeoutMs(name: string, fallbackMs: number) {
  const parsed = Number(process.env[name] ?? "");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackMs;
}

function createTransporter() {
  const configuredHost = process.env.SMTP_HOST?.trim();
  const isProduction = process.env.NODE_ENV === "production";
  const host = configuredHost || (isProduction ? "" : "localhost");
  if (!host) {
    throw new Error(
      "SMTP_HOST wajib diisi untuk pengiriman email di produksi.",
    );
  }
  const isLocalHost =
    host === "mailpit" || host === "localhost" || host === "127.0.0.1";
  if (
    isProduction &&
    isLocalHost &&
    process.env.ALLOW_LOCAL_SMTP !== "true"
  ) {
    throw new Error(
      "SMTP_HOST produksi tidak boleh memakai mailpit/localhost. Gunakan SMTP eksternal.",
    );
  }
  const port = Number(process.env.SMTP_PORT ?? (isProduction ? "587" : "1025"));
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user && pass ? { user, pass } : undefined,
    connectionTimeout: readTimeoutMs("SMTP_CONNECTION_TIMEOUT_MS", 5_000),
    greetingTimeout: readTimeoutMs("SMTP_GREETING_TIMEOUT_MS", 5_000),
    socketTimeout: readTimeoutMs("SMTP_SOCKET_TIMEOUT_MS", 15_000),
  });
}

async function updateEmailLogSafe(
  id: string,
  data: { status: "SENT" | "FAILED"; errorMessage: string | null },
) {
  try {
    await prisma.emailLog.update({
      where: { id },
      data,
    });
  } catch (error) {
    console.error("[mailer] Gagal memperbarui EmailLog:", error);
  }
}

async function deliverEmail(logId: string, input: SendEmailInput) {
  let transporter: ReturnType<typeof createTransporter> | null = null;
  try {
    transporter = createTransporter();
    const replyTo = input.replyTo
      ?.replace(/[\r\n\u2028\u2029]+/g, " ")
      .trim();
    await transporter.sendMail({
      from:
        process.env.SMTP_FROM?.trim() ||
        "Programmer Zaman Purba <no-reply@programmerzamanpurba.id>",
      to: input.recipient,
      ...(replyTo ? { replyTo } : {}),
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    await updateEmailLogSafe(logId, { status: "SENT", errorMessage: null });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Gagal mengirim email";
    await updateEmailLogSafe(logId, { status: "FAILED", errorMessage: message });
  } finally {
    try {
      transporter?.close();
    } catch {
      // Abaikan error saat menutup transporter.
    }
  }
}

/**
 * Mencatat email ke EmailLog lalu mengirimkannya di latar belakang agar jalur
 * request kritis tidak menunggu SMTP. Status akhir selalu di-update ke SENT
 * atau FAILED tanpa menggagalkan request pemanggil.
 */
export async function queueEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  let log: { id: string };
  try {
    log = await prisma.emailLog.create({
      data: {
        template: input.template,
        recipient: input.recipient,
        status: "PENDING",
      },
      select: { id: true },
    });
  } catch (error) {
    console.error("[mailer] Gagal mencatat antrean email:", error);
    return {
      success: false,
      logId: "",
      error: "Gagal mencatat antrean email",
    };
  }

  void deliverEmail(log.id, input).catch((error) => {
    console.error("[mailer] Gagal memproses pengiriman email:", error);
  });

  return { success: true, logId: log.id };
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  return queueEmail(input);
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
  template: TransactionalEmailTemplate,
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
    case "email_verification": {
      const verifyUrl = safe("verifyUrl");
      return sendEmail({
        template,
        recipient,
        subject: "Verifikasi alamat email akun kamu",
        html: wrapEmailBody(
          "Verifikasi email",
          `<p>Halo ${safe("name")}, terima kasih sudah mendaftar di Programmer Zaman Purba.</p>
           <p>Buka tautan berikut untuk memverifikasi alamat email akunmu: <a href="${verifyUrl}" style="color:#182218;font-weight:700;">Verifikasi email</a></p>
           <p>Jika kamu tidak merasa membuat akun ini, abaikan email ini.</p>`,
        ),
        text: `Halo ${safe("name")}, verifikasi email akun kamu di ${verifyUrl}`,
      });
    }
    case "email_verification_otp": {
      const otp = safe("otp");
      return sendEmail({
        template,
        recipient,
        subject: "Kode verifikasi akun Programmer Zaman Purba",
        html: wrapEmailBody(
          "Kode verifikasi akun",
          `<p>Halo,</p>
           <p>Gunakan kode berikut untuk memverifikasi alamat email akun Programmer Zaman Purba kamu:</p>
           <p style="margin:20px 0;padding:18px 12px;border:2px solid #182218;border-radius:12px;background:#F4F2EC;text-align:center;font-size:36px;line-height:1.1;font-weight:700;letter-spacing:0.35em;color:#182218;">${otp}</p>
           <p>Kode ini berlaku selama 10 menit.</p>
           <p><strong>Jangan bagikan kode ini kepada siapa pun</strong>, termasuk pihak yang mengaku sebagai admin. Jika kamu tidak merasa membuat akun ini, abaikan email ini.</p>`,
        ),
        text: `Halo,\n\nKode verifikasi akun Programmer Zaman Purba kamu adalah:\n\n${otp}\n\nKode ini berlaku selama 10 menit. Jangan bagikan kode ini kepada siapa pun, termasuk pihak yang mengaku sebagai admin.`,
      });
    }
  }
}
