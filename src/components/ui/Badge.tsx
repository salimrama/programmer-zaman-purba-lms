import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type BadgeVariant =
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "lime"
  | "coral"
  | "purple"
  | "dark";

const VARIANTS: Record<BadgeVariant, string> = {
  success: "bg-[#e3f1d8] text-[#265c2b]",
  warning: "bg-[#f5ecd7] text-[#8a5a19]",
  danger: "bg-[#f7dcd8] text-[#a6261e]",
  neutral: "bg-[#eae7df] text-muted",
  lime: "border border-ink bg-lime text-ink",
  coral: "border border-ink bg-coral text-ink",
  purple: "border border-ink bg-purple text-ink",
  dark: "bg-ink text-surface",
};

export interface BadgeProps extends ComponentProps<"span"> {
  variant?: BadgeVariant;
}

export function Badge({
  variant = "neutral",
  className,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold leading-none",
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
