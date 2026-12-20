import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin, twoFactor } from "better-auth/plugins";
import { adminAc, defaultAc, userAc } from "better-auth/plugins/admin/access";
import { prisma } from "@/lib/db";
import { generateCode } from "@/lib/sequence";

const adminRoles = ["ADMIN", "SUPER_ADMIN"];

const adminRestrictedAc = defaultAc.newRole({
  user: ["list", "get", "update"],
  session: ["list", "revoke"],
});

const isBuildPhase =
  process.env.NEXT_PHASE === "phase-production-build" ||
  process.env.npm_lifecycle_event === "build";
const configuredAuthSecret = process.env.BETTER_AUTH_SECRET;
if (configuredAuthSecret && configuredAuthSecret.length < 32) {
  console.warn(
    "[auth] Peringatan: BETTER_AUTH_SECRET kurang dari 32 karakter. Gunakan hasil `openssl rand -base64 32` untuk setup yang aman.",
  );
}
const authSecret =
  configuredAuthSecret ||
  (isBuildPhase
    ? "build-phase-only-placeholder-secret-32-chars"
    : undefined);

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: authSecret,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: false,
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
        input: true,
      },
      city: {
        type: "string",
        required: false,
        input: true,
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
        input: true,
        defaultValue: true,
      },
      prefPromo: {
        type: "boolean",
        required: false,
        input: true,
        defaultValue: false,
      },
      prefAdminNewOrder: {
        type: "boolean",
        required: false,
        input: true,
        defaultValue: true,
      },
      prefAdminPaymentReceived: {
        type: "boolean",
        required: false,
        input: true,
        defaultValue: true,
      },
      prefAdminDailySummary: {
        type: "boolean",
        required: false,
        input: true,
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
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
