"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  ExternalLink,
  History,
  Inbox,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Receipt,
  Settings,
  Shield,
  Ticket,
  TrendingUp,
  Users,
  X,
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
  pendingMessageCount?: number;
}

interface MenuItem {
  href: string;
  label: string;
  icon: LucideIcon;
  superAdminOnly?: boolean;
  counter?: "forum" | "messages";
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
      {
        href: "/admin/pesan",
        label: "Pesan",
        icon: Inbox,
        counter: "messages",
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
  pendingMessageCount = 0,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const isSuperAdmin = admin.role === "SUPER_ADMIN";

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    function handleViewportChange(event: MediaQueryListEvent) {
      if (event.matches) {
        setMobileOpen(false);
      }
    }
    desktopQuery.addEventListener("change", handleViewportChange);
    return () => {
      desktopQuery.removeEventListener("change", handleViewportChange);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const menuButton = menuButtonRef.current;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        return;
      }
      if (event.key !== "Tab") {
        return;
      }
      const container = drawerRef.current;
      if (!container) {
        return;
      }
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute("aria-hidden"));
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!container.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      if (window.matchMedia("(max-width: 1023px)").matches) {
        menuButton?.focus();
      }
    };
  }, [mobileOpen]);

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
      router.replace("/admin/masuk");
      router.refresh();
    } catch {
      toast.error("Gagal keluar", {
        description: "Periksa koneksi lalu coba lagi.",
      });
      setIsSigningOut(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#2f3e2f] bg-olive px-4 py-3 text-surface lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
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
        <button
          ref={menuButtonRef}
          type="button"
          aria-label="Buka menu panel admin"
          aria-expanded={mobileOpen}
          aria-controls="admin-sidebar-drawer"
          onClick={() => setMobileOpen(true)}
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-[#3a4a3a] bg-olive-hover px-3 text-sm font-medium text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8e356]"
        >
          <Menu aria-hidden="true" className="h-4 w-4" />
          Menu
        </button>
      </header>

      {mobileOpen ? (
        <button
          type="button"
          aria-label="Tutup menu panel admin"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 cursor-default bg-ink/60 lg:hidden"
        />
      ) : null}

      <aside
        ref={drawerRef}
        id="admin-sidebar-drawer"
        aria-label="Menu panel admin"
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen ? true : undefined}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] shrink-0 flex-col justify-between gap-6 overflow-y-auto bg-olive p-4 text-surface transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-60 lg:max-w-none lg:translate-x-0",
          mobileOpen
            ? "visible translate-x-0"
            : "invisible -translate-x-full lg:visible",
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-6">
          <div className="flex items-center justify-between gap-2.5">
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
            <button
              ref={closeButtonRef}
              type="button"
              aria-label="Tutup menu panel admin"
              onClick={() => setMobileOpen(false)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3a4a3a] text-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8e356] lg:hidden"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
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
                      const counterValue =
                        item.counter === "forum"
                          ? pendingForumCount
                          : item.counter === "messages"
                            ? pendingMessageCount
                            : 0;
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            onClick={() => setMobileOpen(false)}
                            className={cn(
                              "flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8e356]",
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
                            {item.counter && counterValue > 0 && (
                              <span className="ml-auto rounded-full bg-lime px-2 py-0.5 text-[10px] font-bold text-ink">
                                {counterValue}
                              </span>
                            )}
                            {active && !(item.counter && counterValue > 0) && (
                              <span className="ml-auto rounded-full bg-lime px-2 py-0.5 text-[10px] font-semibold text-ink">
                                Aktif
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
          <Link
            href="/admin/profil"
            aria-current={isActive("/admin/profil") ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex min-h-11 items-center gap-2.5 rounded-xl border p-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8e356]",
              isActive("/admin/profil")
                ? "border-lime bg-lime text-ink"
                : "border-[#2f3e2f] text-surface hover:bg-olive-hover/70",
            )}
          >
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
              <p
                className={cn(
                  "text-xs",
                  isActive("/admin/profil") ? "text-ink/75" : "text-[#a8b2a6]",
                )}
              >
                {isSuperAdmin ? "Admin utama" : "Admin"}
              </p>
            </div>
          </Link>

          <Link
            href="/admin/pengaturan"
            aria-current={
              isActive("/admin/pengaturan") ? "page" : undefined
            }
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b8e356]",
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
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-lime px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-[#a9d64a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
          >
            <ExternalLink aria-hidden="true" className="h-4 w-4" />
            Lihat situs
          </Link>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={isSigningOut}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-coral px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#e55435] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
            {isSigningOut ? "Sedang keluar..." : "keluar"}
          </button>
        </div>
      </aside>
    </>
  );
}
