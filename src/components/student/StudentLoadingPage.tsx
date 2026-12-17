import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";

export function StudentLoadingPage({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar user={null} />
      <main
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-12"
      >
        <span className="sr-only">{label}</span>
        <div aria-hidden="true">
          <div className="h-3 w-24 animate-pulse rounded bg-sand" />
          <div className="mt-3 h-12 w-64 max-w-full animate-pulse rounded-xl bg-sand" />
          <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded bg-sand" />
          <div className="mt-8 h-44 animate-pulse rounded-2xl border border-subtle bg-surface" />
          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-64 animate-pulse rounded-2xl border border-subtle bg-surface"
              />
            ))}
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
