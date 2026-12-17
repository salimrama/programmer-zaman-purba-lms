export default function AdminLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <div className="space-y-2">
        <div className="h-3 w-28 animate-pulse rounded bg-sand" />
        <div className="h-9 w-56 animate-pulse rounded bg-sand" />
        <div className="h-4 w-72 animate-pulse rounded bg-sand" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-32 animate-pulse rounded-xl border-[1.5px] border-subtle bg-surface"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl border border-subtle bg-surface" />
      <p className="text-sm text-muted">Memuat halaman panel admin...</p>
    </div>
  );
}
