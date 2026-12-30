import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { Role, UserStatus } from "../src/generated/prisma/enums";
import type { Prisma } from "../src/generated/prisma/client";
import { prisma } from "../src/lib/db";
import { generateCode } from "../src/lib/sequence";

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
const DEV_DEFAULT_POSTGRES_PASSWORD = "dev_only_postgres_password";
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

async function ensureAdminAccount(
  tx: Prisma.TransactionClient,
  input: {
    name: string;
    email: string;
    password: string;
  },
) {
  const email = input.email.trim().toLowerCase();
  const existing = await tx.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    console.log(
      `[seed] Akun admin sudah ada, dilewati agar perubahan admin tetap aman: ${email}`,
    );
    return existing.id;
  }

  const passwordHash = await hashPassword(input.password);
  const code = await generateCode("ADM", { tx });
  const created = await tx.user.create({
    data: {
      code,
      name: input.name,
      email,
      emailVerified: true,
      role: Role.SUPER_ADMIN,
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
    const postgresPassword = process.env.POSTGRES_PASSWORD;
    if (
      postgresPassword &&
      postgresPassword === DEV_DEFAULT_POSTGRES_PASSWORD
    ) {
      throw new Error(
        "POSTGRES_PASSWORD masih memakai nilai default .env.example. Ganti POSTGRES_PASSWORD dan DATABASE_URL dengan kata sandi database yang kuat sebelum seeding produksi.",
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

  const adminId = await prisma.$transaction(
    async (tx) =>
      ensureAdminAccount(tx, {
        name: adminName,
        email: adminEmail,
        password: adminPassword,
      }),
    { timeout: 120_000, maxWait: 10_000 },
  );

  console.log(
    `Seeding selesai: akun admin ${adminEmail} siap (mode kosongan, tanpa data demo), admin id ${adminId}`,
  );
}

main()
  .catch((error) => {
    console.error("Seeding gagal:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
