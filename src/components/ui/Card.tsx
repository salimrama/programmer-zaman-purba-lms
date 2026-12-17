import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type CardVariant = "default" | "admin" | "kpi" | "flat";

const VARIANTS: Record<CardVariant, string> = {
  default: "rounded-2xl border-[1.5px] border-ink bg-surface shadow-hard",
  admin: "rounded-2xl border border-subtle bg-surface",
  kpi: "rounded-xl border-[1.5px] border-ink bg-surface",
  flat: "rounded-2xl bg-surface",
};

export interface CardProps extends ComponentProps<"div"> {
  variant?: CardVariant;
  interactive?: boolean;
}

export function Card({
  variant = "default",
  interactive = false,
  className,
  ...props
}: CardProps) {
  const variantClass = interactive
    ? variant === "default"
      ? "card-3d rounded-2xl bg-surface"
      : cn(VARIANTS[variant], "card-3d")
    : VARIANTS[variant];

  return (
    <div
      className={cn(
        "p-6",
        variantClass,
        variant === "kpi" && "p-5",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("space-y-1.5", className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return (
    <h3
      className={cn(
        "font-serif text-xl font-semibold tracking-tight text-ink",
        className,
      )}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-sm text-muted", className)} {...props} />;
}

export function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("mt-4", className)} {...props} />;
}

export function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("mt-6 flex flex-wrap items-center gap-3", className)}
      {...props}
    />
  );
}
