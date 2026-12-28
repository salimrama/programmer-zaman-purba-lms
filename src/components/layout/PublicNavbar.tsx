"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Bell, ChevronDown, LogOut } from "lucide-react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/Button";
import { cn, getInitials } from "@/lib/utils";

export interface NavbarUser {
  name: string;
  role?: string;
  unreadNotifications?: number;
}

export interface PublicNavbarProps {
  user?: NavbarUser | null;
}

const NAV_LINK_CLASS =
  "inline-flex min-h-11 items-center px-1 text-sm font-medium text-ink transition-colors hover:text-olive";

const MENU_ITEM_CLASS =
  "flex min-h-11 cursor-pointer items-center rounded-lg px-3 py-2 text-sm text-ink outline-none data-[highlighted]:bg-sand";

const NAV_ITEMS = [
  { href: "/kelas", label: "Kelas" },
  { href: "/paket", label: "Paket" },
];

function NavLinkList({ pathname }: { pathname: string | null }) {
  return (
    <>
      {NAV_ITEMS.map((item) => {
        const active = pathname
          ? pathname === item.href || pathname.startsWith(`${item.href}/`)
          : false;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(NAV_LINK_CLASS, active && "border-b-2 border-lime")}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

function ActiveNavLinks() {
  const pathname = usePathname();
  return <NavLinkList pathname={pathname} />;
}

export function PublicNavbar({ user = null }: PublicNavbarProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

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
      router.push("/masuk");
      router.refresh();
    } catch {
      toast.error("Gagal keluar", {
        description: "Periksa koneksi lalu coba lagi.",
      });
      setIsSigningOut(false);
    }
  }

  return (
    <header className="pointer-events-none sticky top-0 z-40 bg-linear-to-b from-[#F4F2EC] via-[#F4F2EC]/90 to-transparent px-4 pb-2 pt-6 sm:px-6">
      <nav
        aria-label="Navigasi utama"
        className="pointer-events-auto mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-3xl border-[1.5px] border-ink bg-surface px-4 py-1 shadow-hard sm:rounded-full sm:px-5"
      >
        <Link
          href="/"
          aria-label="Programmer Zaman Purba, beranda"
          className="inline-flex min-h-11 items-center font-serif text-sm font-semibold tracking-tight text-ink sm:text-base"
        >
          <span className="sm:hidden">PZP</span>
          <span className="hidden sm:inline">Programmer Zaman Purba</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <Suspense fallback={<NavLinkList pathname={null} />}>
            <ActiveNavLinks />
          </Suspense>

          {user ? (
            <>
              <Link
                href="/notifikasi"
                aria-label={
                  (user.unreadNotifications ?? 0) > 0
                    ? `Notifikasi, ${user.unreadNotifications} belum dibaca`
                    : "Notifikasi"
                }
                className="relative flex h-11 w-11 items-center justify-center rounded-full border border-subtle bg-surface text-ink transition-colors hover:border-ink"
              >
                <Bell aria-hidden="true" className="h-4 w-4" />
                {(user.unreadNotifications ?? 0) > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-coral"
                  />
                )}
              </Link>

              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-ink bg-lime py-1 pl-1.5 pr-3 text-sm font-medium text-ink transition-all active:translate-x-[1px] active:translate-y-[1px]"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-coral text-xs font-bold text-white"
                    >
                      {getInitials(user.name)}
                    </span>
                    <span className="hidden max-w-32 truncate sm:inline">
                      {user.name}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0"
                    />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    className="z-50 min-w-48 rounded-2xl border-[1.5px] border-ink bg-surface p-1.5 shadow-hard"
                  >
                    <DropdownMenu.Item asChild>
                      <Link href="/kelas-saya" className={MENU_ITEM_CLASS}>
                        Kelas saya
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item asChild>
                      <Link href="/pesanan" className={MENU_ITEM_CLASS}>
                        Pesanan saya
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item asChild>
                      <Link href="/profil" className={MENU_ITEM_CLASS}>
                        Profil
                      </Link>
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator className="my-1 h-px bg-subtle" />
                    <DropdownMenu.Item
                      disabled={isSigningOut}
                      onSelect={(event) => {
                        event.preventDefault();
                        void handleSignOut();
                      }}
                      className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#a6261e] outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-[#f7dcd8]"
                    >
                      <LogOut aria-hidden="true" className="h-4 w-4" />
                      {isSigningOut ? "Sedang keluar..." : "Keluar"}
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </>
          ) : (
            <Link
              href="/masuk"
              className={buttonVariants({
                variant: "primary",
                size: "sm",
                className: "px-5",
              })}
            >
              Masuk
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
