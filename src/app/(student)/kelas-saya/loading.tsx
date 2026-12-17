export default function KelasSayaLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat Kelas saya"
      className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6"
    >
      <div className="h-3 w-24 animate-pulse rounded bg-sand" />
      <div className="mt-3 h-12 w-64 max-w-full animate-pulse rounded-xl bg-sand" />
      <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-sand" />
      <div className="mt-8 h-48 animate-pulse rounded-2xl border border-subtle bg-surface" />
      <div className="mt-10 flex items-center justify-between gap-4">
        <div className="h-8 w-40 animate-pulse rounded bg-sand" />
        <div className="flex gap-2">
          <div className="h-11 w-20 animate-pulse rounded-full bg-sand" />
          <div className="h-11 w-36 animate-pulse rounded-full bg-sand" />
          <div className="h-11 w-24 animate-pulse rounded-full bg-sand" />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-72 animate-pulse rounded-2xl border border-subtle bg-surface"
          />
        ))}
      </div>
    </div>
  );
}
