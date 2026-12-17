import { connection } from "next/server";
import {
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
} from "@/components/admin";
import { Button, Input, buttonVariants } from "@/components/ui";
import { CertificateTemplate } from "@/components/certificate/CertificateTemplate";
import { prisma } from "@/lib/db";
import { cn, formatDateId } from "@/lib/utils";
import {
  formatShortDateId,
  storageFileUrl,
} from "@/app/admin/_lib/format";

export const instant = false;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}

export default async function AdminCertificatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const params = await searchParams;
  const q = firstParam(params.q).trim();

  const allCertificates = await prisma.certificate.findMany({
    orderBy: { issuedAt: "desc" },
    select: {
      id: true,
      certificateCode: true,
      pdfPath: true,
      issuedAt: true,
      user: { select: { name: true, email: true } },
      course: { select: { id: true, title: true, category: true } },
    },
  });

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const totalCertificates = allCertificates.length;
  const thisMonth = allCertificates.filter(
    (certificate) => certificate.issuedAt >= monthStart,
  ).length;
  const courseGroups = new Map<
    string,
    { title: string; category: string; count: number }
  >();
  for (const certificate of allCertificates) {
    const existing = courseGroups.get(certificate.course.id);
    if (existing) {
      existing.count += 1;
    } else {
      courseGroups.set(certificate.course.id, {
        title: certificate.course.title,
        category: certificate.course.category,
        count: 1,
      });
    }
  }

  const certificates = allCertificates.filter((certificate) => {
    if (!q) {
      return true;
    }
    const keyword = q.toLowerCase();
    return (
      certificate.certificateCode.toLowerCase().includes(keyword) ||
      certificate.user.name.toLowerCase().includes(keyword) ||
      certificate.user.email.toLowerCase().includes(keyword) ||
      certificate.course.title.toLowerCase().includes(keyword)
    );
  });

  const latestCertificate = allCertificates[0] ?? null;

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Sertifikat"
        title="Sertifikat"
        description="Kelola sertifikat kelulusan siswa."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total sertifikat"
          value={totalCertificates.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard label="Bulan ini" value={thisMonth.toLocaleString("id-ID")} />
        <KpiCard
          label="Kelas bersertifikat"
          value={courseGroups.size.toLocaleString("id-ID")}
        />
      </div>

      <form
        method="get"
        action="/admin/sertifikat"
        className="mt-5 flex flex-col gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:flex-row sm:items-end"
      >
        <Input
          containerClassName="flex-1"
          label="Cari siswa atau nomor sertifikat"
          name="q"
          defaultValue={q}
          placeholder="Cari nama siswa, email, kelas, atau kode sertifikat..."
        />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="admin">
            Cari
          </Button>
          <a
            href="/admin/sertifikat"
            className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
          >
            Reset
          </a>
        </div>
      </form>

      <section className="mt-5 rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Pratinjau template sertifikat
            </h2>
            <p className="mt-1 text-sm text-muted">
              {latestCertificate
                ? `Contoh data sertifikat terbaru: ${latestCertificate.user.name}.`
                : "Contoh tampilan sertifikat kelulusan yang diterbitkan untuk siswa."}
            </p>
          </div>
        </div>
        <div className="mt-4 max-w-4xl">
          <CertificateTemplate
            studentName={latestCertificate?.user.name ?? "Nama Siswa"}
            courseName={latestCertificate?.course.title ?? "Nama Kelas"}
            issueDate={
              latestCertificate
                ? formatDateId(latestCertificate.issuedAt)
                : formatDateId(new Date())
            }
            certificateCode={latestCertificate?.certificateCode ?? "PZP-KLS-0001"}
            signerName={
              process.env.CERT_SIGNER_NAME?.trim() || "Salim Ramadhan"
            }
            signerTitle={
              process.env.CERT_SIGNER_TITLE?.trim() ||
              "Founder, Programmer Zaman Purba"
            }
          />
        </div>
      </section>

      <div className="mt-5">
        {allCertificates.length === 0 ? (
          <AdminEmpty
            title="Belum ada sertifikat"
            description="Sertifikat terbit otomatis setelah siswa menyelesaikan seluruh materi kelas."
          />
        ) : certificates.length === 0 ? (
          <AdminEmpty
            title="Tidak ada sertifikat yang cocok"
            description="Coba kata kunci lain atau reset pencarian."
          />
        ) : (
          <AdminTable
            headers={[
              "Siswa",
              "Kelas",
              "Nomor",
              "Tanggal terbit",
              "Aksi",
            ]}
          >
            {certificates.map((certificate) => {
              const pdfUrl = storageFileUrl(certificate.pdfPath);
              return (
                <AdminTr key={certificate.id}>
                  <AdminTd>
                    <p className="font-medium">{certificate.user.name}</p>
                    <p className="text-xs text-muted">
                      {certificate.user.email}
                    </p>
                  </AdminTd>
                  <AdminTd>{certificate.course.title}</AdminTd>
                  <AdminTd className="font-medium">
                    {certificate.certificateCode}
                  </AdminTd>
                  <AdminTd className="whitespace-nowrap text-muted">
                    {formatShortDateId(certificate.issuedAt)}
                  </AdminTd>
                  <AdminTd>
                    {pdfUrl ? (
                      <a
                        href={pdfUrl}
                        download
                        className={cn(
                          buttonVariants({ variant: "secondary", size: "sm" }),
                          "whitespace-nowrap",
                        )}
                      >
                        Unduh PDF
                      </a>
                    ) : (
                      <span className="text-xs text-muted">
                        Berkas tidak tersedia
                      </span>
                    )}
                  </AdminTd>
                </AdminTr>
              );
            })}
          </AdminTable>
        )}
      </div>
      <p className="mt-5 text-xs text-muted">
        Sertifikat dibuat otomatis setelah siswa menyelesaikan seluruh materi
        kelas.
      </p>

      {courseGroups.size > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
              Sertifikat per kelas
            </h2>
            <p className="text-sm text-muted">
              {courseGroups.size.toLocaleString("id-ID")} kelas
            </p>
          </div>
          <AdminTable
            headers={["Kelas", "Kategori", "Sertifikat terbit"]}
            minWidthClass="min-w-[520px]"
          >
            {Array.from(courseGroups.values()).map((group) => (
              <AdminTr key={group.title}>
                <AdminTd className="font-medium">{group.title}</AdminTd>
                <AdminTd className="text-muted">{group.category}</AdminTd>
                <AdminTd>{group.count.toLocaleString("id-ID")}</AdminTd>
              </AdminTr>
            ))}
          </AdminTable>
        </section>
      )}
    </div>
  );
}
