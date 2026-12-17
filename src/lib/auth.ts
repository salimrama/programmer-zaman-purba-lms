import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin, twoFactor } from "better-auth/plugins";
import { adminAc, userAc } from "better-auth/plugins/admin/access";
import { prisma } from "@/lib/db";
import { generateCode } from "@/lib/sequence";

const adminRoles = ["ADMIN", "SUPER_ADMIN"];

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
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
  },
  plugins: [
    admin({
      defaultRole: "STUDENT",
      adminRoles,
      roles: {
        STUDENT: userAc,
        ADMIN: adminAc,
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
