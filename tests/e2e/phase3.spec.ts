import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { DEFAULT_CERTIFICATE_LAYOUT } from "../../src/lib/certificate-template";
import {
  ROOT,
  clearMailpit,
  hostStoragePath,
  pollDbValue,
  psql,
  queryJson,
  readJsonResponse,
  removeHostStorageFiles,
  runInAppContainer,
  sqlLiteral,
  waitForMailpitMessage,
  waitForMailpitOtp,
} from "./helpers";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const ADMIN_EMAIL = (process.env.ADMIN_DEFAULT_EMAIL ?? "").trim();
const ADMIN_PASSWORD = process.env.ADMIN_DEFAULT_PASSWORD ?? "";
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error(
    "ADMIN_DEFAULT_EMAIL dan ADMIN_DEFAULT_PASSWORD wajib terisi di .env sebelum menjalankan test E2E.",
  );
}

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nS3cAAAAAElFTkSuQmCC",
  "base64",
);

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer) {
  const typeBuffer = Buffer.from(type, "ascii");
  const lengthBuffer = Buffer.alloc(4);
  lengthBuffer.writeUInt32BE(data.length, 0);
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(
    crc32(Buffer.concat([typeBuffer, data])),
    0,
  );
  return Buffer.concat([lengthBuffer, typeBuffer, data, crcBuffer]);
}

