import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "better-auth/crypto";
import {
  CardTheme,
  CourseLevel,
  MaterialType,
  PackagePricingMode,
  PublishStatus,
  Role,
  UserStatus,
  VideoSource,
} from "../src/generated/prisma/enums";
import type { Prisma } from "../src/generated/prisma/client";
import { prisma } from "../src/lib/db";
import { generateCode, type SequenceCodeType } from "../src/lib/sequence";
import {
  convertOfficeBufferToPdf,
  countPdfPages,
} from "../src/lib/slide-converter/libreoffice";
import {
  ensureStorageDirectories,
  readStorageFile,
  statStorageFile,
  validateFileUpload,
  writeStorageFile,
  type StorageDir,
} from "../src/lib/storage";

interface SeedChapter {
  title: string;
  order: number;
  materials: SeedMaterial[];
}

interface SeedQuestion {
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface SeedMaterial {
  title: string;
  type: (typeof MaterialType)[keyof typeof MaterialType];
  order: number;
  isFreePreview?: boolean;
  durationSeconds?: number;
  videoSource?: (typeof VideoSource)[keyof typeof VideoSource];
  videoPathOrUrl?: string;
  articleContent?: Prisma.InputJsonValue;
  articleImagePath?: string;
  articleTags?: string[];
  slideOriginalPath?: string;
  questions?: SeedQuestion[];
}

interface SeedCourse {
  slug: string;
  title: string;
  category: string;
  level: (typeof CourseLevel)[keyof typeof CourseLevel];
  price: number;
  discountPrice?: number;
  cardTheme: (typeof CardTheme)[keyof typeof CardTheme];
  certPrefix: string;
  description: string;
  chapters: SeedChapter[];
}

function articleDoc(
  title: string,
  paragraphs: string[],
): Prisma.InputJsonValue {
  return {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: title }],
      },
      ...paragraphs.map((paragraph) => ({
        type: "paragraph",
        content: [{ type: "text", text: paragraph }],
      })),
    ],
  };
}

function createQuestions(topic: string, items: SeedQuestion[]) {
  return items.map((item) => ({
    ...item,
    explanation: `${item.explanation} (Topik: ${topic})`,
  }));
}

const CERT_COORD_CONFIG = {
  name: { x: 300, y: 230, size: 28 },
  course: { x: 300, y: 280, size: 18 },
  date: { x: 140, y: 370, size: 12 },
  code: { x: 420, y: 370, size: 12 },
};

