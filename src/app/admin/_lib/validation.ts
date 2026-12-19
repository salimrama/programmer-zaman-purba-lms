import { z } from "zod";
import {
  CERTIFICATE_FIELD_KEYS,
  CERTIFICATE_FONT_FAMILIES,
  CERTIFICATE_FONT_WEIGHTS,
  CERTIFICATE_TEXT_ALIGNS,
} from "@/lib/certificate-template";

export const COURSE_CATEGORIES = [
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
] as const;

export const COURSE_LEVELS = ["PEMULA", "MENENGAH", "MAHIR"] as const;
export const CARD_THEMES = ["CORAL", "LIME", "PURPLE"] as const;
export const PUBLISH_STATUSES = ["DRAFT", "PUBLISHED"] as const;
export const MATERIAL_TYPES = ["VIDEO", "ARTICLE", "QUIZ", "SLIDE"] as const;
export const VIDEO_SOURCES = ["LOCAL", "YOUTUBE"] as const;
export const PRICING_MODES = [
  "DISCOUNT_NOMINAL",
  "DISCOUNT_PERCENT",
  "FIXED",
] as const;
export const COUPON_TYPES = ["PERCENT", "NOMINAL"] as const;
export const COUPON_SCOPES = [
  "ALL",
  "SPECIFIC_COURSES",
  "SPECIFIC_PACKAGES",
] as const;

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

export const passwordField = z
  .string()
  .min(8, "Kata sandi minimal 8 karakter")
  .regex(passwordRegex, "Kata sandi harus berisi huruf dan angka");

export const emailField = z
  .string()
  .trim()
  .min(1, "Email wajib diisi")
  .regex(emailRegex, "Format email tidak valid");

export const courseSchema = z.object({
  title: z.string().trim().min(3, "Nama kelas minimal 3 karakter").max(140, "Nama kelas terlalu panjang"),
  category: z.enum(COURSE_CATEGORIES, { message: "Pilih kategori kelas" }),
  level: z.enum(COURSE_LEVELS, { message: "Pilih level kelas" }),
  price: z.coerce.number().int("Harga harus bilangan bulat").min(0, "Harga tidak boleh negatif"),
  discountPrice: z
    .union([
      z.null(),
      z.coerce
        .number()
        .int("Harga diskon harus bilangan bulat")
        .min(0, "Harga diskon tidak boleh negatif"),
    ])
    .optional(),
  status: z.enum(PUBLISH_STATUSES, { message: "Pilih status kelas" }),
  description: z.string().trim().min(10, "Deskripsi minimal 10 karakter").max(5000, "Deskripsi terlalu panjang"),
  cardTheme: z.enum(CARD_THEMES, { message: "Pilih tema kartu" }),
  certificateTemplateId: z
    .union([
      z.string().trim().min(1, "Template sertifikat tidak valid"),
      z.null(),
    ])
    .optional(),
});

export type CourseInput = z.infer<typeof courseSchema>;

const certFieldSchema = z.object({
  x: z.coerce.number().min(0, "Koordinat X tidak valid").max(5000, "Koordinat X tidak valid"),
  y: z.coerce.number().min(0, "Koordinat Y tidak valid").max(5000, "Koordinat Y tidak valid"),
  size: z.coerce.number().min(4, "Ukuran minimal 4").max(200, "Ukuran maksimal 200"),
  bgWidth: z.union([z.coerce.number().min(0, "Lebar penutup tidak valid").max(5000, "Lebar penutup maksimal 5000"), z.null()]).optional(),
  bgHeight: z.union([z.coerce.number().min(0, "Tinggi penutup tidak valid").max(5000, "Tinggi penutup maksimal 5000"), z.null()]).optional(),
});

export const certificateConfigSchema = z.object({
  certPrefix: z
    .string()
    .trim()
    .min(3, "Awalan kode sertifikat minimal 3 karakter")
    .max(30, "Awalan kode sertifikat maksimal 30 karakter")
    .regex(/^[A-Za-z0-9-]+$/, "Awalan kode hanya boleh berisi huruf, angka, dan tanda hubung")
    .transform((value) => value.toUpperCase()),
  name: certFieldSchema.optional(),
  course: certFieldSchema.optional(),
  date: certFieldSchema.optional(),
  code: certFieldSchema.optional(),
});

