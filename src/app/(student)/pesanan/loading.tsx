export default function OrdersLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman pesanan"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-12"
    >
      <div className="h-3 w-24 animate-pulse rounded bg-sand" />
      <div className="mt-3 h-12 w-64 max-w-full animate-pulse rounded-xl bg-sand" />
      <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-sand" />
      <div className="mt-6 flex flex-wrap gap-2">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-11 w-32 animate-pulse rounded-full bg-sand"
          />
        ))}
      </div>
      <div className="mt-6 space-y-3">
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
