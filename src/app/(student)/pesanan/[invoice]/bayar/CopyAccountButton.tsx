"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { copyToClipboard } from "@/lib/payment/clipboard";
import { cn } from "@/lib/utils";

interface CopyAccountButtonProps {
  accountNumber: string;
  bankName: string;
  className?: string;
}

export function CopyAccountButton({
  accountNumber,
  bankName,
  className,
}: CopyAccountButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await copyToClipboard(accountNumber);
      setCopied(true);
      toast.success("Nomor rekening disalin", {
        description: `${bankName} ${accountNumber}`,
      });
    } catch {
      toast.error("Gagal menyalin nomor rekening", {
        description: "Salin nomor rekening secara manual.",
      });
    }
  }

  return (
    <Button
      type="button"
      variant="primary"
      size="sm"
      onClick={() => void handleCopy()}
      aria-label={`Salin nomor rekening ${bankName} ${accountNumber}`}
      className={cn("min-h-11 shrink-0 px-4", className)}
    >
      {copied ? (
        <>
          <Check aria-hidden="true" className="h-4 w-4" />
          Disalin
        </>
      ) : (
        <>
          <Copy aria-hidden="true" className="h-4 w-4" />
          Salin
        </>
      )}
    </Button>
  );
}