export type CertificateConfigInput = z.infer<typeof certificateConfigSchema>;

const certificateFieldLayoutSchema = z
  .object({
    visible: z.boolean(),
    xPercent: z.number().finite().min(0, "Posisi X minimal 0%").max(100, "Posisi X maksimal 100%"),
    yPercent: z.number().finite().min(0, "Posisi Y minimal 0%").max(100, "Posisi Y maksimal 100%"),
    maxWidthPercent: z
      .number()
      .finite()
      .min(5, "Lebar minimal 5%")
      .max(100, "Lebar maksimal 100%"),
    fontSizePx: z
      .number()
      .finite()
      .min(8, "Ukuran font minimal 8 px")
      .max(400, "Ukuran font maksimal 400 px"),
    fontFamily: z.enum(
      CERTIFICATE_FONT_FAMILIES as [string, ...string[]],
      { message: "Jenis font tidak didukung" },
    ),
    fontWeight: z.coerce
      .number()
      .int("Ketebalan font harus bilangan bulat")
      .min(100, "Ketebalan font tidak valid")
      .max(900, "Ketebalan font tidak valid"),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{6}$/, "Warna teks harus berformat hex #RRGGBB"),
    align: z.enum(CERTIFICATE_TEXT_ALIGNS as [string, ...string[]], {
      message: "Perataan teks tidak valid",
    }),
  })
  .superRefine((field, ctx) => {
    const allowed =
      CERTIFICATE_FONT_WEIGHTS[
        field.fontFamily as keyof typeof CERTIFICATE_FONT_WEIGHTS
      ];
    if (allowed && !allowed.includes(field.fontWeight)) {
      ctx.addIssue({
        code: "custom",
        path: ["fontWeight"],
        message: "Ketebalan font tidak tersedia untuk jenis font ini",
      });
    }
  });

const certificateLayoutSchema = z
  .object({
    version: z.literal(1).optional().default(1),
    fields: z.object({
      name: certificateFieldLayoutSchema,
      course: certificateFieldLayoutSchema,
      code: certificateFieldLayoutSchema,
      date: certificateFieldLayoutSchema,
    }),
  })
  .transform((value) => ({
    version: 1 as const,
    fields: {
      name: value.fields.name,
      course: value.fields.course,
      code: value.fields.code,
      date: value.fields.date,
    },
  }));

const certificateBackgroundSchema = z.object({
  bgImagePath: z
    .string()
    .trim()
    .min(1, "Unggah gambar background sertifikat terlebih dahulu")
    .max(400, "Path background terlalu panjang")
    .refine((value) => value.startsWith("templates/"), "Path background tidak valid"),
  bgWidth: z.coerce
    .number()
    .int("Lebar gambar harus bilangan bulat")
    .min(1, "Lebar gambar tidak valid")
    .max(4096, "Lebar gambar maksimal 4096 px"),
  bgHeight: z.coerce
    .number()
    .int("Tinggi gambar harus bilangan bulat")
    .min(1, "Tinggi gambar tidak valid")
    .max(4096, "Tinggi gambar maksimal 4096 px"),
  layoutConfig: certificateLayoutSchema,
});

export const certificateTemplateSchema = certificateBackgroundSchema.extend({
  name: z
    .string()
    .trim()
    .min(2, "Nama template minimal 2 karakter")
    .max(120, "Nama template maksimal 120 karakter"),
  courseIds: z
    .array(z.string().trim().min(1, "Kelas tidak valid"))
    .max(500, "Terlalu banyak kelas dipilih")
    .optional()
    .default([]),
  certPrefix: z
    .string()
    .trim()
    .max(30, "Awalan kode sertifikat maksimal 30 karakter")
    .optional()
    .default(""),
  isDefault: z.boolean().optional().default(false),
});

export type CertificateTemplateInput = z.infer<typeof certificateTemplateSchema>;

export const certificatePreviewSchema = certificateBackgroundSchema.extend({
  fieldTexts: z
    .object(
      Object.fromEntries(
        CERTIFICATE_FIELD_KEYS.map((key) => [key, z.string().max(500).optional()]),
      ) as Record<
        (typeof CERTIFICATE_FIELD_KEYS)[number],
        z.ZodOptional<z.ZodString>
      >,
    )
    .optional(),
});

