import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface AdminTableProps {
  headers: string[];
  children: ReactNode;
  minWidthClass?: string;
  label?: string;
}

export function AdminTable({
  headers,
  children,
  minWidthClass = "min-w-[720px]",
  label = "Tabel data admin",
}: AdminTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-subtle bg-surface">
      <div
        tabIndex={0}
        role="region"
        aria-label={label}
        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <table className={cn("w-full border-collapse text-left", minWidthClass)}>
          <thead className="bg-olive text-surface">
            <tr>
              {headers.map((header) => (
                <th
                  key={header}
                  scope="col"
                  className="whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wider"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminTr({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      className={cn(
        "border-t border-subtle odd:bg-surface even:bg-cream",
        className,
      )}
      {...props}
    />
  );
}

export function AdminTd({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      className={cn("px-4 py-3 align-middle text-sm text-ink", className)}
      {...props}
    />
  );
}
