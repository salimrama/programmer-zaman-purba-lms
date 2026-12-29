import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin, emailOTP, twoFactor } from "better-auth/plugins";
import { adminAc, defaultAc, userAc } from "better-auth/plugins/admin/access";
import { prisma } from "@/lib/db";
import { sendTemplateEmail } from "@/lib/mailer";
import { generateCode } from "@/lib/sequence";

const adminRoles = ["ADMIN", "SUPER_ADMIN"];

const DEV_DEFAULT_AUTH_SECRET =
  "DEV_ONLY_CHANGE_IN_PRODUCTION_4f8a2c9e1b7d6a3f5c0e9b2d7a4f6c1e";
const allowInsecureDevDefaults =
  process.env.ALLOW_INSECURE_DEV_DEFAULTS === "true";

const adminRestrictedAc = defaultAc.newRole({
  user: ["list", "get", "update"],
  session: ["list", "revoke"],
});

const isBuildPhase =
  process.env.NEXT_PHASE === "phase-production-build" ||
  process.env.npm_lifecycle_event === "build";
const isProductionRuntime =
  process.env.NODE_ENV === "production" && !isBuildPhase;
const configuredAuthSecret = process.env.BETTER_AUTH_SECRET?.trim() || undefined;
const configuredAuthUrl = process.env.BETTER_AUTH_URL?.trim() || undefined;

function parseHttpUrl(value: string | undefined): URL | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function isLocalHostname(hostname: string) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1" ||
    normalized.endsWith(".localhost")
  );
}

function isWeakOrPlaceholderSecret(value: string) {
  const lower = value.toLowerCase();
  return (
    value.length < 32 ||
    /[<>]/.test(value) ||
    /DEV_ONLY_|CHANGE_IN_PRODUCTION|ganti[-_ ]?(dengan|secret|password)|change[-_ ]?me|changeme|placeholder|contoh|example|dummy|secret[-_ ]?here|your[-_ ]?secret|minimal[-_ ]?32|acak[-_ ]?minimal/.test(
      lower,
    ) ||
    new Set(value).size < 8
  );
}

function isDevDefaultAuthSecret(value: string) {
  return (
    value === DEV_DEFAULT_AUTH_SECRET ||
    /DEV_ONLY_|CHANGE_IN_PRODUCTION|ganti-dengan|</i.test(value)
  );
}

const parsedAuthUrl = parseHttpUrl(configuredAuthUrl);

if (isProductionRuntime && !allowInsecureDevDefaults) {
  if (!configuredAuthSecret) {
    throw new Error(
      "BETTER_AUTH_SECRET wajib diisi di .env untuk produksi. Gunakan secret acak minimal 32 karakter (openssl rand -base64 32).",
    );
  }
  if (isDevDefaultAuthSecret(configuredAuthSecret)) {
    throw new Error(
      "BETTER_AUTH_SECRET masih memakai nilai default .env.example atau penanda placeholder pengembangan. Untuk produksi, ganti dengan secret acak minimal 32 karakter (openssl rand -base64 32).",
    );
  }
  if (isWeakOrPlaceholderSecret(configuredAuthSecret)) {
    throw new Error(
      "BETTER_AUTH_SECRET masih memakai placeholder atau terlalu lemah. Gunakan secret acak minimal 32 karakter (openssl rand -base64 32).",
    );
  }
  if (configuredAuthUrl) {
    if (!parsedAuthUrl) {
      throw new Error(
        "BETTER_AUTH_URL tidak valid. Gunakan URL lengkap http(s)://host tanpa slash akhir.",
      );
    }
    if (
      !isLocalHostname(parsedAuthUrl.hostname) &&
      parsedAuthUrl.protocol !== "https:"
    ) {
      throw new Error(
        "BETTER_AUTH_URL untuk host non-local di produksi wajib memakai https://.",
      );
    }
  }
} else if (
  configuredAuthSecret &&
  !allowInsecureDevDefaults &&
  isWeakOrPlaceholderSecret(configuredAuthSecret)
) {
  console.warn(
    "[auth] Peringatan: BETTER_AUTH_SECRET masih lemah/placeholder atau kurang dari 32 karakter. Gunakan hasil `openssl rand -base64 32` untuk setup yang aman.",
  );
} else if (isProductionRuntime && allowInsecureDevDefaults) {
  console.warn(
    "[auth] Peringatan: ALLOW_INSECURE_DEV_DEFAULTS=true aktif (khusus pengembangan lokal). Jangan gunakan pengaturan ini di produksi.",
  );
}