export type CertificatePreviewInput = z.infer<typeof certificatePreviewSchema>;

export const certificateRegenerateSchema = z
  .object({
    certificateId: z.string().trim().min(1).optional(),
    all: z.boolean().optional().default(false),
  })
  .refine((value) => value.all || Boolean(value.certificateId), {
    message: "Pilih sertifikat yang ingin diregenerasi",
  });

export type CertificateRegenerateInput = z.infer<
  typeof certificateRegenerateSchema
>;

export const chapterSchema = z.object({
  title: z.string().trim().min(2, "Judul bab minimal 2 karakter").max(160, "Judul bab terlalu panjang"),
});

export const chapterUpdateSchema = z.object({
  title: z.string().trim().min(2, "Judul bab minimal 2 karakter").max(160, "Judul bab terlalu panjang").optional(),
  order: z.coerce.number().int().min(1).optional(),
});

export const chapterReorderSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1, "Urutan bab tidak valid"),
});

export const quizQuestionSchema = z.object({
  questionText: z.string().trim().min(3, "Teks soal minimal 3 karakter"),
  options: z
    .array(z.string().trim().min(1, "Semua pilihan jawaban wajib diisi"))
    .length(4, "Setiap soal harus memiliki 4 pilihan jawaban"),
  correctIndex: z.coerce.number().int().min(0).max(3),
  explanation: z.string().trim().max(1000, "Pembahasan terlalu panjang").optional().default(""),
});

export type QuizQuestionInput = z.infer<typeof quizQuestionSchema>;

export const materialBaseSchema = z.object({
  title: z.string().trim().min(2, "Judul materi minimal 2 karakter").max(180, "Judul materi terlalu panjang"),
  type: z.enum(MATERIAL_TYPES, { message: "Pilih tipe materi" }),
  order: z.coerce.number().int().min(1, "Urutan minimal 1"),
  isFreePreview: z.boolean().default(false),
  durationSeconds: z.union([z.coerce.number().int().min(0).max(86400 * 7), z.null()]).optional(),
});

export const packageSchema = z.object({
  title: z.string().trim().min(3, "Nama paket minimal 3 karakter").max(140, "Nama paket terlalu panjang"),
  tagline: z.string().trim().min(5, "Ringkasan minimal 5 karakter").max(200, "Ringkasan terlalu panjang"),
  description: z.string().trim().min(10, "Deskripsi minimal 10 karakter").max(5000, "Deskripsi terlalu panjang"),
  isFeatured: z.boolean().default(false),
  pricingMode: z.enum(PRICING_MODES, { message: "Pilih mode harga" }),
  priceValue: z.coerce.number().int("Nilai harga harus bilangan bulat").min(0, "Nilai harga tidak boleh negatif"),
  cardTheme: z.enum(CARD_THEMES, { message: "Pilih tema kartu" }),
  status: z.enum(PUBLISH_STATUSES, { message: "Pilih status paket" }),
  requirements: z.array(z.string().trim().min(1)).default([]),
  courseIds: z.array(z.string().min(1)).min(1, "Pilih minimal satu kelas dalam paket"),
});

export type PackageInput = z.infer<typeof packageSchema>;

export const couponSchema = z.object({
  promoCode: z
    .string()
    .trim()
    .min(3, "Kode promo minimal 3 karakter")
    .max(24, "Kode promo maksimal 24 karakter")
    .regex(/^[A-Za-z0-9]+$/, "Kode promo hanya boleh berisi huruf dan angka")
    .transform((value) => value.toUpperCase()),
  type: z.enum(COUPON_TYPES, { message: "Pilih jenis kupon" }),
  value: z.coerce.number().int("Nilai kupon harus bilangan bulat").min(1, "Nilai kupon minimal 1"),
  scope: z.enum(COUPON_SCOPES, { message: "Pilih cakupan kupon" }),
  targetIds: z.array(z.string().min(1)).default([]),
  minPurchase: z.coerce.number().int("Minimal belanja harus bilangan bulat").min(0, "Minimal belanja tidak boleh negatif"),
  validFrom: z.string().min(1, "Tanggal berlaku dari wajib diisi"),
  validUntil: z.string().min(1, "Tanggal berlaku sampai wajib diisi"),
  maxUsage: z.coerce.number().int("Maksimal pemakaian harus bilangan bulat").min(1, "Maksimal pemakaian minimal 1"),
  isActive: z.boolean().default(true),
});