function isLocalAuthUrl(value: string | undefined) {
  if (!value) {
    return false;
  }
  try {
    const hostname = new URL(value).hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "");
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

const DEV_DEFAULT_ADMIN_PASSWORD = "DevOnlyAdminPass2026!";
const DEV_DEFAULT_AUTH_SECRET =
  "DEV_ONLY_CHANGE_IN_PRODUCTION_4f8a2c9e1b7d6a3f5c0e9b2d7a4f6c1e";
const DEV_DEFAULT_MARKER_PATTERN = /DEV_ONLY_|CHANGE_IN_PRODUCTION|ganti-dengan|</i;

const WEAK_ADMIN_PASSWORD_BLACKLIST = new Set(
  [
    "AdminPassword123!",
    "password",
    "password123",
    "password123!",
    "admin",
    "admin123",
    "admin123!",
    "Admin123!",
    "12345678",
    "123456789",
    "1234567890",
    "qwerty123",
    "SiswaDemo123!",
  ].map((value) => value.toLowerCase()),
);

const ADMIN_PASSWORD_PLACEHOLDER_PATTERN =
  /ganti[-_ ]?(dengan|password|ini)|change[-_ ]?me|changeme|placeholder|contoh|example|dummy|your[-_ ]?(password|secret)|secret[-_ ]?here|password[-_ ]?(anda|awal|baru|kuat|default)|admin[-_ ]?password|minimal[-_ ]?(12|32)|\[.*\]/i;

function getAdminPasswordIssue(
  password: string,
  minimumLength = 12,
): string | null {
  if (password.length < minimumLength) {
    return `kurang dari ${minimumLength} karakter`;
  }
  if (password.length > 128) {
    return "melebihi 128 karakter";
  }
  if (/[<>]/.test(password)) {
    return "masih berupa placeholder (<...>)";
  }
  if (ADMIN_PASSWORD_PLACEHOLDER_PATTERN.test(password)) {
    return "masih memakai pola placeholder/contoh";
  }
  if (WEAK_ADMIN_PASSWORD_BLACKLIST.has(password.trim().toLowerCase())) {
    return "masih memakai kata sandi default yang mudah ditebak";
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "harus memuat kombinasi huruf dan angka";
  }
  if (new Set(password).size < 8) {
    return "terlalu sederhana atau berulang";
  }
  return null;
}

function isDevDefaultAdminPassword(password: string) {
  return (
    password === DEV_DEFAULT_ADMIN_PASSWORD ||
    /DEV_ONLY_|CHANGE_IN_PRODUCTION|ganti-dengan/i.test(password)
  );
}

const SEED_ASSET_ROOT = fileURLToPath(new URL("./seed-assets/", import.meta.url));
const SEED_ASSET_PATHS = [
  "articles/image.png",
  "slides/contoh_slide.pptx",
  "slides/contoh_slide.pdf",
  "videos/contoh_video.mp4",
] as const;

async function ensureSeedAssets() {
  await ensureStorageDirectories();

  for (const relativePath of SEED_ASSET_PATHS) {
    const existing = await statStorageFile(relativePath);
    if (existing) {
      continue;
    }

    const sourcePath = path.join(SEED_ASSET_ROOT, relativePath);
    let data: Buffer;
    try {
      data = await fs.readFile(sourcePath);
    } catch {
      throw new Error(
        `Aset seed tidak ditemukan: prisma/seed-assets/${relativePath}`,
      );
    }

    const [dir, ...rest] = relativePath.split("/");
    const validation = validateFileUpload(
      dir as StorageDir,
      rest.join("/"),
      data.byteLength,
      data,
    );
    if (!validation.valid) {
      throw new Error(
        `Aset seed ${relativePath} tidak valid: ${validation.error}`,
      );
    }

    await writeStorageFile(relativePath, data);
    console.log(`[seed] Aset contoh disalin ke storage: ${relativePath}`);
  }
}

const COURSE_DEFINITIONS: SeedCourse[] = [
  {
    slug: "golang-untuk-pemula",
    title: "Golang untuk Pemula",
    category: "Pemrograman",
    level: CourseLevel.PEMULA,
    price: 249000,
    discountPrice: 199000,
    cardTheme: CardTheme.CORAL,
    certPrefix: "PZP-GO-2026",
    description:
      "Pelajari dasar bahasa Go mulai dari instalasi, variabel, function, hingga membuat program CLI sederhana yang rapi.",
    chapters: [
      {
        title: "Bab 1: Dasar Bahasa Go",
        order: 1,
        materials: [
          {
            title: "Instalasi Go dan program pertama",
            type: MaterialType.VIDEO,
            order: 1,
            isFreePreview: true,
            durationSeconds: 180,
            videoSource: VideoSource.LOCAL,
            videoPathOrUrl: "videos/contoh_video.mp4",
          },
          {
            title: "Variabel, tipe data, dan function",
            type: MaterialType.ARTICLE,
            order: 2,
            durationSeconds: 300,
            articleImagePath: "articles/image.png",
            articleTags: ["Go", "Dasar Pemrograman"],
            articleContent: articleDoc("Variabel dan function di Go", [
              "Go memakai deklarasi tipe yang eksplisit sehingga alur data mudah dibaca. Mulailah dengan var untuk deklarasi panjang dan := untuk deklarasi singkat di dalam function.",
              "Function di Go ditulis dengan kata kunci func. Setiap parameter memiliki tipe yang jelas dan function dapat mengembalikan lebih dari satu nilai.",
            ]),
          },
          {
            title: "Ringkasan sintaks Go",
            type: MaterialType.SLIDE,
            order: 3,
            slideOriginalPath: "slides/contoh_slide.pptx",
          },
          {
            title: "Evaluasi dasar Go",
            type: MaterialType.QUIZ,
            order: 4,
            durationSeconds: 300,
            questions: createQuestions("Go", [
              {
                questionText:
                  "Kata kunci apa yang dipakai untuk mendeklarasikan function di Go?",
                options: ["func", "function", "def", "fn"],
                correctIndex: 0,
                explanation:
                  "Go memakai kata kunci func untuk mendeklarasikan function.",
              },
              {
                questionText:
                  "Deklarasi singkat variabel di dalam function Go memakai operator apa?",
                options: ["=", ":=", "->", "let"],
                correctIndex: 1,
                explanation:
                  "Operator := membuat dan mengisi variabel dengan tipe yang disimpulkan kompiler.",
              },
            ]),
          },
        ],
      },
    ],
  },
  {
    slug: "react-fundamentals",
    title: "React Fundamentals",
    category: "Framework",
    level: CourseLevel.MENENGAH,
    price: 299000,
    discountPrice: 249000,
    cardTheme: CardTheme.LIME,
    certPrefix: "PZP-REACT-2026",
    description:
      "Bangun antarmuka web dengan komponen React, props, state, dan pola komposisi yang mudah dirawat.",
    chapters: [
      {
        title: "Bab 1: Komponen dan State",
        order: 1,
        materials: [
          {
            title: "Menyusun komponen React pertama",
            type: MaterialType.VIDEO,
            order: 1,
            isFreePreview: true,
            durationSeconds: 180,
            videoSource: VideoSource.LOCAL,
            videoPathOrUrl: "videos/contoh_video.mp4",
          },
          {
            title: "Props dan state tanpa kebingungan",
            type: MaterialType.ARTICLE,
            order: 2,
            durationSeconds: 360,
            articleImagePath: "articles/image.png",
            articleTags: ["React", "Komponen", "State"],
            articleContent: articleDoc("Props dan state di React", [
              "Props adalah data yang diberikan komponen induk kepada komponen anak. Nilainya bersifat read-only di dalam komponen anak.",
              "State dipakai untuk data yang berubah karena interaksi pengguna. Simpan state sedekat mungkin dengan komponen yang membutuhkannya.",
            ]),
          },
          {
            title: "Evaluasi komponen React",
            type: MaterialType.QUIZ,
            order: 3,
            durationSeconds: 240,
            questions: createQuestions("React", [
              {
                questionText:
                  "Data yang dikirim dari komponen induk ke komponen anak disebut apa?",
                options: ["state", "props", "effect", "ref"],
                correctIndex: 1,
                explanation:
                  "Props membawa data dari komponen induk ke komponen anak.",
              },
              {
                questionText:
                  "Hook yang dipakai untuk menyimpan data yang berubah adalah?",
                options: ["useRef", "useEffect", "useState", "useMemo"],
                correctIndex: 2,
                explanation:
                  "useState menyimpan nilai state dan memicu render ulang saat nilainya berubah.",
              },
            ]),
          },
        ],
      },
    ],
  },
  {
    slug: "dasar-javascript",
    title: "Dasar JavaScript",
    category: "Fundamental",
    level: CourseLevel.PEMULA,
    price: 199000,
    cardTheme: CardTheme.PURPLE,
    certPrefix: "PZP-JS-2026",
    description:
      "Pahami fondasi JavaScript modern: variabel, function, array, object, dan cara berpikir logis saat menulis kode.",
    chapters: [
      {
        title: "Bab 1: Fondasi JavaScript",
        order: 1,
        materials: [
          {
            title: "Variabel dan tipe data JavaScript",
            type: MaterialType.ARTICLE,
            order: 1,
            isFreePreview: true,
            durationSeconds: 300,
            articleImagePath: "articles/image.png",
            articleTags: ["JavaScript", "Fundamental"],
            articleContent: articleDoc("Variabel dan tipe data", [
              "JavaScript modern menyediakan const dan let. Gunakan const untuk nilai yang tidak diganti dan let untuk nilai yang akan berubah.",
              "Tipe data dasar meliputi string, number, boolean, null, undefined, object, dan array.",
            ]),
          },
          {
            title: "Evaluasi dasar JavaScript",
            type: MaterialType.QUIZ,
            order: 2,
            durationSeconds: 240,
            questions: createQuestions("JavaScript", [
              {
                questionText:
                  "Kata kunci yang dipakai untuk nilai yang tidak akan diganti adalah?",
                options: ["var", "let", "const", "static"],
                correctIndex: 2,
                explanation:
                  "const dipakai untuk binding yang tidak dapat diubah setelah dideklarasikan.",
              },
              {
                questionText: "Hasil dari typeof [] di JavaScript adalah?",
                options: ["array", "object", "list", "undefined"],
                correctIndex: 1,
                explanation:
                  "Array adalah turunan object sehingga typeof [] menghasilkan object.",
              },
            ]),
          },
        ],
      },
    ],
  },
  {
    slug: "html-css-fundamental",
    title: "HTML & CSS Fundamental",
    category: "Fundamental",
    level: CourseLevel.PEMULA,
    price: 179000,
    discountPrice: 149000,
    cardTheme: CardTheme.CORAL,
    certPrefix: "PZP-HTML-2026",
    description:
      "Susun halaman web yang rapi dengan HTML semantik dan CSS layout yang responsif di berbagai ukuran layar.",
    chapters: [
      {
        title: "Bab 1: Struktur dan Gaya Halaman",
        order: 1,
        materials: [
          {
            title: "Mengenal HTML semantik",
            type: MaterialType.ARTICLE,
            order: 1,
            isFreePreview: true,
            durationSeconds: 300,
            articleImagePath: "articles/image.png",
            articleTags: ["HTML", "Aksesibilitas"],
            articleContent: articleDoc("HTML semantik", [
              "Elemen seperti header, nav, main, dan footer membantu browser dan pembaca layar memahami struktur halaman.",
              "Gunakan heading berurutan dari h1 sampai h6 agar hierarki konten tetap jelas.",
            ]),
          },
          {
            title: "Layout responsif dengan CSS",
            type: MaterialType.SLIDE,
            order: 2,
            slideOriginalPath: "slides/contoh_slide.pptx",
          },
          {
            title: "Evaluasi HTML dan CSS",
            type: MaterialType.QUIZ,
            order: 3,
            durationSeconds: 240,
            questions: createQuestions("HTML dan CSS", [
              {
                questionText:
                  "Elemen HTML yang tepat untuk navigasi utama halaman adalah?",
                options: ["div", "nav", "span", "section"],
                correctIndex: 1,
                explanation:
                  "Elemen nav menandai kumpulan tautan navigasi utama.",
              },
              {
                questionText:
                  "Satuan CSS relatif terhadap ukuran font elemen induk adalah?",
                options: ["px", "em", "cm", "pt"],
                correctIndex: 1,
                explanation:
                  "em dihitung relatif terhadap ukuran font elemen induk.",
              },
            ]),
          },
        ],
      },
    ],
  },
  {
    slug: "database-sql",
    title: "Database SQL",
    category: "Database",
    level: CourseLevel.MENENGAH,
    price: 279000,
    cardTheme: CardTheme.LIME,
    certPrefix: "PZP-SQL-2026",
    description:
      "Rancang tabel relasional dan tulis query SQL untuk membaca, mengubah, serta menjaga integritas data aplikasi.",
    chapters: [
      {
        title: "Bab 1: Query dan Relasi Dasar",
        order: 1,
        materials: [
          {
            title: "Membaca data dengan SELECT",
            type: MaterialType.VIDEO,
            order: 1,
            isFreePreview: true,
            durationSeconds: 180,
            videoSource: VideoSource.LOCAL,
            videoPathOrUrl: "videos/contoh_video.mp4",
          },
          {
            title: "Relasi tabel dan foreign key",
            type: MaterialType.ARTICLE,
            order: 2,
            durationSeconds: 420,
            articleImagePath: "articles/image.png",
            articleTags: ["SQL", "Database", "Relasi"],
            articleContent: articleDoc("Relasi tabel dan foreign key", [
              "Foreign key menjaga agar data anak selalu merujuk ke baris induk yang valid.",
              "Relasi satu ke banyak cocok untuk tabel kategori dan produk, sedangkan relasi banyak ke banyak membutuhkan tabel penghubung.",
            ]),
          },
          {
            title: "Evaluasi query SQL",
            type: MaterialType.QUIZ,
            order: 3,
            durationSeconds: 240,
            questions: createQuestions("SQL", [
              {
                questionText:
                  "Klausa SQL yang dipakai untuk menyaring baris hasil query adalah?",
                options: ["ORDER BY", "WHERE", "GROUP BY", "LIMIT"],
                correctIndex: 1,
                explanation:
                  "WHERE menyaring baris sebelum pengelompokan atau pengurutan.",
              },
              {
                questionText:
                  "Kunci yang menjaga integritas hubungan antar tabel disebut?",
                options: ["primary key", "foreign key", "index", "view"],
                correctIndex: 1,
                explanation:
                  "Foreign key memastikan nilai kolom merujuk ke kunci tabel lain.",
              },
            ]),
          },
        ],
      },
    ],
  },
];

async function ensureUser(
  tx: Prisma.TransactionClient,
  input: {
    name: string;
    email: string;
    password: string;
    role: (typeof Role)[keyof typeof Role];
  },
) {
  const email = input.email.trim().toLowerCase();
  const existing = await tx.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    console.log(`[seed] Akun sudah ada, dilewati agar perubahan admin tetap aman: ${email}`);
    return existing.id;
  }

  const passwordHash = await hashPassword(input.password);
  const family: SequenceCodeType = input.role === Role.STUDENT ? "SIS" : "ADM";
  const code = await generateCode(family, { tx });
  const created = await tx.user.create({
    data: {
      code,
      name: input.name,
      email,
      emailVerified: true,
      role: input.role,
      status: UserStatus.ACTIVE,
    },
    select: { id: true },
  });

  await tx.account.create({
    data: {
      userId: created.id,
      accountId: created.id,
      providerId: "credential",
      password: passwordHash,
    },
  });

  return created.id;
}

