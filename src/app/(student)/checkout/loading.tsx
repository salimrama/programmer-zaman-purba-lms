export default function CheckoutLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman checkout"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:py-12"
    >
      <div className="h-3 w-24 animate-pulse rounded bg-sand" />
      <div className="mt-3 h-12 w-72 max-w-full animate-pulse rounded-xl bg-sand" />
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
        <div className="space-y-6">
          <div className="h-72 animate-pulse rounded-2xl border border-subtle bg-surface" />
          <div className="h-48 animate-pulse rounded-2xl border border-subtle bg-surface" />
        </div>
        <div className="h-80 animate-pulse rounded-2xl border border-subtle bg-surface" />
      </div>
    </div>
  );
}