export type CouponInput = z.infer<typeof couponSchema>;

export const bankAccountSchema = z.object({
  bankName: z.string().trim().min(2, "Nama bank minimal 2 karakter").max(50, "Nama bank terlalu panjang"),
  accountNumber: z
    .string()
    .trim()
    .min(3, "Nomor rekening minimal 3 karakter")
    .max(40, "Nomor rekening terlalu panjang")
    .regex(/^[0-9\s-]+$/, "Nomor rekening hanya boleh berisi angka, spasi, dan tanda hubung"),
  accountHolder: z.string().trim().min(2, "Atas nama minimal 2 karakter").max(120, "Atas nama terlalu panjang"),
  isActive: z.boolean().default(true),
});

export type BankAccountInput = z.infer<typeof bankAccountSchema>;

export const studentCreateSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120, "Nama terlalu panjang"),
  email: emailField,
  phone: z.string().trim().max(30, "Nomor telepon terlalu panjang").optional().default(""),
  city: z.string().trim().max(80, "Kota terlalu panjang").optional().default(""),
  password: passwordField,
});

export type StudentCreateInput = z.infer<typeof studentCreateSchema>;

export const studentUpdateSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120, "Nama terlalu panjang"),
  phone: z.string().trim().max(30, "Nomor telepon terlalu panjang").optional().default(""),
  city: z.string().trim().max(80, "Kota terlalu panjang").optional().default(""),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"], { message: "Status tidak valid" }),
});

export const adminCreateSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120, "Nama terlalu panjang"),
  email: emailField,
  phone: z.string().trim().max(30, "Nomor telepon terlalu panjang").optional().default(""),
  role: z.enum(["ADMIN", "SUPER_ADMIN"], { message: "Pilih peran admin" }),
  password: passwordField,
  sendEmail: z.boolean().default(true),
});

export type AdminCreateInput = z.infer<typeof adminCreateSchema>;

export const adminUpdateSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120, "Nama terlalu panjang"),
  email: emailField,
  phone: z.string().trim().max(30, "Nomor telepon terlalu panjang").optional().default(""),
  role: z.enum(["ADMIN", "SUPER_ADMIN"], { message: "Pilih peran admin" }),
  status: z.enum(["ACTIVE", "INACTIVE"], { message: "Status tidak valid" }),
  password: z
    .union([z.literal(""), passwordField])
    .optional()
    .default(""),
  sendEmail: z.boolean().default(false),
});

export type AdminUpdateInput = z.infer<typeof adminUpdateSchema>;

export const forumReplySchema = z.object({
  content: z.string().trim().min(2, "Balasan minimal 2 karakter").max(500, "Balasan maksimal 500 karakter"),
});

export const orderRejectSchema = z.object({
  reason: z.string().trim().min(3, "Alasan penolakan minimal 3 karakter").max(500, "Alasan terlalu panjang"),
});

export const refundProcessSchema = z.object({
  action: z.enum(["PROCESS", "COMPLETE", "REJECT"], { message: "Aksi refund tidak valid" }),
  approvedPercent: z
    .union([z.coerce.number().int("Persentase harus bilangan bulat").min(0, "Persentase minimal 0").max(100, "Persentase maksimal 100"), z.null()])
    .optional(),
  adminNote: z.string().trim().max(1000, "Catatan terlalu panjang").optional().default(""),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120, "Nama terlalu panjang"),
  phone: z.string().trim().max(30, "Nomor telepon terlalu panjang").optional().default(""),
  city: z.string().trim().max(80, "Kota terlalu panjang").optional().default(""),
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
  newPassword: passwordField,
  confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi"),
});

export const adminSettingsSchema = z.object({
  prefAdminNewOrder: z.boolean(),
  prefAdminPaymentReceived: z.boolean(),
  prefAdminDailySummary: z.boolean(),
});

export const reorderMaterialsSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});

export const supportMessageUpdateSchema = z.object({
  isResolved: z.boolean({ message: "Status pesan tidak valid" }),
});
