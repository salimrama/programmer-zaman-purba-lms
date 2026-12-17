"use client";

import { Toaster } from "sonner";
import { AlertTriangle, Check, Info } from "lucide-react";

export function ToastProvider() {
  return (
    <Toaster
      position="bottom-right"
      toastOptions={{
        style: {
          fontFamily: "var(--font-jakarta), sans-serif",
        },
        classNames: {
          toast:
            "rounded-xl border border-subtle bg-surface p-3.5 shadow-md text-ink",
          title: "text-sm font-semibold text-ink",
          description: "text-xs text-muted",
          actionButton: "rounded-lg bg-ink px-3 py-1.5 text-xs text-surface",
          cancelButton: "rounded-lg border border-subtle px-3 py-1.5 text-xs",
        },
      }}
      icons={{
        success: <Check aria-hidden="true" className="h-4 w-4 text-[#265c2b]" />,
        error: (
          <AlertTriangle
            aria-hidden="true"
            className="h-4 w-4 text-[#a6261e]"
          />
        ),
        warning: (
          <AlertTriangle
            aria-hidden="true"
            className="h-4 w-4 text-[#8a5a19]"
          />
        ),
        info: <Info aria-hidden="true" className="h-4 w-4 text-ink" />,
      }}
    />
  );
}
