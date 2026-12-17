import { Suspense } from "react";
import { connection } from "next/server";
import { PublicLoading } from "../_components/PublicLoading";
import { isContactCategory, type ContactCategory } from "../_lib/contact";
import { getPublicSessionUser } from "../_lib/session";
import { ContactForm } from "./ContactForm";

export const metadata = {
  title: "Kontak admin",
};

interface KontakPageProps {
  searchParams: Promise<{ kategori?: string | string[] }>;
}

async function KontakContent({ searchParams }: KontakPageProps) {
  await connection();
  const params = await searchParams;
  const kategoriValue = Array.isArray(params.kategori)
    ? params.kategori[0]
    : params.kategori;
  const defaultCategory: ContactCategory =
    typeof kategoriValue === "string" && isContactCategory(kategoriValue)
      ? kategoriValue
      : "Pembayaran";

  const sessionUser = await getPublicSessionUser();

  return (
    <div className="animate-page-enter mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-12">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          Bantuan
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Kontak admin
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
          Ada pertanyaan soal kelas, pembayaran, atau refund? Hubungi kami.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,0.85fr)]">
        <section className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8">
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
            Kirim pesan
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            Isi form di bawah ini, admin akan membalas lewat email.
          </p>
          <ContactForm
            defaultName={sessionUser?.name ?? ""}
            defaultEmail={sessionUser?.email ?? ""}
            defaultCategory={defaultCategory}
          />
        </section>

        <aside className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard">
          <h2 className="text-base font-semibold text-ink">
            Hubungi langsung
          </h2>
          <dl className="mt-4 space-y-3.5">
            <div>
              <dt className="text-xs text-muted">WhatsApp</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">
                <a
                  href="https://wa.me/6281234567890"
                  target="_blank"
                  rel="noreferrer"
                  className="underline-offset-4 hover:underline"
                >
                  +62 812-3456-7890
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Email</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">
                <a
                  href="mailto:halo@programmerzamanpurba.id"
                  className="underline-offset-4 hover:underline"
                >
                  halo@programmerzamanpurba.id
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Instagram</dt>
              <dd className="mt-0.5 text-sm font-semibold text-ink">
                <a
                  href="https://instagram.com/programmerzamanpurba"
                  target="_blank"
                  rel="noreferrer"
                  className="underline-offset-4 hover:underline"
                >
                  @programmerzamanpurba
                </a>
              </dd>
            </div>
          </dl>

          <div className="mt-4 border-t border-subtle pt-4">
            <p className="text-xs text-muted">Jam operasional</p>
            <p className="mt-0.5 text-sm font-semibold text-ink">
              Senin-Jumat, 09.00-17.00 WIB
            </p>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            Balasan biasanya dalam 1x24 jam.
          </p>
        </aside>
      </div>
    </div>
  );
}

export default function KontakPage({ searchParams }: KontakPageProps) {
  return (
    <Suspense fallback={<PublicLoading label="Memuat halaman kontak..." />}>
      <KontakContent searchParams={searchParams} />
    </Suspense>
  );
}
