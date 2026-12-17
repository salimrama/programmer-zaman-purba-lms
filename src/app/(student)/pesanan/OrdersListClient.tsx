"use client";

import { useState } from "react";
import Link from "next/link";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  formatDateShortId,
  getOrderStatusMeta,
} from "@/lib/payment/order-utils";
import { formatRupiah } from "@/lib/utils";

export interface OrderListItem {
  invoiceNumber: string;
  productLabel: string;
  createdAt: string;
  status: string;
  bankName: string;
  accountHolder: string;
  totalAmount: number;
}

type TabValue = "all" | "verification" | "verified" | "other";

const TABS: Array<{ value: TabValue; label: string }> = [
  { value: "all", label: "Semua" },
  { value: "verification", label: "Menunggu verifikasi" },
  { value: "verified", label: "Terverifikasi" },
  { value: "other", label: "Ditolak / Kedaluwarsa / Refund" },
];

function matchesTab(order: OrderListItem, tab: TabValue) {
  switch (tab) {
    case "all":
      return true;
    case "verification":
      return order.status === "PENDING_VERIFICATION";
    case "verified":
      return order.status === "APPROVED";
    case "other":
      return [
        "REJECTED",
        "EXPIRED",
        "CANCELLED",
        "REFUND_REQUESTED",
        "REFUND_PROCESSING",
        "REFUNDED",
        "REFUND_REJECTED",
      ].includes(order.status);
  }
}

export interface OrderTabCounts {
  all: number;
  verification: number;
  verified: number;
  other: number;
}

export function OrdersListClient({
  orders,
  counts: serverCounts,
}: {
  orders: OrderListItem[];
  counts?: OrderTabCounts;
}) {
  const [activeTab, setActiveTab] = useState<TabValue>("all");

  const counts: Record<TabValue, number> = serverCounts ?? {
    all: orders.length,
    verification: orders.filter((order) =>
      matchesTab(order, "verification"),
    ).length,
    verified: orders.filter((order) => matchesTab(order, "verified")).length,
    other: orders.filter((order) => matchesTab(order, "other")).length,
  };

  return (
    <TabsPrimitive.Root
      value={activeTab}
      onValueChange={(value) => setActiveTab(value as TabValue)}
      className="mt-6"
    >
      <TabsPrimitive.List
        aria-label="Filter status pesanan"
        className="flex flex-wrap items-center gap-2"
      >
        {TABS.map((tab) => (
          <TabsPrimitive.Trigger
            key={tab.value}
            value={tab.value}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-subtle bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink data-[state=active]:border-ink data-[state=active]:bg-ink data-[state=active]:text-surface"
          >
            {tab.label}
            <span className="text-xs font-semibold opacity-80">
              {counts[tab.value]}
            </span>
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>

      {TABS.map((tab) => {
        const filtered = orders.filter((order) => matchesTab(order, tab.value));
        return (
          <TabsPrimitive.Content
            key={tab.value}
            value={tab.value}
            className="mt-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {filtered.length === 0 ? (
              <EmptyState
                title={
                  tab.value === "all"
                    ? "Belum ada pesanan"
                    : "Tidak ada pesanan di tab ini"
                }
                description={
                  tab.value === "all"
                    ? "Riwayat pembelian kelas dan paketmu akan tersimpan di sini."
                    : "Pilih tab Semua untuk melihat seluruh riwayat pesananmu."
                }
                action={
                  tab.value === "all" ? (
                    <Link
                      href="/paket"
                      className={buttonVariants({
                        variant: "coral",
                        size: "md",
                      })}
                    >
                      Lihat paket
                    </Link>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      onClick={() => setActiveTab("all")}
                    >
                      Lihat semua pesanan
                    </Button>
                  )
                }
              />
            ) : (
              <ul className="space-y-3">
                {filtered.map((order) => {
                  const statusMeta = getOrderStatusMeta(order.status);
                  return (
                    <li
                      key={order.invoiceNumber}
                      className="rounded-2xl border-[1.5px] border-ink bg-surface p-4 shadow-hard sm:p-5"
                    >
                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] lg:items-center">
                        <div className="min-w-0">
                          <h3 className="font-serif text-xl font-semibold tracking-tight text-ink">
                            <Link
                              href={`/pesanan/${order.invoiceNumber}`}
                              className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                            >
                              {order.productLabel}
                            </Link>
                          </h3>
                          <p className="mt-1 text-xs text-muted">
                            {order.invoiceNumber} ·{" "}
                            {formatDateShortId(order.createdAt)}
                          </p>
                        </div>

                        <div className="text-sm">
                          <p className="font-medium text-ink">
                            Transfer bank {order.bankName}
                          </p>
                          <p className="text-xs text-muted">
                            a.n. {order.accountHolder}
                          </p>
                        </div>

                        <div className="text-sm">
                          <p className="font-sans text-lg font-bold tracking-tight text-ink">
                            {formatRupiah(order.totalAmount)}
                          </p>
                          <p className="text-xs text-muted">Total bayar</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 lg:justify-end">
                          <Badge
                            variant={statusMeta.badgeVariant}
                            className="whitespace-nowrap"
                          >
                            {statusMeta.label}
                          </Badge>
                          <Link
                            href={`/pesanan/${order.invoiceNumber}`}
                            aria-label={`Lihat detail pesanan ${order.invoiceNumber}`}
                            className={buttonVariants({
                              variant: "surface",
                              size: "sm",
                              className: "px-4 font-semibold",
                            })}
                          >
                            Lihat detail
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </TabsPrimitive.Content>
        );
      })}
    </TabsPrimitive.Root>
  );
}