function makeSolidPng(
  width: number,
  height: number,
  rgb: [number, number, number],
) {
  const rowLength = 1 + width * 3;
  const row = Buffer.alloc(rowLength);
  for (let x = 0; x < width; x += 1) {
    row[1 + x * 3] = rgb[0];
    row[2 + x * 3] = rgb[1];
    row[3 + x * 3] = rgb[2];
  }
  const raw = Buffer.alloc(rowLength * height);
  for (let y = 0; y < height; y += 1) {
    row.copy(raw, y * rowLength);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function answerQuizQuestion(
  page: Page,
  questionIndex: number,
  pass: boolean,
) {
  const heading = page
    .locator("h3")
    .filter({ hasText: /E2E Soal [12]/ })
    .first();
  await expect(heading).toBeVisible();
  const questionText = (await heading.innerText()).trim();
  const answerMap: Record<string, { correct: string; wrong: string }> = {
    "E2E Soal 1: pilih Benar": { correct: "Benar", wrong: "Salah" },
    "E2E Soal 2: pilih Jawaban tepat": {
      correct: "Jawaban tepat",
      wrong: "X",
    },
  };
  const answers = answerMap[questionText];
  expect(answers, `Soal tidak dikenal: ${questionText}`).toBeTruthy();
  const targetText = pass ? answers.correct : answers.wrong;
  const group = page.getByRole("group", {
    name: `Pilihan jawaban soal ${questionIndex + 1}`,
  });
  const buttons = group.getByRole("button");
  const count = await buttons.count();
  for (let index = 0; index < count; index += 1) {
    const text = await buttons.nth(index).innerText();
    if (text.includes(targetText)) {
      await buttons.nth(index).click();
      break;
    }
  }
}

test.describe.configure({ mode: "serial" });

test("alur E2E kritis fase 3", async ({ browser, request }) => {
  test.setTimeout(240_000);
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`
    .slice(-8)
    .toUpperCase();
  const studentEmail = `e2e.siswa.${suffix.toLowerCase()}@example.com`;
  const studentPassword = "SiswaE2E123!";
  const studentName = `Siswa E2E ${suffix}`;
  const courseTitle = `E2E Kelas ${suffix}`;
  const percentCode = `E2EP${suffix}`;
  const nominalCode = `E2EN${suffix}`;
  const questionText = `Pertanyaan E2E ${suffix}: bagaimana cara kerja materi ini?`;
  const adminReplyText = `Balasan admin E2E ${suffix}: pelajari contohnya bertahap.`;

  let courseId = "";
  let courseSlug = "";
  let templateId = "";
  let chapterId = "";
  let videoId = "";
  let articleId = "";
  let slideId = "";
  let quizId = "";
  let studentId = "";
  let invoice = "";
  let proofPath: string | null = null;
  let certificatePath: string | null = null;
  let slidePdfPath: string | null = null;
  let templateBgPath: string | null = null;
  let localVideoPath = "";

  const adminUserId = psql(
    `SELECT id FROM "user" WHERE role = 'SUPER_ADMIN' ORDER BY "createdAt" ASC LIMIT 1`,
  );
  expect(adminUserId, "akun admin seed harus tersedia").toBeTruthy();
  const baselineAdminSessionIds = new Set(
    queryJson<{ id: string }>(
      `SELECT id FROM session WHERE "userId" = ${sqlLiteral(adminUserId)}`,
    ).map((row) => row.id),
  );

  const adminApi = request;
  await adminApi
    .post(`${BASE_URL}/api/auth/sign-in/email`, {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    })
    .then((response) => readJsonResponse(response, "login API admin"));
  await clearMailpit();

  const anonContext = await browser.newContext({
    baseURL: BASE_URL,
    viewport: { width: 375, height: 812 },
  });
  const studentContext = await browser.newContext({
    baseURL: BASE_URL,
    viewport: { width: 1280, height: 900 },
  });
  const adminContext = await browser.newContext({
    baseURL: BASE_URL,
    viewport: { width: 1280, height: 900 },
  });
  const anonPage = await anonContext.newPage();
  const studentPage = await studentContext.newPage();
  const adminPage = await adminContext.newPage();

  try {
    // 1. Setup data uji melalui API admin.
    const courseResponse = await readJsonResponse<{
      id: string;
      code: string;
    }>(
      await adminApi.post(`${BASE_URL}/api/admin/courses`, {
        data: {
          title: courseTitle,
          category: "Pemrograman",
          level: "PEMULA",
          price: 200000,
          discountPrice: 150000,
          status: "DRAFT",
          description:
            "Kelas uji end-to-end otomatis dengan materi video, artikel, slide, dan kuis.",
          cardTheme: "CORAL",
        },
      }),
      "buat kelas uji",
    );
    courseId = courseResponse.id;
    courseSlug =
      queryJson<{ slug: string }>(
        `SELECT slug FROM course WHERE id = ${sqlLiteral(courseId)}`,
      )[0]?.slug ?? "";
    expect(courseSlug).toBeTruthy();

    const templateBackground = makeSolidPng(1200, 800, [244, 242, 236]);
    const uploadedBackground = await readJsonResponse<{
      bgImagePath: string;
      bgWidth: number;
      bgHeight: number;
    }>(
      await adminApi.post(
        `${BASE_URL}/api/admin/certificates/templates/upload`,
        {
          multipart: {
            file: {
              name: `bg-e2e-${suffix}.png`,
              mimeType: "image/png",
              buffer: templateBackground,
            },
          },
        },
      ),
      "unggah background template uji",
    );
    templateBgPath = uploadedBackground.bgImagePath;
    expect(uploadedBackground.bgWidth).toBe(1200);
    expect(uploadedBackground.bgHeight).toBe(800);
    const templateResponse = await readJsonResponse<{ id: string }>(
      await adminApi.post(
        `${BASE_URL}/api/admin/certificates/templates`,
        {
          data: {
            name: `Template E2E ${suffix}`,
            bgImagePath: uploadedBackground.bgImagePath,
            bgWidth: uploadedBackground.bgWidth,
            bgHeight: uploadedBackground.bgHeight,
            layoutConfig: DEFAULT_CERTIFICATE_LAYOUT,
            courseIds: [courseId],
            certPrefix: `PZP-E2E-${suffix}`,
            isDefault: false,
          },
        },
      ),
      "buat template sertifikat uji",
    );
    templateId = templateResponse.id;

    await readJsonResponse(
      await adminApi.patch(`${BASE_URL}/api/admin/courses/${courseId}`, {
        data: {
          title: courseTitle,
          category: "Pemrograman",
          level: "PEMULA",
          price: 200000,
          discountPrice: 150000,
          status: "PUBLISHED",
          description:
            "Kelas uji end-to-end otomatis dengan materi video, artikel, slide, dan kuis.",
          cardTheme: "CORAL",
        },
      }),
      "terbitkan kelas uji",
    );

    const chapterResponse = await readJsonResponse<{ id: string }>(
      await adminApi.post(
        `${BASE_URL}/api/admin/courses/${courseId}/chapters`,
        { data: { title: "Bab E2E" } },
      ),
      "buat bab uji",
    );
    chapterId = chapterResponse.id;
    const materialsUrl = `${BASE_URL}/api/admin/chapters/${chapterId}/materials`;

    videoId = (
      await readJsonResponse<{ id: string }>(
        await adminApi.post(materialsUrl, {
          multipart: {
            title: "Video E2E",
            type: "VIDEO",
            order: "1",
            isFreePreview: "true",
            videoSource: "YOUTUBE",
            videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
          },
        }),
        "buat materi video",
      )
    ).id;

    const articleDoc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Artikel E2E" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Isi artikel e2e yang bisa dibaca siswa.",
            },
          ],
        },
      ],
    };
    articleId = (
      await readJsonResponse<{ id: string }>(
        await adminApi.post(materialsUrl, {
          multipart: {
            title: "Artikel E2E",
            type: "ARTICLE",
            order: "2",
            isFreePreview: "false",
            articleContent: JSON.stringify(articleDoc),
            articleTags: JSON.stringify(["E2E", "Artikel"]),
            articleImageFile: {
              name: "e2e-cover.png",
              mimeType: "image/png",
              buffer: PNG_1X1,
            },
          },
        }),
        "buat materi artikel",
      )
    ).id;

    slideId = (
      await readJsonResponse<{ id: string }>(
        await adminApi.post(materialsUrl, {
          multipart: {
            title: "Slide E2E",
            type: "SLIDE",
            order: "3",
            isFreePreview: "false",
            slideFile: {
              name: "contoh-slide-e2e.pptx",
              mimeType:
                "application/vnd.openxmlformats-officedocument.presentationml.presentation",
              buffer: fs.readFileSync(
                path.join(ROOT, "prisma/seed-assets/slides/contoh_slide.pptx"),
              ),
            },
          },
        }),
        "buat materi slide dan konversi PDF",
      )
    ).id;

    const slideRows = queryJson<{
      slidePdfPath: string | null;
      slidePageCount: number | null;
    }>(
      `SELECT "slidePdfPath", "slidePageCount" FROM material WHERE id = ${sqlLiteral(slideId)}`,
    );
    slidePdfPath = slideRows[0]?.slidePdfPath ?? null;
    expect(slidePdfPath, "slide PDF hasil konversi harus tersimpan").toBeTruthy();
    expect(slideRows[0]?.slidePageCount ?? 0).toBeGreaterThan(0);

    const quizQuestions = [
      {
        questionText: "E2E Soal 1: pilih Benar",
        options: ["Benar", "Salah", "A", "B"],
        correctIndex: 0,
        explanation: "Pembahasan e2e soal 1.",
      },
      {
        questionText: "E2E Soal 2: pilih Jawaban tepat",
        options: ["X", "Jawaban tepat", "Y", "Z"],
        correctIndex: 1,
        explanation: "Pembahasan e2e soal 2.",
      },
    ];
    quizId = (
      await readJsonResponse<{ id: string }>(
        await adminApi.post(materialsUrl, {
          multipart: {
            title: "Kuis E2E",
            type: "QUIZ",
            order: "4",
            isFreePreview: "false",
            quizQuestions: JSON.stringify(quizQuestions),
          },
        }),
        "buat materi kuis",
      )
    ).id;

    const closingVideoId = (
      await readJsonResponse<{ id: string }>(
        await adminApi.post(materialsUrl, {
          multipart: {
            title: "Video Penutup E2E",
            type: "VIDEO",
            order: "5",
            isFreePreview: "false",
            videoSource: "LOCAL",
            videoFile: {
              name: "contoh-video-e2e.mp4",
              mimeType: "video/mp4",
              buffer: fs.readFileSync(
                path.join(ROOT, "prisma/seed-assets/videos/contoh_video.mp4"),
              ),
            },
          },
        }),
        "buat materi video penutup",
      )
    ).id;
    localVideoPath =
      queryJson<{ videoPathOrUrl: string | null }>(
        `SELECT "videoPathOrUrl" FROM material WHERE id = ${sqlLiteral(closingVideoId)}`,
      )[0]?.videoPathOrUrl ?? "";
    expect(localVideoPath).toMatch(/^videos\//);

    const validFrom = new Date(Date.now() - 60_000).toISOString();
    const validUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await readJsonResponse(
      await adminApi.post(`${BASE_URL}/api/admin/coupons`, {
        data: {
          promoCode: percentCode,
          type: "PERCENT",
          value: 20,
          scope: "ALL",
          targetIds: [],
          minPurchase: 0,
          validFrom,
          validUntil,
          maxUsage: 5,
          isActive: true,
        },
      }),
      "buat kupon persen",
    );
    await readJsonResponse(
      await adminApi.post(`${BASE_URL}/api/admin/coupons`, {
        data: {
          promoCode: nominalCode,
          type: "NOMINAL",
          value: 25000,
          scope: "ALL",
          targetIds: [],
          minPurchase: 0,
          validFrom,
          validUntil,
          maxUsage: 5,
          isActive: true,
        },
      }),
      "buat kupon nominal",
    );

    // 2. Katalog publik: 10 kategori, pencarian, empty state, preview gratis.
    await anonPage.goto("/kelas");
    await expect(
      anonPage.getByRole("heading", { name: "Semua kelas" }),
    ).toBeVisible();
    for (const category of [
      "Semua",
      "AI Agent",
      "Arsitektur",
      "Database",
      "DevOps",
      "Framework",
      "Fundamental",
      "Mobile",
      "Pemrograman",
      "Quality Assurance",
      "Tools",
    ]) {
      await expect(
        anonPage.getByRole("button", { name: category, exact: true }),
      ).toBeVisible();
    }
    await anonPage
      .getByRole("button", { name: "Pemrograman", exact: true })
      .click();
    await expect(anonPage).toHaveURL(/kategori=Pemrograman/);
    await expect(
      anonPage.getByRole("link", { name: courseTitle }),
    ).toBeVisible();
    await anonPage.getByLabel("Cari kelas").fill("TidakAdaKelasXYZ");
    await expect(anonPage).toHaveURL(/q=TidakAdaKelasXYZ/);
    await expect(
      anonPage.getByRole("heading", { name: "Tidak ada kelas yang cocok" }),
    ).toBeVisible();
    await anonPage.getByRole("button", { name: "Reset filter" }).click();
    await expect(anonPage).toHaveURL(/\/kelas$/);
    await anonPage.goto(`/kelas/${courseSlug}`);
    await anonPage.getByRole("button", { name: "Lihat preview" }).click();
    const previewDialog = anonPage.getByRole("dialog");
    await expect(previewDialog).toBeVisible();
    await expect(previewDialog.locator("iframe")).toHaveAttribute(
      "src",
      /youtube/,
    );
    await previewDialog.getByRole("button", { name: "Tutup dialog" }).click();
    await expect(previewDialog).toBeHidden();

    // 3. Registrasi, onboarding 4 langkah, proteksi rute, login/logout.
    await studentPage.goto("/daftar");
    await studentPage.locator("#register-name").fill(studentName);
    await studentPage.locator("#register-email").fill(studentEmail);
    await studentPage.locator("#register-password").fill("lemah");
    await studentPage.locator('label[for="register-agree"] span').first().click();
    await studentPage.getByRole("button", { name: "Buat akun" }).click();
    await expect(studentPage.locator("#register-password-error")).toHaveText(
      /Minimal 8 karakter/,
    );
    await studentPage.locator("#register-password").fill(studentPassword);
    await studentPage.getByRole("button", { name: "Buat akun" }).click();
    await studentPage.waitForURL(
      (url) =>
        url.pathname === "/verifikasi-email" &&
        url.searchParams.get("email") === studentEmail,
    );
    await expect(
      studentPage.getByRole("heading", { name: "Verifikasi email" }),
    ).toBeVisible();

    const duplicateSignup = await anonContext.request.post(
      `${BASE_URL}/api/auth/sign-up/email`,
      {
        data: {
          name: studentName,
          email: studentEmail,
          password: studentPassword,
        },
      },
    );
    expect(duplicateSignup.status()).toBe(409);
    const duplicatePayload = (await duplicateSignup.json()) as {
      message?: unknown;
    };
    expect(duplicatePayload.message).toBe(
      "Alamat email sudah digunakan. Silakan masuk atau gunakan email lain.",
    );

    await studentPage.goto("/daftar");
    await studentPage.locator("#register-name").fill(studentName);
    await studentPage.locator("#register-email").fill(studentEmail);
    await studentPage.locator("#register-password").fill(studentPassword);
    await studentPage
      .locator('label[for="register-agree"] span')
      .first()
      .click();
    await studentPage.getByRole("button", { name: "Buat akun" }).click();
    await expect(
      studentPage.getByText(
        "Alamat email sudah digunakan. Silakan masuk atau gunakan email lain.",
      ),
    ).toBeVisible();
    await expect(
      studentPage.getByRole("link", { name: "Masuk dengan email ini" }),
    ).toBeVisible();

    await studentPage.goto(
      `/verifikasi-email?email=${encodeURIComponent(studentEmail)}`,
    );
    const otpCode = await waitForMailpitOtp(
      studentEmail,
      "Kode verifikasi akun",
    );
    const wrongOtpCode = otpCode === "000000" ? "000001" : "000000";
    await studentPage.locator("#otp-code-0").fill(wrongOtpCode);
    await studentPage.getByRole("button", { name: "Verifikasi akun" }).click();
    await expect(
      studentPage.getByText("Kode OTP salah", { exact: true }),
    ).toBeVisible();
    await studentPage.locator("#otp-code-0").fill(otpCode);
    await studentPage.getByRole("button", { name: "Verifikasi akun" }).click();
    await studentPage.waitForURL((url) => url.pathname === "/onboarding");

    await studentPage
      .locator('label', {
        has: studentPage.locator(
          'input[name="onboarding-focus"][value="Dasar Pemrograman"]',
        ),
      })
      .click();
    await studentPage.getByRole("button", { name: "Lanjut" }).click();
    await studentPage
      .locator('label', {
        has: studentPage.locator(
          'input[name="onboarding-experience"][value="Paham dasar-dasarnya saja"]',
        ),
      })
      .click();
    await studentPage.getByRole("button", { name: "Lanjut" }).click();
    await studentPage
      .locator('label', {
        has: studentPage.locator(
          'input[name="onboarding-interests"][value="JavaScript / TypeScript"]',
        ),
      })
      .click();
    await studentPage
      .locator('label', {
        has: studentPage.locator(
          'input[name="onboarding-interests"][value="Go (Golang)"]',
        ),
      })
      .click();
    await studentPage.getByRole("button", { name: "Lanjut" }).click();
    await studentPage
      .locator('label', {
        has: studentPage.locator(
          'input[name="onboarding-weekly"][value="Rutin (4-7 jam / minggu)"]',
        ),
      })
      .click();
    await studentPage.getByRole("button", { name: "Lihat rekomendasi" }).click();
    await studentPage.waitForURL((url) => url.pathname === "/");

    const studentRows = queryJson<{ id: string; onboardingData: unknown }>(
      `SELECT id, "onboardingData" FROM "user" WHERE email = ${sqlLiteral(studentEmail)}`,
    );
    studentId = studentRows[0]?.id ?? "";
    expect(studentId).toBeTruthy();
    expect(JSON.stringify(studentRows[0]?.onboardingData)).toContain(
      "Dasar Pemrograman",
    );

    const skipOnboarding = await studentPage.request.post(
      `${BASE_URL}/api/onboarding`,
      { data: { skipped: true } },
    );
    expect(skipOnboarding.status()).toBe(200);

    await studentPage.goto("/admin");
    await studentPage.waitForURL((url) =>
      url.pathname.startsWith("/admin/masuk"),
    );
    await studentPage.goto("/kelas-saya");
    await expect(
      studentPage.getByRole("heading", { name: "Kelas saya" }),
    ).toBeVisible();

    await studentPage.locator('nav button[type="button"]').click();
    await studentPage.getByRole("menuitem", { name: "Keluar" }).click();
    await studentPage.waitForURL((url) => url.pathname === "/masuk");
    await studentPage.goto("/kelas-saya");
    await studentPage.waitForURL((url) =>
      url.pathname.startsWith("/sesi-berakhir"),
    );
    await studentPage.goto("/masuk");
    await studentPage.locator("#login-email").fill(studentEmail);
    await studentPage.locator("#login-password").fill(studentPassword);
    await studentPage.getByRole("button", { name: "Masuk" }).click();
    await studentPage.waitForURL(
      (url) => url.pathname !== "/masuk" && url.pathname !== "/daftar",
    );

    // 4. Checkout, kupon, pembuatan order, dan email order_created.
    await clearMailpit();
    await studentPage.goto(`/checkout?course=${courseSlug}`);
    await expect(
      studentPage.getByRole("heading", { name: "Selesaikan pembelian" }),
    ).toBeVisible();
    const couponInput = studentPage.getByLabel("Kode kupon");
    await couponInput.fill(nominalCode);
    await studentPage.getByRole("button", { name: "Terapkan" }).click();
    await expect(
      studentPage.getByText(`Kupon ${nominalCode} diterapkan`),
    ).toBeVisible();
    await studentPage.getByRole("button", { name: "Hapus kupon" }).click();
    await couponInput.fill(percentCode);
    await studentPage.getByRole("button", { name: "Terapkan" }).click();
    await expect(
      studentPage.getByText(`Kupon ${percentCode} diterapkan`),
    ).toBeVisible();
    await studentPage
      .getByRole("button", { name: "Lanjutkan ke pembayaran" })
      .click();
    await studentPage.waitForURL(/\/pesanan\/INV-\d{4}-\d{4}\/bayar/);
    invoice =
      decodeURIComponent(
        studentPage.url().match(/\/pesanan\/([^/]+)\/bayar/)?.[1] ?? "",
      ) || "";
    expect(invoice).toMatch(/^INV-\d{4}-\d{4}$/);

    const orderRows = queryJson<{
      status: string;
      totalAmount: number;
      couponDiscount: number;
      expiresInMs: number;
    }>(
      `SELECT status, "totalAmount", "couponDiscount", EXTRACT(EPOCH FROM ("expiresAt" - now())) * 1000 AS "expiresInMs" FROM "order" WHERE "invoiceNumber" = ${sqlLiteral(invoice)}`,
    );
    expect(orderRows[0]?.status).toBe("PENDING_PAYMENT");
    expect(Number(orderRows[0]?.totalAmount)).toBe(120000);
    expect(Number(orderRows[0]?.couponDiscount)).toBe(30000);
    const expiresInMs = Number(orderRows[0]?.expiresInMs);
    expect(expiresInMs).toBeGreaterThan(23 * 60 * 60 * 1000);
    expect(expiresInMs).toBeLessThanOrEqual(24 * 60 * 60 * 1000 + 5000);
    await waitForMailpitMessage(studentEmail, "menunggu pembayaran");

    // 5. Validasi bukti transfer dan pembayaran.
    await studentPage
      .locator("#proof-file")
      .setInputFiles({
        name: "salah.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("bukan gambar"),
      });
    await expect(
      studentPage.getByRole("alert").filter({ hasText: /Format file tidak didukung/ }),
    ).toBeVisible();
    await studentPage
      .locator("#proof-file")
      .setInputFiles({
        name: "besar.png",
        mimeType: "image/png",
        buffer: Buffer.alloc(2 * 1024 * 1024 + 1, 0),
      });
    await expect(
      studentPage.getByRole("alert").filter({ hasText: /Ukuran file maksimal 2 MB/ }),
    ).toBeVisible();
    await studentPage
      .locator("#proof-file")
      .setInputFiles({
        name: "palsu.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from("bukan jpeg asli"),
      });
    await studentPage
      .locator('button[form="proof-form"]:visible, #proof-form button[type="submit"]:visible')
      .first()
      .click();
    await expect(
      studentPage
        .getByRole("alert")
        .filter({ hasText: /tidak sesuai dengan format/ }),
    ).toBeVisible();
    await studentPage
      .locator("#proof-file")
      .setInputFiles({
        name: "bukti-valid.png",
        mimeType: "image/png",
        buffer: PNG_1X1,
      });
    await expect(studentPage.getByText("bukti-valid.png")).toBeVisible();
    await studentPage
      .locator('button[form="proof-form"]:visible, #proof-form button[type="submit"]:visible')
      .first()
      .click();
    await expect(
      studentPage.getByRole("heading", { name: "Pembayaran terkirim" }),
    ).toBeVisible();
    proofPath = queryJson<{ paymentProofPath: string | null }>(
      `SELECT "paymentProofPath" FROM "order" WHERE "invoiceNumber" = ${sqlLiteral(invoice)}`,
    )[0]?.paymentProofPath ?? null;
    expect(proofPath).toBeTruthy();

    // 6. Login admin UI dan verifikasi pembayaran.
    await adminPage.goto("/admin/masuk");
    await adminPage.locator("#admin-login-email").fill(ADMIN_EMAIL);
    await adminPage.locator("#admin-login-password").fill(ADMIN_PASSWORD);
    await adminPage.getByRole("button", { name: "Masuk" }).click();
    await adminPage.waitForURL(
      (url) =>
        url.pathname.startsWith("/admin") && url.pathname !== "/admin/masuk",
    );
    await clearMailpit();
    await adminPage.goto(`/admin/pesanan/${encodeURIComponent(invoice)}`);
    await adminPage.getByRole("button", { name: "Setujui pembayaran" }).click();
    const approveDialog = adminPage.getByRole("dialog");
    await expect(approveDialog).toBeVisible();
    const approveResponsePromise = adminPage.waitForResponse(
      (response) =>
        response
          .url()
          .includes(`/api/admin/orders/${encodeURIComponent(invoice)}/approve`) &&
        response.request().method() === "POST",
    );
    await approveDialog
      .getByRole("button", { name: "Setujui pembayaran" })
      .click();
    const approveResponse = await approveResponsePromise;
    expect(approveResponse.status()).toBe(200);
    await pollDbValue(
      `SELECT status FROM enrollment WHERE "userId" = ${sqlLiteral(studentId)} AND "courseId" = ${sqlLiteral(courseId)} LIMIT 1`,
      (value) => value === "ACTIVE",
    );
    expect(
      Number(
        psql(
          `SELECT "usedCount" FROM coupon WHERE "promoCode" = ${sqlLiteral(percentCode)}`,
        ),
      ),
    ).toBe(1);
    await waitForMailpitMessage(studentEmail, "Akses kelas kamu sudah aktif");

    // 7. Cegah pembelian ganda.
    await studentPage.goto(`/checkout?course=${courseSlug}`);
    await studentPage.waitForURL(
      (url) => url.pathname === `/belajar/${courseSlug}`,
    );
    await expect(
      studentPage.getByRole("heading", { name: courseTitle }).first(),
    ).toBeVisible();
    const activeBankId = psql(
      `SELECT id FROM bank_account WHERE "isActive" = true ORDER BY "createdAt" ASC LIMIT 1`,
    );
    const duplicateOrder = await studentPage.request.post(
      `${BASE_URL}/api/orders`,
      {
        data: {
          productType: "course",
          productId: courseId,
          bankAccountId: activeBankId,
        },
      },
    );
    expect(duplicateOrder.status()).toBe(409);

    // 8. Sequential learning, video Range, artikel, slide, kuis acak.
    await studentPage.goto(`/belajar/${courseSlug}`);
    await expect(
      studentPage.getByRole("heading", { name: courseTitle }).first(),
    ).toBeVisible();
    const lockedResponse = await studentPage.request.post(
      `${BASE_URL}/api/learning/progress`,
      { data: { materialId: articleId } },
    );
    expect(lockedResponse.status()).toBe(403);
    const lockedPayload = (await lockedResponse.json()) as { error?: string };
    expect(lockedPayload.error ?? "").toContain("terkunci");

    const localVideoUrlPath = localVideoPath
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    const rangeResponse = await studentPage.request.get(
      `${BASE_URL}/api/files/${localVideoUrlPath}`,
      { headers: { Range: "bytes=0-1023" } },
    );
    expect(rangeResponse.status()).toBe(206);
    expect(rangeResponse.headers()["content-range"]).toMatch(
      /^bytes 0-1023\/\d+$/,
    );
    expect((await rangeResponse.body()).byteLength).toBe(1024);

    let progressWait = studentPage.waitForResponse(
      (response) =>
        response.url().includes("/api/learning/progress") &&
        response.request().method() === "POST",
    );
    await studentPage.getByRole("button", { name: "Tandai selesai" }).click();
    expect((await progressWait).status()).toBe(200);

    await studentPage.goto(`/belajar/${courseSlug}?materi=${articleId}`);
    await expect(
      studentPage.getByText("Isi artikel e2e yang bisa dibaca siswa."),
    ).toBeVisible();
    progressWait = studentPage.waitForResponse(
      (response) =>
        response.url().includes("/api/learning/progress") &&
        response.request().method() === "POST",
    );
    await studentPage.getByRole("button", { name: "Tandai selesai" }).click();
    expect((await progressWait).status()).toBe(200);

    await studentPage.goto(`/belajar/${courseSlug}?materi=${slideId}`);
    await expect(
      studentPage.getByRole("heading", { name: "Slide E2E" }),
    ).toBeVisible();
    await expect(studentPage.getByText(/^1 \/ \d+$/)).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      studentPage.getByRole("link", { name: "Unduh PDF" }),
    ).toBeVisible();
    await expect(
      studentPage.getByRole("link", { name: "Unduh PPTX" }),
    ).toBeVisible();
    const slideDownload = await studentPage.request.get(
      `${BASE_URL}/api/files/${slidePdfPath}`,
    );
    expect(slideDownload.status()).toBe(200);
    expect(slideDownload.headers()["content-type"]).toContain("application/pdf");
    progressWait = studentPage.waitForResponse(
      (response) =>
        response.url().includes("/api/learning/progress") &&
        response.request().method() === "POST",
    );
    await studentPage.getByRole("button", { name: "Tandai selesai" }).click();
    expect((await progressWait).status()).toBe(200);

    const quizSamples: string[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const startResponse = await studentPage.request.post(
        `${BASE_URL}/api/learning/quiz/${quizId}/start`,
      );
      expect(startResponse.status()).toBe(200);
      const startBody = await startResponse.text();
      expect(startBody).not.toContain("correctIndex");
      expect(startBody).not.toContain("explanation");
      const startPayload = JSON.parse(startBody) as {
        session: {
          id: string;
          questions: Array<{ id: string; options: string[] }>;
        } | null;
      };
      expect(startPayload.session, "sesi kuis harus dapat dimulai").toBeTruthy();
      const session = startPayload.session!;
      quizSamples.push(
        JSON.stringify(
          session.questions.map((question) => ({
            id: question.id,
            options: question.options,
          })),
        ),
      );
      psql(`DELETE FROM quiz_session WHERE id = ${sqlLiteral(session.id)}`);
    }
    expect(new Set(quizSamples).size).toBeGreaterThan(1);

    await studentPage.goto(`/belajar/${courseSlug}?materi=${quizId}`);
    await studentPage.getByRole("button", { name: "Mulai kuis" }).click();
    await expect(studentPage.getByText("SOAL 1 DARI 2")).toBeVisible();
    await answerQuizQuestion(studentPage, 0, false);
    await studentPage.getByRole("button", { name: "Selanjutnya" }).first().click();
    await answerQuizQuestion(studentPage, 1, false);
    let quizResponseWait = studentPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/learning/quiz/${quizId}`) &&
        response.request().method() === "POST",
    );
    await studentPage.getByRole("button", { name: /Kirim jawaban/ }).click();
    const failedQuizResponse = await quizResponseWait;
    expect(failedQuizResponse.status()).toBe(200);
    const failedQuizPayload = (await failedQuizResponse.json()) as {
      passed: boolean;
      scorePercent: number;
      review: unknown[];
      progressPercent: number;
    };
    expect(failedQuizPayload.passed).toBe(false);
    expect(failedQuizPayload.scorePercent).toBe(0);
    expect(failedQuizPayload.review).toEqual([]);
    expect(failedQuizPayload.progressPercent).toBe(80);
    await expect(
      studentPage.getByText("Belum lulus", { exact: true }),
    ).toBeVisible();
    await expect(
      studentPage
        .getByRole("main")
        .getByText(/Kamu tetap bisa lanjut ke materi berikutnya/),
    ).toBeVisible();
    await expect(
      studentPage.getByRole("button", { name: "Ulangi kuis" }),
    ).toBeVisible();
    await expect(
      studentPage.getByText("PEMBAHASAN", { exact: true }),
    ).toHaveCount(0);

    expect(
      psql(
        `SELECT "isCompleted" FROM material_progress WHERE "materialId" = ${sqlLiteral(quizId)} AND "enrollmentId" IN (SELECT id FROM enrollment WHERE "userId" = ${sqlLiteral(studentId)} AND "courseId" = ${sqlLiteral(courseId)})`,
      ),
    ).toBe("t");

    const nextAfterQuiz = studentPage.getByRole("link", {
      name: "Selanjutnya",
    });
    await expect(nextAfterQuiz).toBeVisible();
    await nextAfterQuiz.click();
    await studentPage.waitForURL(
      (url) =>
        url.pathname === `/belajar/${courseSlug}` &&
        url.searchParams.get("materi") === closingVideoId,
    );
    await expect(
      studentPage.getByRole("heading", { name: "Video Penutup E2E" }),
    ).toBeVisible();

    progressWait = studentPage.waitForResponse(
      (response) =>
        response.url().includes("/api/learning/progress") &&
        response.request().method() === "POST",
    );
    await studentPage.getByRole("button", { name: "Tandai selesai" }).click();
    expect((await progressWait).status()).toBe(200);

    await studentPage.goto(`/belajar/${courseSlug}/selesai`);
    await expect(
      studentPage.getByRole("heading", { name: "Selamat, kelas selesai!" }),
    ).toBeVisible();
    await expect(
      studentPage.getByText("Sertifikat belum bisa diklaim"),
    ).toBeVisible();
    await expect(
      studentPage.getByText(/Target minimal 85%/).first(),
    ).toBeVisible();
    await expect(
      studentPage.getByRole("link", { name: "Ulangi kuis" }).first(),
    ).toBeVisible();
    expect(
      Number(
        psql(
          `SELECT COUNT(*) FROM certificate WHERE "userId" = ${sqlLiteral(studentId)} AND "courseId" = ${sqlLiteral(courseId)}`,
        ),
      ),
    ).toBe(0);

    const rejectedClaim = await studentPage.request.post(
      `${BASE_URL}/api/learning/certificate`,
      { data: { courseId } },
    );
    expect(rejectedClaim.status()).toBe(403);
    const rejectedClaimPayload = (await rejectedClaim.json()) as {
      error?: string;
    };
    expect(rejectedClaimPayload.error ?? "").toContain("85%");

    const retryQuizLink = studentPage
      .getByRole("link", { name: "Ulangi kuis" })
      .first();
    await retryQuizLink.click();
    await studentPage.waitForURL(
      (url) =>
        url.pathname === `/belajar/${courseSlug}` &&
        url.searchParams.get("materi") === quizId,
    );
    await studentPage.getByRole("button", { name: "Mulai kuis" }).click();
    await expect(studentPage.getByText("SOAL 1 DARI 2")).toBeVisible();
    await answerQuizQuestion(studentPage, 0, true);
    await studentPage.getByRole("button", { name: "Selanjutnya" }).first().click();
    await answerQuizQuestion(studentPage, 1, true);
    quizResponseWait = studentPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/learning/quiz/${quizId}`) &&
        response.request().method() === "POST",
    );
    await studentPage.getByRole("button", { name: /Kirim jawaban/ }).click();
    const passedQuizResponse = await quizResponseWait;
    expect(passedQuizResponse.status()).toBe(200);
    const passedQuizPayload = (await passedQuizResponse.json()) as {
      passed: boolean;
      scorePercent: number;
      certificate: { certificateCode: string; pdfPath: string } | null;
    };
    expect(passedQuizPayload.passed).toBe(true);
    expect(passedQuizPayload.scorePercent).toBe(100);
    expect(passedQuizPayload.certificate).toBeTruthy();
    await expect(
      studentPage.getByText("Lulus", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      studentPage.getByText("PEMBAHASAN", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      studentPage.getByText("Pembahasan e2e soal 1.").first(),
    ).toBeVisible();

    // 9. Sertifikat PNG otomatis mengikuti dimensi background template 1200 x 800.
    await studentPage.goto(`/belajar/${courseSlug}/selesai`);
    await expect(
      studentPage.getByRole("heading", { name: "Selamat, kelas selesai!" }),
    ).toBeVisible();
    const certificateRow = queryJson<{
      certificateCode: string;
      pdfPath: string;
      imagePath: string | null;
      mimeType: string | null;
    }>(
      `SELECT "certificateCode", "pdfPath", "imagePath", "mimeType" FROM certificate WHERE "userId" = ${sqlLiteral(studentId)} AND "courseId" = ${sqlLiteral(courseId)}`,
    )[0];
    expect(certificateRow?.certificateCode).toBeTruthy();
    expect(certificateRow?.imagePath).toMatch(/^certificates\/.+\.png$/);
    expect(certificateRow?.mimeType).toBe("image/png");
    expect(certificateRow?.pdfPath).toBe(certificateRow?.imagePath);
    certificatePath = certificateRow?.imagePath ?? null;
    expect(certificatePath).toBeTruthy();
    const certificateFile = hostStoragePath(certificatePath ?? "");
    expect(fs.existsSync(certificateFile)).toBeTruthy();
    const certificateFileBuffer = fs.readFileSync(certificateFile);
    expect(certificateFileBuffer.length).toBeGreaterThan(1000);
    expect(
      certificateFileBuffer.subarray(0, 8).toString("hex"),
    ).toBe("89504e470d0a1a0a");
    expect(certificateFileBuffer.readUInt32BE(16)).toBe(1200);
    expect(certificateFileBuffer.readUInt32BE(20)).toBe(800);
    await expect(
      studentPage.getByRole("img", {
        name: new RegExp(`Sertifikat kelulusan ${studentName}`),
      }),
    ).toBeVisible();
    const certificateDownloadUrl = await studentPage
      .getByRole("link", { name: "Unduh sertifikat" })
      .getAttribute("href");
    expect(certificateDownloadUrl).toContain("/api/files/certificates/");
    expect(certificateDownloadUrl).toContain(".png");
    const certificateDownload = await studentPage.request.get(
      `${BASE_URL}${certificateDownloadUrl}`,
    );
    expect(certificateDownload.status()).toBe(200);
    expect(certificateDownload.headers()["content-type"]).toContain("image/png");
    expect(certificateDownload.headers()["cache-control"]).toContain(
      "private, no-store, max-age=0, must-revalidate",
    );
    expect(certificateDownload.headers()["x-content-type-options"]).toBe(
      "nosniff",
    );
    const certificateDownloadBytes = await certificateDownload.body();
    expect(certificateDownloadBytes.subarray(0, 8).toString("hex")).toBe(
      "89504e470d0a1a0a",
    );
    expect(certificateDownloadBytes.readUInt32BE(16)).toBe(1200);
    expect(certificateDownloadBytes.readUInt32BE(20)).toBe(800);

    // 9b. Admin dapat membuka daftar sertifikat dan meregenerasi PNG.
    await adminPage.goto("/admin/sertifikat");
    await expect(
      adminPage.getByRole("heading", { name: "Sertifikat", exact: true }),
    ).toBeVisible();
    await expect(
      adminPage.getByRole("link", { name: "Template Sertifikat" }),
    ).toBeVisible();
    const regenerateRow = adminPage
      .locator("tr")
      .filter({ hasText: certificateRow?.certificateCode ?? "" });
    await expect(regenerateRow).toBeVisible();
    await regenerateRow.getByRole("button", { name: "Regenerate" }).click();
    const regenerateDialog = adminPage.getByRole("dialog");
    await expect(regenerateDialog).toBeVisible();
    const regenerateResponseWait = adminPage.waitForResponse(
      (response) =>
        response.url().includes("/api/admin/certificates/regenerate") &&
        response.request().method() === "POST",
    );
    await regenerateDialog
      .getByRole("button", { name: "Regenerate", exact: true })
      .click();
    const regenerateResponse = await regenerateResponseWait;
    expect(regenerateResponse.status()).toBe(200);
    expect(fs.existsSync(certificateFile)).toBeTruthy();

    // 10. Forum Q&A dan notifikasi.
    const pendingBefore = Number(
      psql(
        `SELECT COUNT(*) FROM forum_thread WHERE "isAnsweredByAdmin" = false`,
      ),
    );
    await studentPage.goto(`/belajar/${courseSlug}?materi=${videoId}`);
    await studentPage.locator("#pertanyaan-baru").fill(questionText);
    await studentPage.getByRole("button", { name: "Kirim" }).click();
    await expect(studentPage.getByText(questionText)).toBeVisible();
    await pollDbValue(
      `SELECT COUNT(*)::text FROM forum_thread WHERE content = ${sqlLiteral(questionText)}`,
      (value) => value === "1",
    );

    await adminPage.goto("/admin/forum");
    const forumLink = adminPage.locator('a[href="/admin/forum"]').first();
    await expect(forumLink).toContainText(String(pendingBefore + 1));
    await expect(
      adminPage.getByRole("link", { name: `Lihat pertanyaan` }).first(),
    ).toBeVisible();
    await adminPage.goto(
      `/admin/forum/${courseId}/materi/${videoId}`,
    );
    await adminPage
      .getByLabel(`Balasan admin untuk ${studentName}`)
      .fill(adminReplyText);
    const replyWait = adminPage.waitForResponse(
      (response) =>
        response.url().includes("/api/admin/forum/threads/") &&
        response.url().endsWith("/reply") &&
        response.request().method() === "POST",
    );
    await adminPage.getByRole("button", { name: "Kirim jawaban" }).click();
    expect((await replyWait).status()).toBe(200);
    const threadArticle = adminPage
      .locator("article")
      .filter({ hasText: questionText });
    await expect(threadArticle.getByText(adminReplyText)).toBeVisible();
    await expect(
      threadArticle.getByText("Admin", { exact: true }),
    ).toBeVisible();

    await studentPage.goto("/notifikasi");
    await expect(
      studentPage.getByText("Admin membalas pertanyaan kamu"),
    ).toBeVisible();

    // 11. Refund, rekomendasi otomatis, dan pencabutan akses.
    const recommendationValues = JSON.parse(
      runInAppContainer(
        "import { calculateRecommendedRefundPercent as f } from './src/lib/payment/order-utils'; import { prisma } from './src/lib/db'; (async () => { console.log(JSON.stringify([f(0), f(10), f(20), f(21)])); await prisma.$disconnect(); })();",
      )
        .split("\n")
        .filter((line) => line.trim().startsWith("["))
        .at(-1) ?? "[]",
    ) as number[];
    expect(recommendationValues).toEqual([100, 50, 50, 0]);

    await studentPage.goto(`/pesanan/${invoice}`);
    await studentPage.getByRole("button", { name: "Ajukan refund" }).click();
    const refundDialog = studentPage.getByRole("dialog");
    await expect(refundDialog).toBeVisible();
    await refundDialog
      .getByLabel("Alasan pengajuan")
      .fill("Materi sudah selesai tetapi saya mengajukan refund untuk pengujian.");
    await refundDialog
      .getByLabel("Informasi rekening bank")
      .fill("BCA 1234567890 a.n. Siswa E2E");
    const refundRequestWait = studentPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/orders/${encodeURIComponent(invoice)}/refund`) &&
        response.request().method() === "POST",
    );
    await refundDialog
      .getByRole("button", { name: "Kirim pengajuan refund" })
      .click();
    expect((await refundRequestWait).status()).toBe(200);

    const refundRow = queryJson<{
      id: string;
      recommendedPercent: number;
      progressAtRequest: number;
      status: string;
    }>(
      `SELECT r.id, r."recommendedPercent", r."progressAtRequest", r.status FROM refund_request r JOIN "order" o ON o.id = r."orderId" WHERE o."invoiceNumber" = ${sqlLiteral(invoice)}`,
    )[0];
    expect(refundRow?.recommendedPercent).toBe(0);
    expect(Number(refundRow?.progressAtRequest)).toBe(100);
    expect(refundRow?.status).toBe("PENDING_REVIEW");
    await expect(
      studentPage.getByText("Menunggu review", { exact: false }).first(),
    ).toBeVisible();

    await adminPage.goto(
      `/admin/pesanan/${encodeURIComponent(invoice)}/refund`,
    );
    await expect(
      adminPage.getByText("Rekomendasi sistem", { exact: true }).first(),
    ).toBeVisible();
    await expect(adminPage.getByText("0%", { exact: true }).first()).toBeVisible();
    await adminPage.getByLabel("Persentase pengembalian (%)").fill("100");
    await adminPage.getByRole("button", { name: "Proses refund" }).click();
    let refundDialogAdmin = adminPage.getByRole("dialog");
    await expect(refundDialogAdmin).toBeVisible();
    let refundActionWait = adminPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/admin/refunds/${refundRow?.id}`) &&
        response.request().method() === "PATCH",
    );
    await refundDialogAdmin
      .getByRole("button", { name: "Proses refund" })
      .click();
    expect((await refundActionWait).status()).toBe(200);
    await expect(
      adminPage.getByRole("button", { name: "Selesaikan refund" }),
    ).toBeVisible();
    await adminPage.getByRole("button", { name: "Selesaikan refund" }).click();
    refundDialogAdmin = adminPage.getByRole("dialog");
    await expect(refundDialogAdmin).toBeVisible();
    refundActionWait = adminPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/admin/refunds/${refundRow?.id}`) &&
        response.request().method() === "PATCH",
    );
    await refundDialogAdmin
      .getByRole("button", { name: "Selesaikan refund" })
      .click();
    expect((await refundActionWait).status()).toBe(200);

    expect(
      psql(
        `SELECT status FROM refund_request WHERE id = ${sqlLiteral(refundRow?.id ?? "")}`,
      ),
    ).toBe("COMPLETED");
    expect(
      psql(
        `SELECT status FROM "order" WHERE "invoiceNumber" = ${sqlLiteral(invoice)}`,
      ),
    ).toBe("REFUNDED");
    expect(
      psql(
        `SELECT status FROM enrollment WHERE "userId" = ${sqlLiteral(studentId)} AND "courseId" = ${sqlLiteral(courseId)}`,
      ),
    ).toBe("REVOKED");

    await studentPage.goto(`/belajar/${courseSlug}`);
    await expect(
      studentPage.getByRole("heading", { name: "Akses kelas belum aktif" }),
    ).toBeVisible();
    const revokedProgress = await studentPage.request.post(
      `${BASE_URL}/api/learning/progress`,
      { data: { materialId: videoId } },
    );
    expect(revokedProgress.status()).toBe(403);
    const revokedSlide = await studentPage.request.get(
      `${BASE_URL}/api/files/${slidePdfPath}`,
    );
    expect(revokedSlide.status()).toBe(403);

    // 12. Akun nonaktif ditolak setelah dinonaktifkan admin.
    const deactivate = await adminApi.patch(
      `${BASE_URL}/api/admin/students/${studentId}`,
      {
        data: {
          name: studentName,
          phone: "",
          city: "",
          status: "INACTIVE",
        },
      },
    );
    await readJsonResponse(deactivate, "nonaktifkan siswa uji");
    await studentPage.goto("/kelas-saya");
    await studentPage.waitForURL((url) =>
      url.pathname.startsWith("/sesi-berakhir"),
    );
    const profileAfterDeactivate = await studentPage.request.get(
      `${BASE_URL}/api/profile`,
    );
    expect([401, 403]).toContain(profileAfterDeactivate.status());
  } finally {
    // Cleanup record dan file uji agar data seed tetap bersih.
    try {
      await clearMailpit();

      const userRows = queryJson<{ id: string; image: string | null }>(
        `SELECT id, image FROM "user" WHERE email = ${sqlLiteral(studentEmail)}`,
      );
      const cleanupStudentId = userRows[0]?.id ?? studentId;
      const cleanupFiles = queryJson<{ path: string | null }>(
        cleanupStudentId
          ? `SELECT "paymentProofPath" AS path FROM "order" WHERE "userId" = ${sqlLiteral(cleanupStudentId)} AND "paymentProofPath" IS NOT NULL
             UNION ALL SELECT "pdfPath" AS path FROM certificate WHERE "userId" = ${sqlLiteral(cleanupStudentId)}
             UNION ALL SELECT image AS path FROM "user" WHERE id = ${sqlLiteral(cleanupStudentId)} AND image IS NOT NULL`
          : `SELECT NULL::text AS path WHERE false`,
      ).map((row) => row.path);

      if (cleanupStudentId) {
        const userLiteral = sqlLiteral(cleanupStudentId);
        psql(
          `DELETE FROM refund_request WHERE "orderId" IN (SELECT id FROM "order" WHERE "userId" = ${userLiteral});
           DELETE FROM "order" WHERE "userId" = ${userLiteral};
           DELETE FROM forum_like WHERE "userId" = ${userLiteral};
           DELETE FROM forum_reply WHERE "userId" = ${userLiteral};
           DELETE FROM forum_thread WHERE "userId" = ${userLiteral};
           DELETE FROM quiz_attempt WHERE "userId" = ${userLiteral};
           DELETE FROM material_progress WHERE "enrollmentId" IN (SELECT id FROM enrollment WHERE "userId" = ${userLiteral});
           DELETE FROM enrollment WHERE "userId" = ${userLiteral};
           DELETE FROM certificate WHERE "userId" = ${userLiteral};
           DELETE FROM notification WHERE "userId" = ${userLiteral};
           DELETE FROM support_message WHERE "userId" = ${userLiteral};
           DELETE FROM session WHERE "userId" = ${userLiteral};
           DELETE FROM "twoFactor" WHERE "userId" = ${userLiteral};
           DELETE FROM account WHERE "userId" = ${userLiteral};
           DELETE FROM "user" WHERE id = ${userLiteral};`,
        );
      }

      psql(
        `DELETE FROM email_log WHERE recipient = ${sqlLiteral(studentEmail)};
         DELETE FROM verification WHERE identifier LIKE ${sqlLiteral(`%${studentEmail}%`)};`,
      );
      if (invoice) {
        const invoicePattern = sqlLiteral(`%${invoice}%`);
        psql(
          `DELETE FROM notification WHERE message ILIKE ${invoicePattern} OR link ILIKE ${invoicePattern};`,
        );
      }

      if (courseId) {
        try {
          const courseDelete = await adminApi.delete(
            `${BASE_URL}/api/admin/courses/${courseId}`,
          );
          if (!courseDelete.ok()) {
            console.warn(
              "Cleanup course mengembalikan status",
              courseDelete.status(),
            );
          }
        } catch {
          // Abaikan kegagalan cleanup kelas agar cleanup lain tetap berjalan.
        }
      }

      if (templateId) {
        try {
          const templateDelete = await adminApi.delete(
            `${BASE_URL}/api/admin/certificates/templates/${templateId}`,
          );
          if (!templateDelete.ok()) {
            console.warn(
              "Cleanup template mengembalikan status",
              templateDelete.status(),
            );
          }
        } catch {
          // Abaikan kegagalan cleanup template agar cleanup lain tetap berjalan.
        }
      }

      psql(
        `DELETE FROM coupon WHERE "promoCode" IN (${sqlLiteral(percentCode)}, ${sqlLiteral(nominalCode)});`,
      );
      psql(
        `DELETE FROM audit_log WHERE target ILIKE ${sqlLiteral(`%${suffix}%`)} OR detail ILIKE ${sqlLiteral(`%${suffix}%`)} OR target IN (${sqlLiteral(invoice || "-")}, ${sqlLiteral(percentCode)}, ${sqlLiteral(nominalCode)});`,
      );
      removeHostStorageFiles([
        ...cleanupFiles,
        proofPath,
        certificatePath,
        templateBgPath,
        localVideoPath,
      ]);
    } catch (cleanupError) {
      console.warn("Cleanup E2E gagal sebagian:", cleanupError);
    } finally {
      await adminContext.request
        .post(`${BASE_URL}/api/auth/sign-out`)
        .catch(() => undefined);
      await adminApi
        .post(`${BASE_URL}/api/auth/sign-out`)
        .catch(() => undefined);
      const leftoverAdminSessions = queryJson<{ id: string }>(
        `SELECT id FROM session WHERE "userId" = ${sqlLiteral(adminUserId)}`,
      )
        .map((row) => row.id)
        .filter((id) => !baselineAdminSessionIds.has(id));
      if (leftoverAdminSessions.length > 0) {
        psql(
          `DELETE FROM session WHERE id IN (${leftoverAdminSessions.map((id) => sqlLiteral(id)).join(", ")});`,
        );
      }
      await adminContext.close().catch(() => undefined);
      await studentContext.close().catch(() => undefined);
      await anonContext.close().catch(() => undefined);
    }
  }
});

