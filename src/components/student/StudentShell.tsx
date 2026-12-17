import type { ReactNode } from "react";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar, type NavbarUser } from "@/components/layout/PublicNavbar";

export interface StudentShellProps {
  user?: NavbarUser | null;
  children: ReactNode;
}

export function StudentShell({ user = null, children }: StudentShellProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar user={user} />
      <main className="animate-page-enter mx-auto w-full max-w-6xl flex-1 px-4 pb-6 pt-8 sm:px-6">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
