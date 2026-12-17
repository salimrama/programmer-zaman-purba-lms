import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AuthInfoCardProps {
  tone: "lime" | "purple";
  eyebrow?: string;
  number?: string;
  withLockIcon?: boolean;
  title: string;
  bullets: string[];
  footer: string;
  className?: string;
}

export function AuthInfoCard({
  tone,
  eyebrow = "Programmer Zaman Purba",
  number,
  withLockIcon = false,
  title,
  bullets,
  footer,
  className,
}: AuthInfoCardProps) {
  return (
    <aside
      className={cn(
        "flex md:min-h-[540px] flex-col justify-between rounded-2xl border-[1.5px] border-ink p-6 shadow-hard sm:p-8",
        tone === "lime" ? "bg-lime" : "bg-purple",
        className,
      )}
    >
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
          {eyebrow}
        </p>
        {withLockIcon ? (
          <Lock
            aria-hidden="true"
            strokeWidth={1.5}
            className="mt-5 h-12 w-12 text-ink"
          />
        ) : number ? (
          <p className="mt-6 font-serif text-7xl font-semibold leading-none tracking-tight text-ink sm:text-8xl">
            {number}
          </p>
        ) : null}
        <p className="mt-6 font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
          {title}
        </p>
        <ul className="mt-8 space-y-2.5 pl-5 text-sm leading-relaxed text-ink list-disc marker:text-ink">
          {bullets.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <p className="mt-8 border-t border-ink/40 pt-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">
        {footer}
      </p>
    </aside>
  );
}

export function AuthSplitCard({
  children,
  info,
}: {
  children: ReactNode;
  info: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-4xl grid-cols-1 items-stretch gap-6 md:grid-cols-2">
      {children}
      {info}
    </div>
  );
}

export function AuthFormCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex md:min-h-[540px] flex-col justify-center rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function AuthPageFallback() {
  return (
    <div
      role="status"
      className="mx-auto grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2"
    >
      <span className="sr-only">Memuat halaman...</span>
      <div
        aria-hidden="true"
        className="md:min-h-[540px] animate-pulse rounded-2xl border-[1.5px] border-ink bg-surface shadow-hard"
      />
      <div
        aria-hidden="true"
        className="md:min-h-[540px] animate-pulse rounded-2xl border-[1.5px] border-ink bg-sand shadow-hard"
      />
    </div>
  );
}
