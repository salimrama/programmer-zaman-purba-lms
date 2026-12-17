import type { Prisma } from "@/generated/prisma/client";
import { formatDateId } from "@/lib/utils";

export type StatusBadgeVariant =
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "lime"
  | "coral"
  | "purple"
  | "dark";

export interface OrderStatusMeta {
  label: string;
  badgeVariant: StatusBadgeVariant;
}

const ORDER_STATUS_META: Record<string, OrderStatusMeta> = {
  PENDING_PAYMENT: {
    label: "Menunggu pembayaran",
    badgeVariant: "warning",
  },
  PENDING_VERIFICATION: {
    label: "Menunggu verifikasi",
    badgeVariant: "warning",
  },
  APPROVED: {
    label: "Terverifikasi",
    badgeVariant: "success",
  },
  REJECTED: {
    label: "Ditolak",
    badgeVariant: "danger",
  },
  EXPIRED: {
    label: "Kedaluwarsa",
    badgeVariant: "neutral",
  },
  CANCELLED: {
    label: "Dibatalkan",
    badgeVariant: "neutral",
  },
  REFUND_REQUESTED: {
    label: "Refund diajukan",
    badgeVariant: "warning",
  },
  REFUND_PROCESSING: {
    label: "Refund diproses",
    badgeVariant: "warning",
  },
  REFUNDED: {
    label: "Refund selesai",
    badgeVariant: "neutral",
  },
  REFUND_REJECTED: {
    label: "Refund ditolak",
    badgeVariant: "danger",
  },
};

const REFUND_STATUS_META: Record<string, OrderStatusMeta> = {
  PENDING_REVIEW: {
    label: "Menunggu review",
    badgeVariant: "warning",
  },
  PROCESSING: {
    label: "Sedang diproses",
    badgeVariant: "warning",
  },
  COMPLETED: {
    label: "Selesai",
    badgeVariant: "success",
  },
  REJECTED: {
    label: "Ditolak",
    badgeVariant: "danger",
  },
};

export function getOrderStatusMeta(status: string): OrderStatusMeta {
  return (
    ORDER_STATUS_META[status] ?? {
      label: status,
      badgeVariant: "neutral",
    }
  );
}

export function getRefundStatusMeta(status: string): OrderStatusMeta {
  return (
    REFUND_STATUS_META[status] ?? {
      label: status,
      badgeVariant: "neutral",
    }
  );
}

export function getEffectiveOrderStatus(
  status: string,
  expiresAt: Date | string,
  now: Date = new Date(),
): string {
  if (status !== "PENDING_PAYMENT") {
    return status;
  }
  const expiry = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (!Number.isNaN(expiry.getTime()) && now.getTime() > expiry.getTime()) {
    return "EXPIRED";
  }
  return status;
}

export interface TimelineLog {
  event: string;
  timestamp: string;
  note?: string;
}

export function parseTimelineLogs(value: unknown): TimelineLog[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const logs: TimelineLog[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as Record<string, unknown>;
    if (
      typeof record.event !== "string" ||
      typeof record.timestamp !== "string"
    ) {
      continue;
    }
    const log: TimelineLog = {
      event: record.event,
      timestamp: record.timestamp,
    };
    if (typeof record.note === "string" && record.note.trim().length > 0) {
      log.note = record.note;
    }
    logs.push(log);
  }
  return logs;
}

export function appendTimelineLog(
  existing: unknown,
  ...newLogs: TimelineLog[]
): Prisma.InputJsonValue {
  const logs = [...parseTimelineLogs(existing), ...newLogs];
  return logs as unknown as Prisma.InputJsonValue;
}

export function formatProductLabel(
  productType: "course" | "package",
  title: string,
) {
  const trimmed = title.trim();
  if (productType === "course") {
    return `Kelas ${trimmed}`;
  }
  return /^paket\b/i.test(trimmed) ? trimmed : `Paket ${trimmed}`;
}

export function formatDateTimeId(value: Date | string) {
  return `${formatDateId(value, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })} WIB`;
}

export function formatDateShortId(value: Date | string) {
  return formatDateId(value, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
}

export function buildFileUrl(relativePath: string | null | undefined) {
  if (!relativePath) {
    return null;
  }
  const encodedPath = relativePath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/api/files/${encodedPath}`;
}

export function calculateRecommendedRefundPercent(progressPercent: number) {
  if (progressPercent <= 0) {
    return 100;
  }
  if (progressPercent <= 20) {
    return 50;
  }
  return 0;
}

export interface RefundEligibilityInput {
  status: string;
  verifiedAt: Date | null;
  hasRefund: boolean;
  now?: Date;
}

export interface RefundEligibility {
  eligible: boolean;
  reason: string | null;
  deadline: Date | null;
  hoursRemaining: number | null;
}

export function getRefundEligibility(
  input: RefundEligibilityInput,
): RefundEligibility {
  const now = input.now ?? new Date();
  const deadline = input.verifiedAt
    ? new Date(input.verifiedAt.getTime() + 24 * 60 * 60 * 1000)
    : null;

  if (input.hasRefund) {
    return {
      eligible: false,
      reason: "Pengajuan refund untuk pesanan ini sudah pernah dikirim.",
      deadline,
      hoursRemaining: null,
    };
  }

  if (input.status !== "APPROVED") {
    return {
      eligible: false,
      reason:
        "Refund hanya dapat diajukan untuk pesanan yang sudah terverifikasi.",
      deadline,
      hoursRemaining: null,
    };
  }

  if (!deadline) {
    return {
      eligible: false,
      reason: "Waktu verifikasi pesanan belum tercatat. Hubungi admin.",
      deadline: null,
      hoursRemaining: null,
    };
  }

  if (now.getTime() > deadline.getTime()) {
    return {
      eligible: false,
      reason:
        "Batas pengajuan refund 24 jam setelah pembayaran diverifikasi sudah lewat.",
      deadline,
      hoursRemaining: null,
    };
  }

  const remainingMs = deadline.getTime() - now.getTime();
  return {
    eligible: true,
    reason: null,
    deadline,
    hoursRemaining: Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000))),
  };
}
