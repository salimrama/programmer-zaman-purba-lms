import assert from "node:assert/strict";
import {
  CONTACT_ADMIN_NOTIFICATION_TEMPLATE,
  buildContactAdminEmail,
  buildContactAdminSubject,
  formatContactTimestamp,
  parseEmailList,
  resolveAdminBaseUrl,
  resolveContactAdminRecipients,
  sanitizeEmailAddress,
  sanitizeHeaderText,
} from "../src/lib/contact-email";

const SAMPLE_MESSAGE = {
  id: "cm_test_123",
  userId: null,
  senderName: "Budi Santoso",
  senderEmail: "Budi@Example.COM",
  category: "Teknis",
  message: "Halo admin,\nMohon cek kendala login saya.",
  createdAt: new Date("2026-12-28T14:05:00.000Z"),
};

function testTemplateNameAndHeaderSanitization() {
  assert.equal(
    CONTACT_ADMIN_NOTIFICATION_TEMPLATE,
    "contact_admin_notification",
  );

  const cleaned = sanitizeHeaderText(
    "Budi\r\nBcc: evil@example.com\tTest\u0000",
    100,
  );
  assert.equal(cleaned, "Budi Bcc: evil@example.com Test");
  assert.doesNotMatch(cleaned, /[\r\n\t]/);

  const truncated = sanitizeHeaderText("a".repeat(200), 40);
  assert.equal(truncated.length, 40);

  assert.equal(
    buildContactAdminSubject("Teknis", "Budi Santoso"),
    "[Kontak Admin] Teknis — Budi Santoso",
  );

  const maliciousSubject = buildContactAdminSubject(
    "Teknis\r\nBcc: evil@example.com",
    "Budi\nEvil",
  );
  assert.doesNotMatch(maliciousSubject, /[\r\n]/);
  assert.match(maliciousSubject, /^\[Kontak Admin\] Teknis Bcc: evil@example\.com — Budi Evil$/);

  const longSubject = buildContactAdminSubject("Teknis", "Nama ".repeat(50));
  assert.ok(longSubject.length <= 120, "Subjek maksimal 120 karakter");
  assert.match(longSubject, /^\[Kontak Admin\] Teknis — /);
}

function testReplyToSanitization() {
  assert.equal(
    sanitizeEmailAddress("  Budi@Example.COM\r\n"),
    "budi@example.com",
  );
  assert.equal(
    sanitizeEmailAddress("budi@example.com\r\nBcc: evil@example.com"),
    null,
  );
  assert.equal(sanitizeEmailAddress("bukan-email"), null);
  assert.equal(sanitizeEmailAddress("a@b"), null);

  const content = buildContactAdminEmail(SAMPLE_MESSAGE, {
    baseUrl: "https://lms.example.id/",
  });
  assert.equal(content.replyTo, "budi@example.com");
  assert.equal(
    content.subject,
    "[Kontak Admin] Teknis — Budi Santoso",
  );
}

