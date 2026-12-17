import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CheckboxControlProps {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  errorId?: string;
  disabled?: boolean;
  className?: string;
}

export function CheckboxControl({
  id,
  checked,
  onCheckedChange,
  label,
  errorId,
  disabled = false,
  className,
}: CheckboxControlProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-11 w-fit items-start gap-2.5 text-sm leading-relaxed text-ink",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      <span className="relative mt-1 flex h-[18px] w-[18px] shrink-0 items-center justify-center">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onCheckedChange(event.target.checked)}
          aria-describedby={errorId}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="flex h-[18px] w-[18px] items-center justify-center rounded border-[1.5px] border-ink bg-surface transition-colors peer-checked:bg-lime peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-disabled:opacity-60"
        >
          {checked ? (
            <Check className="h-3.5 w-3.5 text-ink" strokeWidth={3} />
          ) : null}
        </span>
      </span>
      <span className="min-w-0">{label}</span>
    </label>
  );
}
