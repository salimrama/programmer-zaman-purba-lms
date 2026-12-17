import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "coral"
  | "dark"
  | "secondary"
  | "admin"
  | "danger"
  | "ghost";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

const BASE_CLASS =
  "inline-flex shrink-0 items-center justify-center gap-2 font-sans font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "rounded-full border-[1.5px] border-ink bg-lime text-ink shadow-hard-sm hover:bg-[#a9d64a] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  coral:
    "rounded-full border-[1.5px] border-ink bg-coral text-ink shadow-hard-sm hover:bg-[#e55435] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  dark: "rounded-full border-[1.5px] border-ink bg-olive text-surface shadow-hard-sm hover:bg-olive-hover active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  secondary:
    "rounded-xl border border-subtle bg-surface text-ink hover:border-ink",
  admin:
    "rounded-xl border-[1.5px] border-ink bg-lime text-ink shadow-hard-sm hover:bg-[#a9d64a] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  danger:
    "rounded-xl border-[1.5px] border-ink bg-[#c62828] text-white shadow-hard-sm hover:bg-[#a6261e] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
  ghost: "rounded-xl text-ink hover:bg-sand",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-11 px-4 text-xs",
  md: "min-h-11 px-5 text-sm",
  lg: "min-h-12 px-6 text-base",
  icon: "h-11 w-11 p-0 text-sm",
};

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

export function buttonVariants({
  variant = "primary",
  size = "md",
  className,
}: ButtonStyleOptions = {}) {
  return cn(BASE_CLASS, VARIANTS[variant], SIZES[size], className);
}

export interface ButtonProps
  extends ComponentProps<"button">,
    Omit<ButtonStyleOptions, "className"> {}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  );
}
