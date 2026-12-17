"use client";

import { Button } from "@/components/ui";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border-[1.5px] border-ink bg-surface px-6 py-16 text-center shadow-hard">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        Panel admin
      </p>
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">
        Ada gangguan saat memuat halaman
      </h1>
      <p className="max-w-md text-sm text-muted">
        {error.message
          ? "Data panel admin belum bisa ditampilkan. Periksa koneksi database lalu coba lagi."
          : "Data panel admin belum bisa ditampilkan. Coba muat ulang halaman."}
      </p>
      <Button variant="admin" onClick={reset}>
        Coba lagi
      </Button>
    </div>
  );
}
