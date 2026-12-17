import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { CopyAccountButton } from "./CopyAccountButton";
import type { PaymentViewData } from "./types";

interface TransferAccountCardProps {
  payment: PaymentViewData;
  instruction?: string;
}

export function TransferAccountCard({
  payment,
  instruction,
}: TransferAccountCardProps) {
  return (
    <Card className="p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        Transfer ke
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="lime" className="text-sm font-bold">
            {payment.bankName}
          </Badge>
          <span className="break-all font-sans text-lg font-bold tracking-tight text-ink">
            {payment.accountNumber}
          </span>
        </div>
        <CopyAccountButton
          accountNumber={payment.accountNumber}
          bankName={payment.bankName}
        />
      </div>
      <p className="mt-2 text-xs text-muted">a.n. {payment.accountHolder}</p>
      {instruction && (
        <p className="mt-3 border-t border-subtle pt-3 text-xs leading-relaxed text-muted">
          {instruction}
        </p>
      )}
    </Card>
  );
}
