export default function NotifikasiLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat notifikasi"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6"
    >
      <div className="h-3 w-24 animate-pulse rounded bg-sand" />
      <div className="mt-3 h-12 w-64 max-w-full animate-pulse rounded-xl bg-sand" />
      <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-sand" />
      <div className="mt-6 flex items-center justify-between gap-4">
        <div className="h-4 w-48 animate-pulse rounded bg-sand" />
        <div className="h-11 w-40 animate-pulse rounded-xl bg-sand" />
      </div>
      <div className="mt-4 space-y-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-24 animate-pulse rounded-2xl border border-subtle bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
