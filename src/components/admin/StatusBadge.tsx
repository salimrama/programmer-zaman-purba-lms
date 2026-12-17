import { Badge, type BadgeVariant } from "@/components/ui";
import { cn } from "@/lib/utils";

const STATUS_MAP: Record<string, { label: string; variant: BadgeVariant }> = {
  PENDING_PAYMENT: { label: "Menunggu pembayaran", variant: "warning" },
  PENDING_VERIFICATION: { label: "Menunggu verifikasi", variant: "warning" },
  APPROVED: { label: "Disetujui", variant: "success" },
  REJECTED: { label: "Ditolak", variant: "danger" },
  EXPIRED: { label: "Kedaluwarsa", variant: "neutral" },
  CANCELLED: { label: "Dibatalkan", variant: "neutral" },
  REFUND_REQUESTED: { label: "Refund diminta", variant: "warning" },
  REFUND_PROCESSING: { label: "Refund diproses", variant: "warning" },
  REFUNDED: { label: "Direfund", variant: "neutral" },
  REFUND_REJECTED: { label: "Refund ditolak", variant: "danger" },
  PENDING_REVIEW: { label: "Menunggu review", variant: "warning" },
  PROCESSING: { label: "Diproses", variant: "warning" },
  COMPLETED: { label: "Selesai", variant: "success" },
  ACTIVE: { label: "Aktif", variant: "success" },
  INACTIVE: { label: "Nonaktif", variant: "neutral" },
  SUSPENDED: { label: "Ditangguhkan", variant: "danger" },
  REVOKED: { label: "Dicabut", variant: "danger" },
  DRAFT: { label: "Draft", variant: "warning" },
  PUBLISHED: { label: "Terbit", variant: "success" },
  PENDING: { label: "Menunggu", variant: "warning" },
  SENT: { label: "Terkirim", variant: "success" },
  FAILED: { label: "Gagal", variant: "danger" },
  ADMIN: { label: "Admin", variant: "neutral" },
  SUPER_ADMIN: { label: "Admin utama", variant: "dark" },
  STUDENT: { label: "Siswa", variant: "neutral" },
  PERCENT: { label: "Persen", variant: "neutral" },
  NOMINAL: { label: "Nominal", variant: "neutral" },
};

export interface StatusBadgeProps {
  value: string;
  label?: string;
  variant?: BadgeVariant;
  className?: string;
}

export function StatusBadge({
  value,
  label,
  variant,
  className,
}: StatusBadgeProps) {
  const mapped = STATUS_MAP[value] ?? {
    label: value,
    variant: "neutral" as BadgeVariant,
  };
  return (
    <Badge
      variant={variant ?? mapped.variant}
      className={cn("whitespace-nowrap", className)}
    >
      {label ?? mapped.label}
    </Badge>
  );
}