function testEmailContentEscapingAndLinks() {
  const content = buildContactAdminEmail(
    {
      id: "cm_<id>&1",
      userId: "user_123",
      senderName:
        'Budi <script>alert("nama")</script>\r\nAdmin & Rekan',
      senderEmail: "budi@example.com",
      category: "Teknis <script>cat</script>",
      message:
        "Baris pertama <script>alert(1)</script>\nBaris kedua & <b>tebal</b>",
      createdAt: new Date("2026-12-28T14:05:00.000Z"),
    },
    { baseUrl: "https://lms.example.id/" },
  );

  assert.equal(content.inboxUrl, "https://lms.example.id/admin/pesan");
  assert.equal(
    content.studentProfileUrl,
    "https://lms.example.id/admin/siswa/user_123",
  );
  assert.doesNotMatch(content.html, /<script/i);
  assert.match(content.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(content.html, /&lt;b&gt;tebal&lt;\/b&gt;/);
  assert.match(content.html, /Baris pertama &lt;script&gt;alert\(1\)&lt;\/script&gt;<br \/>Baris kedua &amp; &lt;b&gt;tebal&lt;\/b&gt;/);
  assert.match(content.html, /Budi &lt;script&gt;alert\(&quot;nama&quot;\)&lt;\/script&gt;/);
  assert.match(content.html, /&amp; Rekan/);
  assert.match(content.html, /Status<\/td>[\s\S]*Siswa/);
  assert.match(content.html, /28 Desember 2026 pukul 21\.05 WIB/);
  assert.match(content.html, /cm_&lt;id&gt;&amp;1/);
  assert.match(content.html, /https:\/\/lms\.example\.id\/admin\/pesan/);
  assert.match(
    content.html,
    /https:\/\/lms\.example\.id\/admin\/siswa\/user_123/,
  );
  assert.match(content.text, /Status: Siswa/);
  assert.match(content.text, /Buka inbox admin: https:\/\/lms\.example\.id\/admin\/pesan/);
  assert.match(content.text, /Profil siswa: https:\/\/lms\.example\.id\/admin\/siswa\/user_123/);
  assert.match(content.text, /Baris kedua & <b>tebal<\/b>/);
  assert.doesNotMatch(content.subject, /[\r\n]/);
}

function testGuestEmailHasNoProfileLink() {
  const content = buildContactAdminEmail(SAMPLE_MESSAGE, {
    baseUrl: "https://lms.example.id",
  });
  assert.equal(content.studentProfileUrl, null);
  assert.match(content.html, /Status<\/td>[\s\S]*Tamu/);
  assert.doesNotMatch(content.html, /\/admin\/siswa\//);
  assert.match(content.html, /Budi Santoso/);
  assert.match(content.html, /Budi@Example\.COM/);
  assert.match(content.text, /Status: Tamu/);
  assert.doesNotMatch(content.text, /Profil siswa:/);
}

function testTimestampAndBaseUrl() {
  assert.equal(
    formatContactTimestamp(new Date("2026-12-28T14:05:00.000Z")),
    "28 Desember 2026 pukul 21.05 WIB",
  );
  assert.equal(
    formatContactTimestamp(new Date("2026-12-31T17:00:00.000Z")),
    "1 Januari 2027 pukul 00.00 WIB",
  );

  assert.equal(
    resolveAdminBaseUrl("https://contoh.id/"),
    "https://contoh.id",
  );
  assert.equal(
    resolveAdminBaseUrl("http://localhost:3000///"),
    "http://localhost:3000",
  );
  assert.equal(
    resolveAdminBaseUrl(" https://contoh.id/path/ "),
    "https://contoh.id/path",
  );
  assert.equal(
    resolveAdminBaseUrl("javascript:alert(1)"),
    "http://localhost:3000",
  );
  assert.equal(
    resolveAdminBaseUrl("https://user:pass@contoh.id"),
    "http://localhost:3000",
  );
  assert.equal(resolveAdminBaseUrl("bukan url"), "http://localhost:3000");
}

function testEmailListParsing() {
  assert.deepEqual(
    parseEmailList(
      " Admin@Example.com, admin@example.com , bukan-email, Ops@Example.com, ops@example.com ",
    ),
    ["admin@example.com", "ops@example.com"],
  );
  assert.deepEqual(parseEmailList(""), []);
  assert.deepEqual(parseEmailList(undefined), []);
  assert.deepEqual(parseEmailList("A@Example.com\nB@Example.com"), [
    "a@example.com",
    "b@example.com",
  ]);
}

async function testRecipientResolutionEnvTakesPrecedence() {
  let loaderCalled = false;
  let warningLogged = false;
  let errorLogged = false;
  const recipients = await resolveContactAdminRecipients({
    env: {
      CONTACT_ADMIN_EMAIL:
        " Admin@Example.com, ops@example.com, invalid, ADMIN@example.com ",
      ADMIN_DEFAULT_EMAIL: "fallback@example.com",
    },
    loadAdminEmails: async () => {
      loaderCalled = true;
      return [{ email: "db-admin@example.com" }];
    },
    warn: () => {
      warningLogged = true;
    },
    error: () => {
      errorLogged = true;
    },
  });

  assert.deepEqual(recipients, ["admin@example.com", "ops@example.com"]);
  assert.equal(loaderCalled, false);
  assert.equal(warningLogged, false);
  assert.equal(errorLogged, false);
}

async function testRecipientResolutionDatabaseDeduplication() {
  let loaderCalled = false;
  const recipients = await resolveContactAdminRecipients({
    env: {
      CONTACT_ADMIN_EMAIL: "",
      ADMIN_DEFAULT_EMAIL: "fallback@example.com",
    },
    loadAdminEmails: async () => {
      loaderCalled = true;
      return [
        { email: "Super@Example.com" },
        "super@example.com",
        { email: "Admin@Example.com" },
        { email: "admin@example.com" },
        { email: "bukan-email" },
      ];
    },
    warn: () => undefined,
    error: () => undefined,
  });

  assert.equal(loaderCalled, true);
  assert.deepEqual(recipients, [
    "super@example.com",
    "admin@example.com",
  ]);
}

async function testRecipientResolutionFallbacksAndErrors() {
  const fallbackRecipients = await resolveContactAdminRecipients({
    env: {
      CONTACT_ADMIN_EMAIL: "",
      ADMIN_DEFAULT_EMAIL: "Fallback@Example.com",
    },
    loadAdminEmails: async () => {
      throw new Error("database tidak dapat diakses");
    },
    warn: () => undefined,
    error: () => undefined,
  });
  assert.deepEqual(fallbackRecipients, ["fallback@example.com"]);

  const errorMessages: string[] = [];
  const fallbackAfterError = await resolveContactAdminRecipients({
    env: {
      CONTACT_ADMIN_EMAIL: "",
      ADMIN_DEFAULT_EMAIL: "Fallback@Example.com",
    },
    loadAdminEmails: async () => {
      throw new Error("database tidak dapat diakses");
    },
    warn: () => undefined,
    error: (message) => {
      errorMessages.push(String(message));
    },
  });
  assert.equal(errorMessages.length, 1);
  assert.match(
    errorMessages[0] ?? "",
    /Gagal mengambil daftar email admin aktif dari database/,
  );
  assert.deepEqual(fallbackAfterError, ["fallback@example.com"]);

  const warnings: string[] = [];
  const noRecipients = await resolveContactAdminRecipients({
    env: {
      CONTACT_ADMIN_EMAIL: "",
      ADMIN_DEFAULT_EMAIL: "bukan-email",
    },
    loadAdminEmails: async () => [],
    warn: (message) => {
      warnings.push(String(message));
    },
    error: () => undefined,
  });
  assert.deepEqual(noRecipients, []);
  assert.equal(warnings.length, 1);
  assert.match(
    warnings[0] ?? "",
    /Tidak ada alamat email admin yang tersedia/,
  );
}

async function main() {
  testTemplateNameAndHeaderSanitization();
  testReplyToSanitization();
  testEmailContentEscapingAndLinks();
  testGuestEmailHasNoProfileLink();
  testTimestampAndBaseUrl();
  testEmailListParsing();
  await testRecipientResolutionEnvTakesPrecedence();
  await testRecipientResolutionDatabaseDeduplication();
  await testRecipientResolutionFallbacksAndErrors();
  console.log("contact-email: semua pengujian lulus");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
