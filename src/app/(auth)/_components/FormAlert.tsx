import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FormAlertProps {
  variant?: "error" | "success";
  title: string;
  description?: ReactNode;
  className?: string;
}

export function FormAlert({
  variant = "error",
  title,
  description,
  className,
}: FormAlertProps) {
  const isSuccess = variant === "success";
  return (
    <div
      role={isSuccess ? "status" : "alert"}
      className={cn(
        "flex items-start gap-3 rounded-xl border bg-surface p-3.5",
        isSuccess ? "border-[#265c2b]" : "border-[#a6261e]",
        className,
      )}
    >
      {isSuccess ? (
        <CheckCircle2
          aria-hidden="true"
          className="mt-0.5 h-5 w-5 shrink-0 text-[#265c2b]"
        />
      ) : (
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 h-5 w-5 shrink-0 text-[#a6261e]"
        />
      )}
      <div className="min-w-0 space-y-0.5">
        <p
          className={cn(
            "text-sm font-semibold",
            isSuccess ? "text-[#265c2b]" : "text-ink",
          )}
        >
          {title}
        </p>
        {description ? (
          <div className="text-xs leading-relaxed text-muted">
            {description}
          </div>
        ) : null}
      </div>
    </div>
  );
}
