import Link from "next/link";

const LEGAL_LINKS = [
  { href: "/syarat", label: "Syarat" },
  { href: "/privasi", label: "Privasi" },
  { href: "/kebijakan-refund", label: "Kebijakan refund" },
];

export function PublicFooter() {
  return (
    <footer className="mt-16 border-t border-[#dcd8ce] py-8">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-6 sm:grid-cols-3 sm:items-center">
        <div>
          <p className="font-serif font-semibold text-ink">Programmer Zaman Purba</p>
          <p className="mt-1 text-xs text-muted">
            Kursus coding mandiri dengan alur belajar berurutan.
          </p>
        </div>

        <nav
          aria-label="Tautan legal"
          className="flex flex-wrap gap-x-4 gap-y-2 sm:justify-center"
        >
          {LEGAL_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-11 items-center text-xs text-muted transition-colors hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="sm:text-right">
          <Link
            href="/kontak"
            className="inline-flex min-h-11 items-center text-xs text-muted transition-colors hover:text-ink"
          >
            Kontak admin
          </Link>
        </div>
      </div>
    </footer>
  );
}
