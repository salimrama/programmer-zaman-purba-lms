export default function ProfilLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat profil"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6"
    >
      <div className="h-3 w-24 animate-pulse rounded bg-sand" />
      <div className="mt-3 h-12 w-48 max-w-full animate-pulse rounded-xl bg-sand" />
      <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-sand" />
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-5">
          <div className="h-96 animate-pulse rounded-2xl border border-subtle bg-surface" />
          <div className="h-48 animate-pulse rounded-2xl border border-subtle bg-surface" />
        </div>
        <div className="space-y-5">
          <div className="h-56 animate-pulse rounded-2xl border border-subtle bg-surface" />
          <div className="h-72 animate-pulse rounded-2xl border border-subtle bg-surface" />
          <div className="h-48 animate-pulse rounded-2xl border border-subtle bg-surface" />
        </div>
      </div>
    </div>
  );
}
