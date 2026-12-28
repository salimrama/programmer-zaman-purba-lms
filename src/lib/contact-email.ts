import { z } from "zod";
import { prisma } from "@/lib/db";
import { queueEmail } from "@/lib/mailer";

export const CONTACT_ADMIN_NOTIFICATION_TEMPLATE =
  "contact_admin_notification" as const;

const CONTACT_SUBJECT_MAX_LENGTH = 120;
const FALLBACK_ADMIN_BASE_URL = "http://localhost:3000";
const emailSchema = z.string().trim().email("Format email tidak valid.").max(254);

export interface ContactNotificationMessage {
  id: string;
  userId: string | null;
  senderName: string;
  senderEmail: string;
  category: string;
  message: string;
  createdAt: Date;
}

export interface ContactAdminEmailContent {
  subject: string;
  html: string;
  text: string;
  replyTo: string | null;
  inboxUrl: string;
  studentProfileUrl: string | null;
}

export interface ContactRecipientResolutionOptions {
  env?: Record<string, string | undefined>;
  loadAdminEmails?: () => Promise<Array<string | { email: string }>>;
  warn?: (message: string, ...args: unknown[]) => void;
  error?: (message: string, ...args: unknown[]) => void;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sanitizeHeaderText(value: string, maxLength: number) {
  const cleaned = value
    .replace(/[\r\n\t\u2028\u2029\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return cleaned.slice(0, maxLength).trimEnd();
}

export function sanitizeEmailAddress(value: string): string | null {
  const sanitized = value.replace(/[\r\n\u2028\u2029]/g, "").trim();
  if (!sanitized) {
    return null;
  }
  const parsed = emailSchema.safeParse(sanitized);
  if (!parsed.success) {
    return null;
  }
  return parsed.data.toLowerCase();
}

export function parseEmailList(value: string | undefined): string[] {
  if (!value) {
    return [];
  }
  const emails: string[] = [];
  const seen = new Set<string>();
  for (const part of value.split(/[,\r\n]+/)) {
    const email = sanitizeEmailAddress(part);
    if (email && !seen.has(email)) {
      seen.add(email);
      emails.push(email);
    }
  }
  return emails;
}

function collectValidEmails(
  entries: Array<string | { email: string }>,
): string[] {
  const emails: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const raw = typeof entry === "string" ? entry : entry.email;
    const email = sanitizeEmailAddress(raw);
    if (email && !seen.has(email)) {
      seen.add(email);
      emails.push(email);
    }
  }
  return emails;
}

export function buildContactAdminSubject(
  category: string,
  senderName: string,
) {
  const safeCategory = sanitizeHeaderText(category, 40) || "Lainnya";
  const safeSenderName = sanitizeHeaderText(senderName, 80) || "Tanpa nama";
  const subject = `[Kontak Admin] ${safeCategory} — ${safeSenderName}`;
  if (subject.length <= CONTACT_SUBJECT_MAX_LENGTH) {
    return subject;
  }
  return subject.slice(0, CONTACT_SUBJECT_MAX_LENGTH).trimEnd();
}

export function formatContactTimestamp(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  const formatted = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${formatted} WIB`;
}

export function resolveAdminBaseUrl(rawValue?: string) {
  const candidate = (rawValue ?? process.env.BETTER_AUTH_URL ?? "").trim();
  if (!candidate) {
    return FALLBACK_ADMIN_BASE_URL;
  }
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return FALLBACK_ADMIN_BASE_URL;
    }
    if (url.username || url.password) {
      return FALLBACK_ADMIN_BASE_URL;
    }
    const pathname = url.pathname.replace(/\/+$/, "");
    return `${url.origin}${pathname}`;
  } catch {
    return FALLBACK_ADMIN_BASE_URL;
  }
}

function detailRow(label: string, valueHtml: string) {
  return `<tr>
    <td width="34%" style="padding:10px 12px;border-bottom:1px solid #D9D5CA;background-color:#F4F2EC;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#5C635A;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:10px 12px;border-bottom:1px solid #D9D5CA;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#182218;vertical-align:top;word-break:break-word;">${valueHtml}</td>
  </tr>`;
}

export function buildContactAdminEmail(
  message: ContactNotificationMessage,
  options: { baseUrl?: string } = {},
): ContactAdminEmailContent {
  const baseUrl = resolveAdminBaseUrl(options.baseUrl);
  const inboxUrl = `${baseUrl}/admin/pesan`;
  const studentProfileUrl = message.userId
    ? `${baseUrl}/admin/siswa/${encodeURIComponent(message.userId)}`
    : null;

  const senderName = sanitizeHeaderText(message.senderName, 100) || "Tanpa nama";
  const category = sanitizeHeaderText(message.category, 60) || "Lainnya";
  const senderEmailDisplay = sanitizeHeaderText(message.senderEmail, 254);
  const replyTo = sanitizeEmailAddress(message.senderEmail);
  const senderStatus = message.userId ? "Siswa" : "Tamu";
  const messageId = sanitizeHeaderText(message.id, 80);
  const timestamp = formatContactTimestamp(message.createdAt);
  const subject = buildContactAdminSubject(category, senderName);

  const messageHtml = escapeHtml(message.message).replace(
    /\r\n|\r|\n/g,
    "<br />",
  );
  const detailRowsHtml = [
    detailRow("Nama pengirim", escapeHtml(senderName)),
    detailRow("Status", escapeHtml(senderStatus)),
    detailRow("Email pengirim", escapeHtml(senderEmailDisplay)),
    detailRow("Kategori", escapeHtml(category)),
    detailRow("Waktu kirim", escapeHtml(timestamp)),
    detailRow(
      "ID pesan",
      `<span style="font-family:Consolas,Monaco,monospace;font-size:13px;">${escapeHtml(messageId)}</span>`,
    ),
  ].join("");

  const studentProfileHtml = studentProfileUrl
    ? `<p style="margin:14px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;"><a href="${escapeHtml(studentProfileUrl)}" style="color:#182218;font-weight:700;text-decoration:underline;">Lihat profil siswa di panel admin</a></p>`
    : "";

  const html = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#F4F2EC;color:#182218;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;background-color:#F4F2EC;">
      <tr>
        <td align="center" style="padding:0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border-collapse:collapse;background-color:#FAF9F5;border:2px solid #182218;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background-color:#182218;padding:22px 24px;">
                <p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#B8E356;">Programmer Zaman Purba</p>
                <h1 style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.3;font-weight:700;color:#FAF9F5;">Pesan Kontak Admin Baru</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <p style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#182218;">Ada pesan baru dari formulir Kontak Admin yang perlu ditindaklanjuti.</p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:2px solid #182218;background-color:#FFFFFF;">
                  ${detailRowsHtml}
                </table>
                <h2 style="margin:24px 0 10px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.4;font-weight:700;color:#182218;">Isi pesan</h2>
                <div style="padding:16px;background-color:#F4F2EC;border:2px solid #182218;border-radius:10px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#182218;word-break:break-word;">${messageHtml}</div>
                <p style="margin:24px 0 0;">
                  <a href="${escapeHtml(inboxUrl)}" style="display:inline-block;padding:12px 18px;background-color:#B8E356;border:2px solid #182218;border-radius:10px;color:#182218;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;text-decoration:none;">Buka Inbox Admin</a>
                </p>
                ${studentProfileHtml}
                <p style="margin:20px 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.55;color:#5C635A;">Email ini dikirim otomatis dari formulir Kontak Admin. Balas langsung email ini untuk menjawab pengirim.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textLines = [
    "Pesan baru dari formulir Kontak Admin.",
    "",
    `Nama pengirim: ${senderName}`,
    `Status: ${senderStatus}`,
    `Email pengirim: ${senderEmailDisplay}`,
    `Kategori: ${category}`,
    `Waktu kirim: ${timestamp}`,
    `ID pesan: ${messageId}`,
    "",
    "Isi pesan:",
    message.message,
    "",
    `Buka inbox admin: ${inboxUrl}`,
  ];
  if (studentProfileUrl) {
    textLines.push(`Profil siswa: ${studentProfileUrl}`);
  }
  if (replyTo) {
    textLines.push(`Balas langsung email ini untuk menjawab ${replyTo}.`);
  }

  return {
    subject,
    html,
    text: textLines.join("\n"),
    replyTo,
    inboxUrl,
    studentProfileUrl,
  };
}

async function fetchActiveAdminEmailsFromDatabase() {
  const admins = await prisma.user.findMany({
    where: {
      role: { in: ["ADMIN", "SUPER_ADMIN"] },
      status: "ACTIVE",
      banned: false,
    },
    select: { email: true },
  });
  return admins.map((admin) => admin.email);
}

export async function resolveContactAdminRecipients(
  options: ContactRecipientResolutionOptions = {},
): Promise<string[]> {
  const env = options.env ?? process.env;
  const warn =
    options.warn ??
    ((message: string, ...args: unknown[]) => console.warn(message, ...args));
  const error =
    options.error ??
    ((message: string, ...args: unknown[]) => console.error(message, ...args));

  const envRecipients = parseEmailList(env.CONTACT_ADMIN_EMAIL);
  if (envRecipients.length > 0) {
    return envRecipients;
  }

  let databaseEmails: Array<string | { email: string }> = [];
  try {
    const loader =
      options.loadAdminEmails ?? fetchActiveAdminEmailsFromDatabase;
    databaseEmails = await loader();
  } catch (loadError) {
    error(
      "[contact-email] Gagal mengambil daftar email admin aktif dari database:",
      loadError,
    );
  }

  const databaseRecipients = collectValidEmails(databaseEmails);
  if (databaseRecipients.length > 0) {
    return databaseRecipients;
  }

  const fallbackEmail = sanitizeEmailAddress(env.ADMIN_DEFAULT_EMAIL ?? "");
  if (fallbackEmail) {
    return [fallbackEmail];
  }

  warn(
    "[contact-email] Tidak ada alamat email admin yang tersedia untuk notifikasi Kontak Admin.",
  );
  return [];
}

/**
 * Mengantrekan notifikasi email ke seluruh admin penerima tanpa pernah melempar
 * error ke pemanggil. Resolusi penerima dan pembuatan EmailLog berjalan di luar
 * jalur request; pengiriman SMTP dilanjutkan di latar belakang oleh queueEmail.
 */
export async function notifyContactAdmins(
  message: ContactNotificationMessage,
): Promise<void> {
  try {
    const recipients = await resolveContactAdminRecipients();
    if (recipients.length === 0) {
      return;
    }
    const content = buildContactAdminEmail(message);
    await Promise.all(
      recipients.map(async (recipient) => {
        try {
          const result = await queueEmail({
            template: CONTACT_ADMIN_NOTIFICATION_TEMPLATE,
            recipient,
            subject: content.subject,
            html: content.html,
            text: content.text,
            ...(content.replyTo ? { replyTo: content.replyTo } : {}),
          });
          if (!result.success) {
            console.error(
              `[contact-email] Gagal mengantrekan notifikasi pesan ${message.id} ke ${recipient}: ${result.error ?? "tanpa detail"}`,
            );
          }
        } catch (error) {
          console.error(
            `[contact-email] Gagal mengantrekan notifikasi pesan ${message.id} ke ${recipient}:`,
            error,
          );
        }
      }),
    );
  } catch (error) {
    console.error(
      `[contact-email] Gagal memproses notifikasi email untuk pesan ${message.id}:`,
      error,
    );
  }
}
