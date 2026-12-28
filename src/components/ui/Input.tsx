"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface InputProps extends ComponentProps<"input"> {
  label?: ReactNode;
  error?: string;
  hint?: string;
  containerClassName?: string;
  endAdornment?: ReactNode;
}

export function Input({
  label,
  error,
  hint,
  id,
  className,
  containerClassName,
  readOnly,
  required,
  endAdornment,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className={cn("space-y-1.5", containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted"
        >
          {label}
          {required && <span aria-hidden="true"> *</span>}
        </label>
      )}
      <div className="relative">
        {readOnly && (
          <Lock
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
        )}
        <input
          id={inputId}
          readOnly={readOnly}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "w-full rounded-xl border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-[#8e948c] focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60",
            readOnly && "border-subtle bg-sand pl-9 text-muted",
            !readOnly && error && "border-[#a6261e]",
            !readOnly && !error && "border-subtle",
            className,
          )}
          {...props}
        />
        {endAdornment}
      </div>
      {error ? (
        <p id={errorId} className="text-xs text-[#a6261e]">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
