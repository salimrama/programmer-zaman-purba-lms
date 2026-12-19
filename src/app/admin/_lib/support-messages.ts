import type { Prisma } from "@/generated/prisma/client";
import {
  CONTACT_CATEGORIES,
  isContactCategory,
} from "@/app/(public)/_lib/contact";
import { formatDateTimeId } from "@/app/admin/_lib/format";
import { prisma } from "@/lib/db";

export const SUPPORT_MESSAGE_PAGE_SIZE = 10;
export const SUPPORT_MESSAGE_MAX_PAGE_SIZE = 50;

export type SupportMessageStatusFilter = "all" | "open" | "resolved";

export interface SupportMessageFilters {
  q: string;
  category: string;
  status: SupportMessageStatusFilter;
}

export const SUPPORT_MESSAGE_CATEGORY_FILTERS = ["all", ...CONTACT_CATEGORIES];

export interface SupportMessageUserSummary {
  id: string;
  code: string;
  name: string;
  email: string;
}

export interface SupportMessageRow {
  id: string;
  userId: string | null;
  senderName: string;
  senderEmail: string;
  category: string;
  message: string;
  isResolved: boolean;
  createdAt: string;
  createdAtLabel: string;
  user: SupportMessageUserSummary | null;
}

export interface SupportMessageKpi {
  total: number;
  unresolvedCount: number;
  resolvedCount: number;
}

export interface SupportMessageInboxResult {
  items: SupportMessageRow[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  kpi: SupportMessageKpi;
}

export interface SupportMessageRecord {
  id: string;
  userId: string | null;
  senderName: string;
  senderEmail: string;
  category: string;
  message: string;
  isResolved: boolean;
  createdAt: Date;
  user?: SupportMessageUserSummary | null;
}

export function firstQueryValue(value: unknown): string {
  if (Array.isArray(value)) {
    const first = value[0];
    return typeof first === "string" ? first : "";
  }
  return typeof value === "string" ? value : "";
}

export function normalizeSupportMessageFilters(input: {
  q?: unknown;
  category?: unknown;
  status?: unknown;
}): SupportMessageFilters {
  const q = firstQueryValue(input.q).trim().slice(0, 120);
  const rawCategory = firstQueryValue(input.category).trim();
  const rawStatus = firstQueryValue(input.status).trim();

  const category =
    rawCategory === "all" || isContactCategory(rawCategory)
      ? rawCategory
      : "all";
  const status: SupportMessageStatusFilter =
    rawStatus === "open" || rawStatus === "resolved" ? rawStatus : "all";

  return { q, category, status };
}

export function parseSupportMessagePage(value: unknown): number {
  const parsed = Number(firstQueryValue(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function parseSupportMessagePageSize(value: unknown): number {
  const raw = firstQueryValue(value).trim();
  if (!raw) {
    return SUPPORT_MESSAGE_PAGE_SIZE;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return SUPPORT_MESSAGE_PAGE_SIZE;
  }
  return Math.min(parsed, SUPPORT_MESSAGE_MAX_PAGE_SIZE);
}

export function buildSupportMessageWhere(
  filters: SupportMessageFilters,
): Prisma.SupportMessageWhereInput {
  const where: Prisma.SupportMessageWhereInput = {};

  if (filters.q) {
    where.OR = [
      { senderName: { contains: filters.q, mode: "insensitive" } },
      { senderEmail: { contains: filters.q, mode: "insensitive" } },
      { message: { contains: filters.q, mode: "insensitive" } },
    ];
  }
  if (filters.category !== "all") {
    where.category = filters.category;
  }
  if (filters.status === "open") {
    where.isResolved = false;
  } else if (filters.status === "resolved") {
    where.isResolved = true;
  }

  return where;
}

export function toSupportMessageRow(
  record: SupportMessageRecord,
): SupportMessageRow {
  return {
    id: record.id,
    userId: record.userId,
    senderName: record.senderName,
    senderEmail: record.senderEmail,
    category: record.category,
    message: record.message,
    isResolved: record.isResolved,
    createdAt: record.createdAt.toISOString(),
    createdAtLabel: formatDateTimeId(record.createdAt),
    user: record.user ?? null,
  };
}

export async function fetchSupportMessageInbox(options: {
  filters: SupportMessageFilters;
  page?: number;
  pageSize?: number;
}): Promise<SupportMessageInboxResult> {
  const pageSize = Math.min(
    Math.max(1, options.pageSize ?? SUPPORT_MESSAGE_PAGE_SIZE),
    SUPPORT_MESSAGE_MAX_PAGE_SIZE,
  );
  const where = buildSupportMessageWhere(options.filters);

  const [total, unresolvedCount, resolvedCount, filteredTotal] =
    await Promise.all([
      prisma.supportMessage.count(),
      prisma.supportMessage.count({ where: { isResolved: false } }),
      prisma.supportMessage.count({ where: { isResolved: true } }),
      prisma.supportMessage.count({ where }),
    ]);

  const totalPages = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const page = Math.min(Math.max(1, options.page ?? 1), totalPages);

  const messages = await prisma.supportMessage.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      user: {
        select: { id: true, code: true, name: true, email: true },
      },
    },
  });

  return {
    items: messages.map(toSupportMessageRow),
    page,
    pageSize,
    total: filteredTotal,
    totalPages,
    kpi: { total, unresolvedCount, resolvedCount },
  };
}
