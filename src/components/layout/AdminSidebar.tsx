"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  ExternalLink,
  History,
  Landmark,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Package,
  Receipt,
  Settings,
  Shield,
  Ticket,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { cn, getInitials } from "@/lib/utils";

export interface AdminSidebarProps {
  admin: {
    name: string;
    username?: string;
    role: string;
  };
  pendingForumCount?: number;
}

interface MenuItem {
  href: string;
  label: string;
  icon: LucideIcon;
  superAdminOnly?: boolean;
  counter?: "forum";
}

interface MenuGroup {
  label: string;
  items: MenuItem[];
}

const MENU_GROUPS: MenuGroup[] = [
  {
    label: "OVERVIEW",
    items: [
      { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
      { href: "/admin/pesanan", label: "Pesanan", icon: Receipt },
      { href: "/admin/kelas", label: "Kelas", icon: BookOpen },
      { href: "/admin/paket", label: "Paket", icon: Package },
    ],
  },
  {
    label: "MANAGEMENT",
    items: [
      { href: "/admin/siswa", label: "Siswa", icon: Users },
      {
        href: "/admin/admin",
        label: "Admin",
        icon: Shield,
        superAdminOnly: true,
      },
      { href: "/admin/kupon", label: "Kupon", icon: Ticket },
      { href: "/admin/sertifikat", label: "Sertifikat", icon: Award },
      { href: "/admin/audit-log", label: "Audit log", icon: History },
      {
        href: "/admin/forum",
        label: "Forum",
        icon: MessageSquare,
        counter: "forum",
      },
    ],
  },
  {
    label: "REPORTS",
    items: [
      { href: "/admin/pendapatan", label: "Pendapatan", icon: TrendingUp },
      { href: "/admin/rekening", label: "Rekening", icon: Landmark },
    ],
  },
];

export function AdminSidebar({
  admin,
  pendingForumCount = 0,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const isSuperAdmin = admin.role === "SUPER_ADMIN";

  function isActive(href: string) {
    if (href === "/admin") {
      return pathname === "/admin";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  async function handleSignOut() {
    if (isSigningOut) {
      return;
    }
    setIsSigningOut(true);
    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Permintaan keluar gagal");
      }
      router.push("/admin/masuk");
      router.refresh();
    } catch {
      toast.error("Gagal keluar", {
        description: "Periksa koneksi lalu coba lagi.",
      });
      setIsSigningOut(false);
    }
  }

  return (
    <aside className="flex w-full shrink-0 flex-col justify-between gap-6 bg-olive p-4 text-surface lg:sticky lg:top-0 lg:h-screen lg:w-60">
      <div className="flex min-h-0 flex-1 flex-col gap-6">
        <div className="flex items-center gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime font-serif text-xs font-bold text-ink"
          >
            PZ
          </div>
          <div className="min-w-0">
            <p className="truncate font-serif text-sm font-semibold">
              Programmer Zaman Purba
            </p>
            <p className="text-xs text-[#a8b2a6]">Panel admin</p>
          </div>
        </div>

        <nav
          aria-label="Navigasi panel admin"
          className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto"
        >
          {MENU_GROUPS.map((group) => {
            const items = group.items.filter(
              (item) => !item.superAdminOnly || isSuperAdmin,
            );
            return (
              <div key={group.label} className="space-y-1.5">
                <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[#8c968a]">
                  {group.label}
                </p>
                <ul className="space-y-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors",
                            active
                              ? "border-[#3a4a3a] bg-olive-hover text-surface"
                              : "border-transparent text-[#d5dcd3] hover:bg-olive-hover/70 hover:text-surface",
                          )}
                        >
                          <Icon
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0"
                          />
                          <span className="truncate">{item.label}</span>
                          {item.counter === "forum" &&
                            pendingForumCount > 0 && (
                              <span className="ml-auto rounded-full bg-lime px-2 py-0.5 text-[10px] font-bold text-ink">
                                {pendingForumCount}
                              </span>
                            )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3">
        <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[#8c968a]">
          ACCOUNT
        </p>
        <div className="flex items-center gap-2.5 rounded-xl border border-[#2f3e2f] p-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-coral text-xs font-bold text-white"
          >
            {getInitials(admin.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {admin.username ?? admin.name}
            </p>
            <p className="text-xs text-[#a8b2a6]">
              {isSuperAdmin ? "Admin utama" : "Admin"}
            </p>
          </div>
        </div>

        <Link
          href="/admin/pengaturan"
          className={cn(
            "flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors",
            isActive("/admin/pengaturan")
              ? "border-[#3a4a3a] bg-olive-hover text-surface"
              : "border-transparent text-[#d5dcd3] hover:bg-olive-hover/70 hover:text-surface",
          )}
        >
          <Settings aria-hidden="true" className="h-4 w-4 shrink-0" />
          Pengaturan akun
        </Link>

        <Link
          href="/"
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-lime px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-[#a9d64a]"
        >
          <ExternalLink aria-hidden="true" className="h-4 w-4" />
          Lihat situs
        </Link>

        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={isSigningOut}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-coral px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#e55435] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <LogOut aria-hidden="true" className="h-4 w-4" />
          {isSigningOut ? "Sedang keluar..." : "keluar"}
        </button>
      </div>
    </aside>
  );
}
