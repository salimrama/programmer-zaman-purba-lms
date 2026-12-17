import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "coral"
  | "dark"
  | "secondary"
  | "admin"
  | "danger"
  | "ghost"
  | "surface"
  | "surfaceAdmin"
  | "purple";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

const BASE_CLASS =
  "inline-flex shrink-0 items-center justify-center gap-2 font-sans font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "rounded-full bg-lime text-ink hover:bg-[#a9d64a]",
  coral: "rounded-full bg-coral text-ink hover:bg-[#e55435]",
  dark: "rounded-full bg-olive text-surface hover:bg-olive-hover",
  secondary:
    "rounded-xl border border-subtle bg-surface text-ink hover:border-ink",
  admin: "rounded-xl bg-lime text-ink hover:bg-[#a9d64a]",
  danger: "rounded-xl bg-[#c62828] text-white hover:bg-[#a6261e]",
  ghost: "rounded-xl text-ink hover:bg-sand",
  surface: "rounded-full bg-surface text-ink hover:bg-cream",
  surfaceAdmin: "rounded-xl bg-surface text-ink hover:bg-sand",
  purple: "rounded-full bg-purple text-ink hover:bg-[#8c7da1]",
};

const THREE_D_VARIANTS: ReadonlySet<ButtonVariant> = new Set([
  "primary",
  "coral",
  "dark",
  "admin",
  "danger",
  "surface",
  "surfaceAdmin",
  "purple",
]);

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
  return cn(
    BASE_CLASS,
    VARIANTS[variant],
    THREE_D_VARIANTS.has(variant) && "btn-3d",
    THREE_D_VARIANTS.has(variant) && size === "lg" && "btn-3d-lg",
    SIZES[size],
    className,
  );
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
