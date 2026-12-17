export function PublicLoading({
  label = "Memuat konten...",
}: {
  label?: string;
}) {
  return (
    <div role="status" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="animate-pulse space-y-6">
        <div className="h-3 w-32 rounded-full bg-sand" />
        <div className="h-10 w-full max-w-xl rounded-xl bg-sand" />
        <div className="h-4 w-full max-w-lg rounded-full bg-sand" />
        <div className="grid grid-cols-1 gap-5 pt-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="min-h-[280px] rounded-2xl border border-subtle bg-surface"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
