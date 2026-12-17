import { cn } from "@/lib/utils";

export interface KpiCardProps {
  label: string;
  value: string;
  hint?: string;
  highlight?: boolean;
  className?: string;
}

export function KpiCard({
  label,
  value,
  hint,
  highlight = false,
  className,
}: KpiCardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border-[1.5px] border-ink p-5",
        highlight ? "bg-lime" : "bg-surface",
        className,
      )}
    >
      <p
        className={cn(
          "text-[11px] font-semibold uppercase tracking-[0.08em]",
          highlight ? "text-ink" : "text-muted",
        )}
      >
        {label}
      </p>
      <p className="mt-2 break-words font-serif text-2xl font-semibold leading-tight tracking-tight text-ink tabular-nums sm:text-3xl xl:text-4xl">
        {value}
      </p>
      {hint && (
        <p
          className={cn(
            "mt-1 text-xs",
            highlight ? "text-ink" : "text-muted",
          )}
        >
          {hint}
        </p>
      )}
    </div>
  );
}