async function seedBankAccounts(tx: Prisma.TransactionClient) {
  const banks = [
    {
      bankName: "BCA",
      accountNumber: "1234567890",
      accountHolder: "Programmer Zaman Purba",
      isActive: true,
    },
    {
      bankName: "Mandiri",
      accountNumber: "0987654321",
      accountHolder: "Programmer Zaman Purba",
      isActive: false,
    },
  ];

  for (const bank of banks) {
    const existing = await tx.bankAccount.findFirst({
      where: {
        bankName: bank.bankName,
        accountNumber: bank.accountNumber,
      },
      select: { id: true },
    });
    if (existing) {
      continue;
    }
    await tx.bankAccount.create({ data: bank });
  }
}

interface SeedSlideAsset {
  pdfPath: string;
  pageCount: number;
  fileSizeBytes: number;
}

const seedSlideAssetCache = new Map<string, SeedSlideAsset>();

async function readValidPdfBuffer(relativePath: string) {
  const fileInfo = await statStorageFile(relativePath);
  if (!fileInfo || fileInfo.stats.size === 0) {
    return null;
  }

  try {
    const candidate = await readStorageFile(relativePath);
    await countPdfPages(candidate);
    return candidate;
  } catch {
    return null;
  }
}

async function prepareSeedSlideAsset(
  originalPath: string,
): Promise<SeedSlideAsset> {
  const cached = seedSlideAssetCache.get(originalPath);
  if (cached) {
    return cached;
  }

  const extension = path.extname(originalPath).toLowerCase();
  if (extension !== ".pdf" && extension !== ".ppt" && extension !== ".pptx") {
    throw new Error(`Format berkas slide seed tidak didukung: ${originalPath}`);
  }

  const originalBuffer = await readStorageFile(originalPath);
  const pdfPath =
    extension === ".pdf"
      ? originalPath
      : originalPath.replace(/\.[^./]+$/, ".pdf");

  let pdfBuffer: Buffer | null = null;
  if (extension === ".pdf") {
    pdfBuffer = originalBuffer;
  } else {
    pdfBuffer = await readValidPdfBuffer(pdfPath);
    if (!pdfBuffer) {
      pdfBuffer = await convertOfficeBufferToPdf(
        originalBuffer,
        extension.slice(1),
      );
      await writeStorageFile(pdfPath, pdfBuffer);
    }
  }

  const asset: SeedSlideAsset = {
    pdfPath,
    pageCount: await countPdfPages(pdfBuffer),
    fileSizeBytes: originalBuffer.byteLength,
  };
  seedSlideAssetCache.set(originalPath, asset);
  return asset;
}