const useSecureCookies = parsedAuthUrl
  ? parsedAuthUrl.protocol === "https:" ||
    (process.env.NODE_ENV === "production" &&
      !isLocalHostname(parsedAuthUrl.hostname))
  : process.env.NODE_ENV === "production" && !isBuildPhase;

const authSecret =
  configuredAuthSecret ||
  (isBuildPhase
    ? "build-phase-only-placeholder-secret-32-chars"
    : undefined);

function getAppBaseUrl(request?: Request) {
  if (configuredAuthUrl) {
    return configuredAuthUrl.replace(/\/+$/, "");
  }
  if (request) {
    try {
      return new URL(request.url).origin;
    } catch {
      return "";
    }
  }
  return "";
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: authSecret,
  baseURL: configuredAuthUrl,
  advanced: {
    useSecureCookies,
  },
  emailVerification: {
    sendOnSignUp: false,
    sendOnSignIn: false,
    autoSignInAfterVerification: true,
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, token }, request) => {
      const baseUrl = getAppBaseUrl(request);
      const resetUrl = baseUrl
        ? `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`
        : `/reset-password?token=${encodeURIComponent(token)}`;
      try {
        const result = await sendTemplateEmail("password_reset", user.email, {
          email: user.email,
          name: user.name ?? "",
          resetUrl,
        });
        if (!result.success) {
          console.error(
            "[auth] Gagal mengantrekan email reset kata sandi.",
          );
        }
      } catch (error) {
        console.error(
          "[auth] Gagal memproses email reset kata sandi:",
          error instanceof Error ? error.message : "kesalahan tidak diketahui",
        );
      }
    },
  },
  user: {
    additionalFields: {
      code: {
        type: "string",
        required: false,
        input: false,
      },
      phone: {
        type: "string",
        required: false,
        input: false,
      },
      city: {
        type: "string",
        required: false,
        input: false,
      },
      status: {
        type: "string",
        required: false,
        input: false,
        defaultValue: "ACTIVE",
      },
      onboardingData: {
        type: "json",
        required: false,
        input: false,
      },
      prefWeeklySummary: {
        type: "boolean",
        required: false,
        input: false,
        defaultValue: true,
      },
      prefPromo: {
        type: "boolean",
        required: false,
        input: false,
        defaultValue: false,
      },
      prefAdminNewOrder: {
        type: "boolean",
        required: false,
        input: false,
        defaultValue: true,
      },
      prefAdminPaymentReceived: {
        type: "boolean",
        required: false,
        input: false,
        defaultValue: true,
      },
      prefAdminDailySummary: {
        type: "boolean",
        required: false,
        input: false,
        defaultValue: false,
      },
      lastActiveAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const roleValue =
            typeof user.role === "string" ? user.role.toUpperCase() : "STUDENT";
          const family = adminRoles.includes(roleValue) ? "ADM" : "SIS";
          const code = await generateCode(family);
          return {
            data: {
              ...user,
              code,
            },
          };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { status: true, banned: true },
          });
          if (!user || user.status !== "ACTIVE" || user.banned) {
            throw APIError.from("FORBIDDEN", {
              message:
                "Akun kamu sedang tidak aktif. Hubungi admin untuk mengaktifkan kembali.",
              code: "ACCOUNT_INACTIVE",
            });
          }
        },
      },
    },
  },
  plugins: [
    admin({
      defaultRole: "STUDENT",
      adminRoles,
      roles: {
        STUDENT: userAc,
        ADMIN: adminRestrictedAc,
        SUPER_ADMIN: adminAc,
      },
    }),
    twoFactor({
      issuer: "Programmer Zaman Purba",
    }),
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      sendVerificationOnSignUp: false,
      overrideDefaultEmailVerification: true,
      rateLimit: {
        window: 60,
        max: 10,
      },
      sendVerificationOTP: async ({ email, otp, type }) => {
        if (type !== "email-verification") {
          return;
        }
        try {
          const result = await sendTemplateEmail(
            "email_verification_otp",
            email,
            { otp },
          );
          if (!result.success) {
            console.error(
              "[auth] Gagal mengantrekan email kode verifikasi OTP.",
            );
          }
        } catch (error) {
          console.error(
            "[auth] Gagal memproses email kode verifikasi OTP:",
            error instanceof Error ? error.message : "kesalahan tidak diketahui",
          );
        }
      },
    }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
