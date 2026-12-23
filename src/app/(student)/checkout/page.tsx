import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PublicFooter } from "@/components/layout/PublicFooter";
import { PublicNavbar } from "@/components/layout/PublicNavbar";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { buttonVariants } from "@/components/ui/Button";
import { prisma } from "@/lib/db";
import { findOrderConflict, type OrderConflict } from "@/lib/order-conflicts";
import { checkProductAccess } from "@/lib/payment/access";
import {
  loadCourseProduct,
  loadPackageProduct,
} from "@/lib/payment/products";
import { getCurrentStudent, getNavbarUser } from "@/lib/payment/student";
import { CheckoutClient } from "./CheckoutClient";

export const metadata: Metadata = {
  title: "Checkout",
};

interface CheckoutPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function CheckoutShell({
  navbarUser,
  children,
}: {
  navbarUser: Awaited<ReturnType<typeof getNavbarUser>>;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <PublicNavbar user={navbarUser} />
      <main className="animate-page-enter mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:py-12">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}

function CheckoutConflict({
  navbarUser,
  conflict,
  productTitle,
  backHref,
  backLabel,
}: {
  navbarUser: Awaited<ReturnType<typeof getNavbarUser>>;
  conflict: OrderConflict;
  productTitle: string;
  backHref: string;
  backLabel: string;
}) {
  const isPackageOrderConflict =
    conflict.kind === "pending_order" && conflict.productType === "package";
  const heading =
    conflict.kind === "active_enrollment"
      ? "Produk bentrok dengan kelas yang sudah dimiliki"
      : isPackageOrderConflict
        ? "Kelas ini sudah ada di pesanan paket"
        : "Produk ini bentrok dengan pesanan aktif";

  return (
    <CheckoutShell navbarUser={navbarUser}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        PEMBAYARAN
      </p>
      <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
        Pesanan belum bisa dibuat
      </h1>
      <section
        aria-labelledby="checkout-conflict-heading"
        className="mt-8 rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-8"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="warning">
            {conflict.kind === "pending_order"
              ? "Pesanan aktif ditemukan"
              : "Kelas sudah dimiliki"}
          </Badge>
          <span className="text-xs font-medium text-muted">{productTitle}</span>
        </div>
        <h2
          id="checkout-conflict-heading"
          className="mt-4 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
        >
          {heading}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink">
          {conflict.message}
        </p>

        {conflict.conflictingCourseTitles.length > 0 ? (
          <div className="mt-5 rounded-xl border border-subtle bg-cream p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Kelas yang bentrok
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {conflict.conflictingCourseTitles.map((title) => (
                <li
                  key={title}
                  className="rounded-full border border-ink bg-sand px-3 py-1 text-xs font-semibold text-ink"
                >
                  {title}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={conflict.redirectUrl}
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            {conflict.ctaLabel}
          </Link>
          <Link
            href={backHref}
            className={buttonVariants({ variant: "secondary", size: "md" })}
          >
            {backLabel}
          </Link>
        </div>
      </section>
    </CheckoutShell>
  );
}

function CheckoutNotFound({
  navbarUser,
  title,
  description,
  primaryHref,
  primaryLabel,
}: {
  navbarUser: Awaited<ReturnType<typeof getNavbarUser>>;
  title: string;
  description: string;
  primaryHref: string;
  primaryLabel: string;
}) {
  return (
    <CheckoutShell navbarUser={navbarUser}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
        PEMBAYARAN
      </p>
      <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
        Selesaikan pembelian
      </h1>
      <div className="mt-8">
        <EmptyState
          title={title}
          description={description}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href={primaryHref}
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                {primaryLabel}
              </Link>
              <Link
                href="/paket"
                className={buttonVariants({ variant: "secondary", size: "md" })}
              >
                Lihat paket
              </Link>
            </div>
          }
        />
      </div>
    </CheckoutShell>
  );
}

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const student = await getCurrentStudent();
  if (!student || student.status !== "ACTIVE") {
    redirect("/sesi-berakhir?next=%2Fcheckout");
  }

  const params = await searchParams;
  const courseSlug = typeof params.course === "string" ? params.course.trim() : "";
  const packageSlug =
    typeof params.package === "string" ? params.package.trim() : "";
  const navbarUser = await getNavbarUser(student);

  if ((!courseSlug && !packageSlug) || (courseSlug && packageSlug)) {
    return (
      <CheckoutNotFound
        navbarUser={navbarUser}
        title="Produk belum dipilih"
        description="Buka halaman kelas atau paket untuk memilih produk yang ingin kamu beli."
        primaryHref="/kelas"
        primaryLabel="Lihat katalog kelas"
      />
    );
  }

  const product = courseSlug
    ? await loadCourseProduct({ slug: courseSlug })
    : await loadPackageProduct({ slug: packageSlug });

  if (!product) {
    return (
      <CheckoutNotFound
        navbarUser={navbarUser}
        title={courseSlug ? "Kelas tidak ditemukan" : "Paket tidak ditemukan"}
        description={
          courseSlug
            ? "Kelas yang kamu cari tidak tersedia atau belum diterbitkan."
            : "Paket yang kamu cari tidak tersedia atau belum diterbitkan."
        }
        primaryHref={courseSlug ? "/kelas" : "/paket"}
        primaryLabel={courseSlug ? "Kembali ke katalog kelas" : "Kembali ke daftar paket"}
      />
    );
  }

  const access = await checkProductAccess(student.id, product);
  if (access.owned) {
    redirect(
      product.productType === "course"
        ? `/belajar/${product.slug}`
        : "/kelas-saya",
    );
  }
  if (access.pendingOrder) {
    redirect(access.pendingOrder.href);
  }

  const backHref =
    product.productType === "course"
      ? `/kelas/${product.slug}`
      : `/paket/${product.slug}`;
  const backLabel =
    product.productType === "course"
      ? "Kembali ke halaman kelas"
      : "Kembali ke halaman paket";

  const conflict = await findOrderConflict(student.id, product);
  if (conflict) {
    return (
      <CheckoutConflict
        navbarUser={navbarUser}
        conflict={conflict}
        productTitle={product.title}
        backHref={backHref}
        backLabel={backLabel}
      />
    );
  }

  const bankAccounts = await prisma.bankAccount.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      bankName: true,
      accountNumber: true,
      accountHolder: true,
    },
  });

  if (bankAccounts.length === 0) {
    return (
      <CheckoutShell navbarUser={navbarUser}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          PEMBAYARAN
        </p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
          Selesaikan pembelian
        </h1>
        <div className="mt-8">
          <EmptyState
            title="Rekening bank belum tersedia"
            description="Pembayaran transfer manual belum bisa diproses karena belum ada rekening bank aktif. Hubungi admin untuk bantuan."
            action={
              <Link
                href="/kontak"
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                Hubungi admin
              </Link>
            }
          />
        </div>
      </CheckoutShell>
    );
  }

  return (
    <CheckoutShell navbarUser={navbarUser}>
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          PEMBAYARAN
        </p>
        <h1 className="mt-2 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
          Selesaikan pembelian
        </h1>
      </header>

      <CheckoutClient
        productType={product.productType}
        productId={product.productId}
        productTitle={product.title}
        productMeta={product.meta}
        regularPrice={product.regularPrice}
        productDiscount={product.productDiscount}
        basePrice={product.basePrice}
        discountLabel={product.discountLabel}
        bankAccounts={bankAccounts}
        backHref={backHref}
        backLabel={backLabel}
      />
    </CheckoutShell>
  );
}
