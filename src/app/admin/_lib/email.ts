import { sendEmail, type EmailTemplate } from "@/lib/mailer";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface OperationalEmailInput {
  recipient: string;
  subject: string;
  title: string;
  paragraphs: string[];
  template?: string;
}

export async function sendOperationalEmail(input: OperationalEmailInput) {
  const body = input.paragraphs
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("");
  const html = `<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background:#F4F2EC;color:#182218;font-family:Arial,sans-serif;">
    <div style="max-width:560px;margin:0 auto;background:#FAF9F5;border:2px solid #182218;border-radius:16px;padding:24px;">
      <p style="margin:0 0 16px;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#5C635A;">Programmer Zaman Purba</p>
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;">${escapeHtml(input.title)}</h1>
      <div style="font-size:15px;line-height:1.6;">${body}</div>
    </div>
  </body>
</html>`;

  try {
    return await sendEmail({
      template: (input.template ?? "admin_notification") as EmailTemplate,
      recipient: input.recipient,
      subject: input.subject,
      html,
      text: input.paragraphs.join("\n\n"),
    });
  } catch (error) {
    console.error("Gagal mengirim email operasional:", error);
    return { success: false, logId: "", error: "Email gagal dikirim" };
  }
}
