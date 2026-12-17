export default function BelajarSelesaiLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman kelulusan"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6"
    >
      <div className="h-4 w-40 animate-pulse rounded bg-sand" />
      <div className="mt-4 h-3 w-24 animate-pulse rounded bg-sand" />
      <div className="mt-3 h-12 w-80 max-w-full animate-pulse rounded-xl bg-sand" />
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <div className="h-40 animate-pulse rounded-2xl border border-subtle bg-surface" />
          <div className="h-96 animate-pulse rounded-2xl border border-subtle bg-surface" />
          <div className="h-56 animate-pulse rounded-2xl border border-subtle bg-surface" />
        </div>
        <div className="space-y-5">
          <div className="h-28 animate-pulse rounded-2xl border border-subtle bg-surface" />
          <div className="h-80 animate-pulse rounded-2xl border border-subtle bg-surface" />
        </div>
      </div>
    </div>
  );
}