async function repairExistingSlidePdfs(tx: Prisma.TransactionClient) {
  const slideMaterials = await tx.material.findMany({
    where: {
      type: MaterialType.SLIDE,
      slideOriginalPath: { not: null },
    },
    select: {
      id: true,
      slideOriginalPath: true,
      slidePdfPath: true,
    },
  });

  for (const material of slideMaterials) {
    if (!material.slideOriginalPath) {
      continue;
    }

    const existingPdf = material.slidePdfPath
      ? await readValidPdfBuffer(material.slidePdfPath)
      : null;
    if (existingPdf) {
      continue;
    }

    try {
      const asset = await prepareSeedSlideAsset(material.slideOriginalPath);
      await tx.material.update({
        where: { id: material.id },
        data: {
          slidePdfPath: asset.pdfPath,
          slidePageCount: asset.pageCount,
          slideFileSizeBytes: asset.fileSizeBytes,
        },
      });
    } catch (error) {
      console.warn(
        `[seed] PDF slide untuk materi ${material.id} tidak dapat disiapkan: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}

async function seedCourse(
  tx: Prisma.TransactionClient,
  definition: SeedCourse,
) {
  const existing = await tx.course.findUnique({
    where: { slug: definition.slug },
  });
  if (existing) {
    return existing;
  }

  const code = await generateCode("KLS", { tx });
  const course = await tx.course.create({
    data: {
      code,
      slug: definition.slug,
      title: definition.title,
      category: definition.category,
      level: definition.level,
      price: definition.price,
      discountPrice: definition.discountPrice ?? null,
      status: PublishStatus.PUBLISHED,
      description: definition.description,
      cardTheme: definition.cardTheme,
      hasCertificateTemplate: true,
      certPrefix: definition.certPrefix,
      certCoordConfig: CERT_COORD_CONFIG,
    },
  });

  for (const chapterDefinition of definition.chapters) {
    const chapter = await tx.chapter.create({
      data: {
        courseId: course.id,
        title: chapterDefinition.title,
        order: chapterDefinition.order,
      },
    });

    for (const materialDefinition of chapterDefinition.materials) {
      const {
        questions,
        articleContent,
        articleTags,
        ...materialFields
      } = materialDefinition;

      const slideAsset = materialFields.slideOriginalPath
        ? await prepareSeedSlideAsset(materialFields.slideOriginalPath)
        : null;

      const material = await tx.material.create({
        data: {
          chapterId: chapter.id,
          title: materialFields.title,
          type: materialFields.type,
          order: materialFields.order,
          isFreePreview: materialFields.isFreePreview ?? false,
          durationSeconds: materialFields.durationSeconds ?? null,
          videoSource: materialFields.videoSource ?? null,
          videoPathOrUrl: materialFields.videoPathOrUrl ?? null,
          articleContent: articleContent ?? undefined,
          articleImagePath: materialFields.articleImagePath ?? null,
          articleTags: articleTags ?? undefined,
          slideOriginalPath: materialFields.slideOriginalPath ?? null,
          slidePdfPath: slideAsset?.pdfPath ?? null,
          slidePageCount: slideAsset?.pageCount ?? null,
          slideFileSizeBytes: slideAsset?.fileSizeBytes ?? null,
        },
      });

      if (questions && questions.length > 0) {
        await tx.quizQuestion.createMany({
          data: questions.map((question, index) => ({
            materialId: material.id,
            questionText: question.questionText,
            options: question.options,
            correctIndex: question.correctIndex,
            explanation: question.explanation,
            order: index + 1,
          })),
        });
      }
    }
  }

  return course;
}

async function seedBundlePackage(
  tx: Prisma.TransactionClient,
  courseIds: string[],
) {
  const existing = await tx.bundlePackage.findUnique({
    where: { slug: "paket-fullstack" },
  });
  if (existing) {
    return existing;
  }

  const code = await generateCode("PKT", { tx });
  const bundlePackage = await tx.bundlePackage.create({
    data: {
      code,
      slug: "paket-fullstack",
      title: "Paket Fullstack",
      tagline: "Jalur belajar web dari dasar sampai aplikasi utuh.",
      description:
        "Kombinasi kelas Golang, React, dan JavaScript dasar untuk membangun fondasi fullstack secara berurutan.",
      isFeatured: true,
      pricingMode: PackagePricingMode.DISCOUNT_NOMINAL,
      priceValue: 150000,
      finalPrice: 597000,
      cardTheme: CardTheme.LIME,
      status: PublishStatus.PUBLISHED,
      requirements: [
        "Belum perlu pengalaman coding sebelumnya",
        "Komputer dengan koneksi internet stabil",
        "Siap belajar 4 sampai 7 jam per minggu",
      ],
    },
  });

  await tx.packageCourse.createMany({
    data: courseIds.map((courseId, index) => ({
      packageId: bundlePackage.id,
      courseId,
      order: index + 1,
    })),
  });

  return bundlePackage;
}

async function main() {
  const adminName = process.env.ADMIN_DEFAULT_NAME?.trim();
  const adminEmail = process.env.ADMIN_DEFAULT_EMAIL?.trim();
  const adminPassword = process.env.ADMIN_DEFAULT_PASSWORD;

  if (!adminName || !adminEmail || !adminPassword) {
    throw new Error(
      "ADMIN_DEFAULT_NAME, ADMIN_DEFAULT_EMAIL, dan ADMIN_DEFAULT_PASSWORD wajib diisi di .env",
    );
  }

  const isProduction = process.env.NODE_ENV === "production";
  const allowInsecureDevDefaults =
    process.env.ALLOW_INSECURE_DEV_DEFAULTS === "true";
  const enforceProductionSecurity = isProduction && !allowInsecureDevDefaults;

  if (enforceProductionSecurity) {
    const authSecret = process.env.BETTER_AUTH_SECRET?.trim();
    if (!authSecret) {
      throw new Error(
        "BETTER_AUTH_SECRET wajib diisi di .env untuk produksi. Gunakan secret acak minimal 32 karakter (openssl rand -base64 32).",
      );
    }
    if (
      authSecret.length < 32 ||
      authSecret === DEV_DEFAULT_AUTH_SECRET ||
      DEV_DEFAULT_MARKER_PATTERN.test(authSecret)
    ) {
      throw new Error(
        "BETTER_AUTH_SECRET masih memakai nilai default .env.example, placeholder, atau kurang dari 32 karakter. Ganti dengan secret acak (openssl rand -base64 32) sebelum seeding produksi.",
      );
    }
  }

  const isLocalDevDocker = isLocalAuthUrl(process.env.BETTER_AUTH_URL);
  const adminPasswordMinimumLength = enforceProductionSecurity
    ? 12
    : isLocalDevDocker
      ? 10
      : 12;
  const passwordIssue = getAdminPasswordIssue(
    adminPassword,
    adminPasswordMinimumLength,
  );
  if (enforceProductionSecurity) {
    if (passwordIssue) {
      throw new Error(
        `ADMIN_DEFAULT_PASSWORD tidak memenuhi kebijakan keamanan: ${passwordIssue}. Gunakan kata sandi kuat minimal ${adminPasswordMinimumLength} karakter yang memuat huruf dan angka serta bukan placeholder sebelum seeding produksi.`,
      );
    }
    if (isDevDefaultAdminPassword(adminPassword)) {
      throw new Error(
        "ADMIN_DEFAULT_PASSWORD masih memakai nilai default .env.example atau penanda placeholder pengembangan. Ganti dengan kata sandi kuat sebelum seeding produksi.",
      );
    }
  }
  if (!isProduction && passwordIssue) {
    console.warn(
      `[seed] Peringatan: ADMIN_DEFAULT_PASSWORD ${passwordIssue}. Untuk produksi, gunakan kata sandi kuat dan jangan memakai placeholder.`,
    );
  }

  if (process.env.SEED_IF_EMPTY === "true") {
    const userCount = await prisma.user.count();
    const courseCount = await prisma.course.count();
    if (userCount > 0 || courseCount > 0) {
      console.log(
        "[seed] SEED_IF_EMPTY=true dan database sudah berisi data user/kelas. Seeding dilewati.",
      );
      return;
    }
  }

  const shouldSeedDemo = process.env.SEED_DEMO === "true";
  if (isProduction && !allowInsecureDevDefaults && shouldSeedDemo) {
    console.warn(
      "[seed] PERINGATAN: SEED_DEMO=true aktif di NODE_ENV=production. Data demo termasuk akun siswa dengan kata sandi umum hanya untuk pengembangan lokal; jangan aktifkan di server produksi dan set SEED_DEMO=false.",
    );
  }
  if (shouldSeedDemo) {
    await ensureSeedAssets();
  }

  const result = await prisma.$transaction(
    async (tx) => {
      const adminId = await ensureUser(tx, {
        name: adminName,
        email: adminEmail,
        password: adminPassword,
        role: Role.SUPER_ADMIN,
      });

      let studentId: string | null = null;
      const courses: Array<{ id: string; slug: string }> = [];

      if (shouldSeedDemo) {
        studentId = await ensureUser(tx, {
          name: "Siswa Demo",
          email: "siswa.demo@example.com",
          password: "SiswaDemo123!",
          role: Role.STUDENT,
        });

        await seedBankAccounts(tx);

        for (const definition of COURSE_DEFINITIONS) {
          courses.push(await seedCourse(tx, definition));
        }

        await repairExistingSlidePdfs(tx);

        const bundleCourseIds = courses
          .filter((course) =>
            [
              "golang-untuk-pemula",
              "react-fundamentals",
              "dasar-javascript",
            ].includes(course.slug),
          )
          .map((course) => course.id);

        await seedBundlePackage(tx, bundleCourseIds);
      }

      return { adminId, studentId, coursesCount: courses.length };
    },
    { timeout: 120_000, maxWait: 10_000 },
  );

  if (shouldSeedDemo) {
    console.log(
      `Seeding selesai: admin ${adminEmail}, ${result.studentId ? `siswa ${result.studentId}, ` : ""}${result.coursesCount} kelas, 1 paket bundling, admin id ${result.adminId}`,
    );
  } else {
    console.log(
      `Seeding selesai: akun admin ${adminEmail} siap (SEED_DEMO bukan "true", data demo dilewati), admin id ${result.adminId}`,
    );
  }
}

main()
  .catch((error) => {
    console.error("Seeding gagal:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