test("cron worker mengubah pesanan kedaluwarsa dan membersihkan audit log lama", async () => {
  test.setTimeout(90_000);
  const marker = `e2e-cron-${Date.now()}`;
  const invoice = `INV-CRON-${Date.now()}`;
  const demoUser = queryJson<{ id: string }>(
    `SELECT id FROM "user" WHERE email = 'siswa.demo@example.com' LIMIT 1`,
  )[0];
  const bank = queryJson<{ id: string }>(
    `SELECT id FROM bank_account WHERE "isActive" = true ORDER BY "createdAt" ASC LIMIT 1`,
  )[0];
  const admin = queryJson<{ id: string }>(
    `SELECT id FROM "user" WHERE role = 'SUPER_ADMIN' ORDER BY "createdAt" ASC LIMIT 1`,
  )[0];
  expect(demoUser?.id).toBeTruthy();
  expect(bank?.id).toBeTruthy();
  expect(admin?.id).toBeTruthy();

  try {
    psql(
      `INSERT INTO "order" (id, "invoiceNumber", "userId", "courseId", "bankAccountId", subtotal, "productDiscount", "couponDiscount", "totalAmount", status, "expiresAt", "timelineLogs", "createdAt", "updatedAt")
       VALUES (${sqlLiteral(marker)}, ${sqlLiteral(invoice)}, ${sqlLiteral(demoUser?.id ?? "")}, NULL, ${sqlLiteral(bank?.id ?? "")}, 1000, 0, 0, 1000, 'PENDING_PAYMENT', now() - interval '25 hours', '[]'::jsonb, now() - interval '26 hours', now() - interval '26 hours');
       INSERT INTO audit_log (id, "actorId", action, target, detail, "createdAt")
       VALUES (${sqlLiteral(marker)}, ${sqlLiteral(admin?.id ?? "")}, 'E2E cron purge', ${sqlLiteral(marker)}, 'uji retensi audit log', now() - interval '91 days');`,
    );

    const output = runInAppContainer(
      "import { expireOverdueOrders, purgeOldAuditLogs } from './src/lib/cron/scheduler'; import { prisma } from './src/lib/db'; (async () => { const expired = await expireOverdueOrders(); const purged = await purgeOldAuditLogs(); console.log(JSON.stringify({ expired, purged })); await prisma.$disconnect(); })();",
    );
    const jsonLine = output
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("{"))
      .at(-1);
    expect(jsonLine).toBeTruthy();
    const result = JSON.parse(jsonLine ?? "{}") as {
      expired: number;
      purged: number;
    };
    expect(result.expired).toBeGreaterThanOrEqual(1);
    expect(result.purged).toBeGreaterThanOrEqual(1);
    expect(
      psql(`SELECT status FROM "order" WHERE id = ${sqlLiteral(marker)}`),
    ).toBe("EXPIRED");
    expect(
      psql(`SELECT COUNT(*) FROM audit_log WHERE id = ${sqlLiteral(marker)}`),
    ).toBe("0");
  } finally {
    psql(
      `DELETE FROM "order" WHERE id = ${sqlLiteral(marker)};
       DELETE FROM audit_log WHERE id = ${sqlLiteral(marker)} OR target = ${sqlLiteral(marker)};`,
    );
  }
});
