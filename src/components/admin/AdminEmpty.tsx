import type { ReactNode } from "react";

export interface AdminEmptyProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function AdminEmpty({ title, description, action }: AdminEmptyProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-subtle bg-surface px-6 py-12 text-center">
      <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
        {title}
      </h2>
      {description && <p className="max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
