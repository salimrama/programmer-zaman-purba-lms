import Link from "next/link";
import type { LegalDocument } from "../_lib/legal-content";

export function LegalPageLayout({ document }: { document: LegalDocument }) {
  return (
    <div className="animate-page-enter mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-12">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Legal
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          {document.title}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
          {document.description}
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8">
          <p className="text-xs text-muted">
            Terakhir diperbarui: {document.updatedAt}
          </p>
          <div className="mt-5 space-y-6">
            {document.sections.map((section, index) => (
              <section
                key={section.id}
                id={section.id}
                className={
                  index > 0
                    ? "scroll-mt-28 border-t border-subtle pt-5"
                    : "scroll-mt-28"
                }
              >
                <h2 className="text-base font-semibold text-ink">
                  {index + 1}. {section.title}
                </h2>
                {section.paragraphs.map((paragraph) => (
                  <p
                    key={paragraph}
                    className="mt-2 text-sm leading-relaxed text-muted"
                  >
                    {paragraph}
                  </p>
                ))}
              </section>
            ))}
          </div>
        </article>

        <aside className="rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard lg:sticky lg:top-28">
          <nav aria-label="Daftar isi halaman">
            <p className="text-sm font-semibold text-ink">Di halaman ini</p>
            <ol className="mt-2">
              {document.sections.map((section, index) => (
                <li key={section.id}>
                  <Link
                    href={`#${section.id}`}
                    className="flex min-h-11 items-center text-sm text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
                  >
                    {index + 1}. {section.title}
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
          <div className="mt-3 border-t border-subtle pt-3">
            <p className="text-[11px] text-muted">Terakhir diperbarui</p>
            <p className="mt-0.5 text-sm font-semibold text-ink">
              {document.updatedAt}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
