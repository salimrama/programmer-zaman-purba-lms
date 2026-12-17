"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Percent,
} from "lucide-react";
import { toast } from "sonner";
import { Button, EmptyState } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
  timeLabel: string;
}

export interface NotificationListProps {
  initialItems: NotificationItem[];
}

type NotificationIconMeta = {
  Icon: typeof Bell;
  className: string;
};

function getNotificationMeta(title: string): NotificationIconMeta {
  const lower = title.toLowerCase();
  if (lower.includes("sertifikat")) {
    return { Icon: Award, className: "bg-lime text-ink" };
  }
  if (
    lower.includes("pembayaran") ||
    lower.includes("pesanan") ||
    lower.includes("akses")
  ) {
    return { Icon: CheckCircle2, className: "bg-lime text-ink" };
  }
  if (lower.includes("promo") || lower.includes("kupon") || lower.includes("diskon")) {
    return { Icon: Percent, className: "bg-purple text-ink" };
  }
  if (lower.includes("kelas") || lower.includes("materi")) {
    return { Icon: BookOpen, className: "bg-coral text-ink" };
  }
  if (lower.includes("balas") || lower.includes("forum") || lower.includes("diskusi")) {
    return { Icon: MessageCircle, className: "bg-purple text-ink" };
  }
  return { Icon: Bell, className: "bg-lime text-ink" };
}

export function NotificationList({ initialItems }: NotificationListProps) {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>(initialItems);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingIds, setMarkingIds] = useState<Set<string>>(new Set());

  const unreadCount = items.filter((item) => !item.isRead).length;

  function markLocalRead(id?: string) {
    setItems((current) =>
      current.map((item) =>
        id === undefined || item.id === id
          ? { ...item, isRead: true }
          : item,
      ),
    );
  }

  async function markRead(id: string, silent = false) {
    if (markingIds.has(id)) {
      return;
    }
    setMarkingIds((current) => new Set(current).add(id));
    try {
      const response = await fetch("/api/profile/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        keepalive: true,
        body: JSON.stringify({ id }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { success?: boolean; error?: string }
        | null;
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Gagal menandai notifikasi");
      }
      markLocalRead(id);
      if (!silent) {
        toast.success("Notifikasi ditandai sudah dibaca");
        router.refresh();
      }
    } catch (error) {
      if (!silent) {
        toast.error("Gagal menandai notifikasi", {
          description:
            error instanceof Error ? error.message : "Coba lagi sebentar.",
        });
      }
    } finally {
      setMarkingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  async function markAllRead() {
    if (markingAll || unreadCount === 0) {
      return;
    }
    setMarkingAll(true);
    try {
      const response = await fetch("/api/profile/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ all: true }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { success?: boolean; error?: string }
        | null;
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error ?? "Gagal menandai semua notifikasi");
      }
      markLocalRead();
      toast.success("Semua notifikasi ditandai sudah dibaca");
      router.refresh();
    } catch (error) {
      toast.error("Gagal menandai semua notifikasi", {
        description:
          error instanceof Error ? error.message : "Coba lagi sebentar.",
      });
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">
          {unreadCount > 0
            ? `${unreadCount} notifikasi belum dibaca`
            : "Semua notifikasi sudah dibaca"}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void markAllRead()}
          disabled={unreadCount === 0 || markingAll}
        >
          {markingAll ? (
            <>
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              Memproses...
            </>
          ) : (
            "Tandai semua dibaca"
          )}
        </Button>
      </div>

      {items.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title="Belum ada notifikasi"
            description="Pemberitahuan tentang kelas, pesanan, dan sertifikat akan muncul di sini."
          />
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-subtle overflow-hidden rounded-2xl border-[1.5px] border-ink bg-surface shadow-hard">
          {items.map((item) => {
            const { Icon, className } = getNotificationMeta(item.title);
            const isMarking = markingIds.has(item.id);
            const safeLink =
              item.link && item.link.startsWith("/") ? item.link : null;

            return (
              <li
                key={item.id}
                className="flex flex-wrap items-start gap-3.5 px-4 py-4 sm:flex-nowrap sm:px-5"
              >
                <span
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink",
                    className,
                  )}
                >
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </span>

                <div className="min-w-0 flex-1">
                  {safeLink ? (
                    <Link
                      href={safeLink}
                      onClick={() => {
                        if (!item.isRead) {
                          void markRead(item.id, true);
                        }
                      }}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    <p
                      className={cn(
                        "text-sm text-ink",
                        item.isRead ? "font-medium" : "font-semibold",
                      )}
                    >
                      {item.title}
                    </p>
                  )}
                  <p className="mt-0.5 text-sm text-muted">{item.message}</p>

                  {!item.isRead && (
                    <button
                      type="button"
                      disabled={isMarking}
                      onClick={() => void markRead(item.id)}
                      className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isMarking ? (
                        <Loader2
                          aria-hidden="true"
                          className="h-3.5 w-3.5 animate-spin"
                        />
                      ) : (
                        <Check aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                      Tandai dibaca
                    </button>
                  )}
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <time
                    dateTime={item.createdAt}
                    suppressHydrationWarning
                    className="text-[11px] text-muted"
                  >
                    {item.timeLabel}
                  </time>
                  {!item.isRead && (
                    <span
                      aria-label="Belum dibaca"
                      className="h-2 w-2 rounded-full bg-coral"
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
