import { connection } from "next/server";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import {
  AdminConfirmButton,
  AdminEmpty,
  AdminPageHeader,
  AdminTable,
  AdminTd,
  AdminTr,
  KpiCard,
} from "@/components/admin";
import { Badge, Button, Input, buttonVariants } from "@/components/ui";
import { prisma } from "@/lib/db";
import { CERTIFICATE_MIN_QUIZ_SCORE_PERCENT } from "@/lib/learning-rules";
import { cn } from "@/lib/utils";
import {
  formatShortDateId,
  storageFileUrl,
} from "@/app/admin/_lib/format";
import {
  AdminPagination,
  parseAdminPageParam,
  resolveAdminPagination,
} from "@/app/admin/_lib/pagination";

export const instant = false;

const PAGE_SIZE = 20;

const certificateListSelect = {
  id: true,
  certificateCode: true,
  pdfPath: true,
  imagePath: true,
  mimeType: true,
  issuedAt: true,
  archiveHistory: true,
  user: { select: { name: true, email: true } },
  course: { select: { title: true } },
} satisfies Prisma.CertificateSelect;

const templateListInclude = {
  courses: {
    orderBy: { title: "asc" as const },
    select: { id: true, title: true, code: true, status: true },
  },
} satisfies Prisma.CertificateTemplateInclude;

type CertificateListRow = Prisma.CertificateGetPayload<{
  select: typeof certificateListSelect;
}>;

type TemplateListRow = Prisma.CertificateTemplateGetPayload<{
  include: typeof templateListInclude;
}>;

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
  const tab = firstParam(params.tab) === "template" ? "template" : "terbit";
  const requestedPage = parseAdminPageParam(params.page);

  const certificateWhere: Prisma.CertificateWhereInput = q
    ? {
        OR: [
          { certificateCode: { contains: q, mode: "insensitive" } },
          { user: { name: { contains: q, mode: "insensitive" } } },
          { user: { email: { contains: q, mode: "insensitive" } } },
          { course: { title: { contains: q, mode: "insensitive" } } },
        ],
      }
    : {};

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [totalCertificates, filteredCertificates, thisMonth, templateCount] =
    await Promise.all([
      prisma.certificate.count(),
      tab === "terbit"
        ? prisma.certificate.count({ where: certificateWhere })
        : Promise.resolve(0),
      prisma.certificate.count({ where: { issuedAt: { gte: monthStart } } }),
      prisma.certificateTemplate.count(),
    ]);

  const certificatePagination = resolveAdminPagination(
    filteredCertificates,
    PAGE_SIZE,
    requestedPage,
  );
  const templatePagination = resolveAdminPagination(
    templateCount,
    PAGE_SIZE,
    requestedPage,
  );

  const certificates: CertificateListRow[] =
    tab === "terbit"
      ? await prisma.certificate.findMany({
          where: certificateWhere,
          orderBy: { issuedAt: "desc" },
          skip: certificatePagination.skip,
          take: PAGE_SIZE,
          select: certificateListSelect,
        })
      : [];

  let templates: TemplateListRow[] = [];
  const certificateCountByTemplate = new Map<string, number>();
  if (tab === "template") {
    const [templateRows, certificateCountGroups] = await Promise.all([
      prisma.certificateTemplate.findMany({
        orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
        skip: templatePagination.skip,
        take: PAGE_SIZE,
        include: templateListInclude,
      }),
      prisma.certificate.groupBy({
        by: ["certificateTemplateId"],
        where: { certificateTemplateId: { not: null } },
        _count: { _all: true },
      }),
    ]);
    templates = templateRows;
    for (const group of certificateCountGroups) {
      if (group.certificateTemplateId) {
        certificateCountByTemplate.set(
          group.certificateTemplateId,
          group._count._all,
        );
      }
    }
  }

  return (
    <div className="animate-page-enter">
      <AdminPageHeader
        eyebrow="Management / Sertifikat"
        title="Sertifikat"
        description={`Kelola sertifikat kelulusan siswa dan template desainnya. Sertifikat terbit setelah seluruh materi selesai dan skor terbaik setiap kuis minimal ${CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}%.`}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total sertifikat"
          value={totalCertificates.toLocaleString("id-ID")}
          highlight
        />
        <KpiCard label="Bulan ini" value={thisMonth.toLocaleString("id-ID")} />
        <KpiCard
          label="Template sertifikat"
          value={templateCount.toLocaleString("id-ID")}
        />
      </div>

      <nav
        aria-label="Sub-tab sertifikat"
        className="mb-6 mt-5 flex flex-wrap items-center gap-2"
      >
        <Link
          href="/admin/sertifikat"
          aria-current={tab === "terbit" ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-medium transition-colors",
            tab === "terbit"
              ? "border-ink bg-olive text-surface focus-visible:outline-[#b8e356]"
              : "border-subtle bg-surface text-ink hover:border-ink",
          )}
        >
          Sertifikat Terbit
        </Link>
        <Link
          href="/admin/sertifikat?tab=template"
          aria-current={tab === "template" ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-medium transition-colors",
            tab === "template"
              ? "border-ink bg-olive text-surface focus-visible:outline-[#b8e356]"
              : "border-subtle bg-surface text-ink hover:border-ink",
          )}
        >
          Template Sertifikat
        </Link>
      </nav>

      {tab === "terbit" ? (
        <>
          <form
            method="get"
            action="/admin/sertifikat"
            className="flex flex-col gap-3 rounded-2xl border border-subtle bg-surface p-4 sm:flex-row sm:items-end"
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
              <Link
                href="/admin/sertifikat"
                className="inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-medium text-muted hover:text-ink"
              >
                Reset
              </Link>
            </div>
          </form>

          <div className="mt-5">
            {totalCertificates === 0 ? (
              <AdminEmpty
                title="Belum ada sertifikat"
                description="Sertifikat terbit otomatis setelah siswa memenuhi syarat kelulusan kelas."
              />
            ) : filteredCertificates === 0 ? (
              <AdminEmpty
                title="Tidak ada sertifikat yang cocok"
                description="Coba kata kunci lain atau reset pencarian."
              />
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                      Daftar sertifikat terbit
                    </h2>
                    <p className="mt-0.5 text-sm text-muted">
                      {filteredCertificates.toLocaleString("id-ID")} dari{" "}
                      {totalCertificates.toLocaleString("id-ID")} sertifikat
                    </p>
                  </div>
                  <AdminConfirmButton
                    label="Regenerate semua"
                    confirmTitle="Regenerasi semua sertifikat?"
                    confirmDescription="Semua sertifikat akan dirender ulang menjadi PNG memakai template kelas masing-masing. Berkas dan metadata lama tetap disimpan sebagai arsip berversi."
                    confirmLabel="Regenerate semua"
                    endpoint="/api/admin/certificates/regenerate"
                    method="POST"
                    body={{ all: true }}
                    successMessage="Regenerasi massal selesai"
                    variant="admin"
                    confirmVariant="admin"
                    size="sm"
                  />
                </div>

                <AdminTable
                  headers={[
                    "Siswa",
                    "Kelas",
                    "Nomor",
                    "Berkas",
                    "Tanggal terbit",
                    "Aksi",
                  ]}
                  minWidthClass="min-w-[980px]"
                >
                  {certificates.map((certificate) => {
                    const filePath =
                      certificate.imagePath ?? certificate.pdfPath;
                    const fileUrl = storageFileUrl(filePath);
                    const isPng =
                      certificate.mimeType === "image/png" ||
                      filePath.toLowerCase().endsWith(".png");
                    const fileLabel = isPng ? "PNG" : "PDF";
                    const archiveCount = Array.isArray(certificate.archiveHistory)
                      ? certificate.archiveHistory.length
                      : 0;
                    const downloadName = `Sertifikat-${certificate.certificateCode}.${isPng ? "png" : "pdf"}`;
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
                          {archiveCount > 0 && (
                            <p className="mt-0.5 text-xs font-normal text-muted">
                              Arsip: {archiveCount.toLocaleString("id-ID")} versi
                            </p>
                          )}
                        </AdminTd>
                        <AdminTd>
                          <Badge variant={isPng ? "success" : "warning"}>
                            {fileLabel}
                          </Badge>
                        </AdminTd>
                        <AdminTd className="whitespace-nowrap text-muted">
                          {formatShortDateId(certificate.issuedAt)}
                        </AdminTd>
                        <AdminTd>
                          <div className="flex flex-wrap items-center gap-2">
                            {fileUrl ? (
                              <>
                                <a
                                  href={fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={cn(
                                    buttonVariants({
                                      variant: "secondary",
                                      size: "sm",
                                    }),
                                    "whitespace-nowrap",
                                  )}
                                >
                                  Lihat
                                </a>
                                <a
                                  href={fileUrl}
                                  download={downloadName}
                                  className={cn(
                                    buttonVariants({
                                      variant: "secondary",
                                      size: "sm",
                                    }),
                                    "whitespace-nowrap",
                                  )}
                                >
                                  Unduh {fileLabel}
                                </a>
                              </>
                            ) : (
                              <span className="text-xs text-muted">
                                Berkas tidak tersedia
                              </span>
                            )}
                            <AdminConfirmButton
                              label="Regenerate"
                              confirmTitle="Regenerasi sertifikat ini?"
                              confirmDescription={`Sertifikat ${certificate.certificateCode} akan dirender ulang menjadi PNG memakai template terbaru kelas. Berkas dan metadata lama tetap disimpan sebagai arsip berversi.`}
                              confirmLabel="Regenerate"
                              endpoint="/api/admin/certificates/regenerate"
                              method="POST"
                              body={{ certificateId: certificate.id }}
                              successMessage="Sertifikat berhasil diregenerasi"
                              variant="secondary"
                              confirmVariant="admin"
                              size="sm"
                            />
                          </div>
                        </AdminTd>
                      </AdminTr>
                    );
                  })}
                </AdminTable>
              </>
            )}
          </div>

          <AdminPagination
            page={certificatePagination.page}
            pageSize={PAGE_SIZE}
            totalItems={filteredCertificates}
            totalPages={certificatePagination.totalPages}
            basePath="/admin/sertifikat"
            filters={{ q: q || undefined }}
            itemLabel="sertifikat"
          />
        </>
      ) : (
        <section>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
                Template sertifikat
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                Desain background dan tata letak teks yang dapat dipakai lintas
                kelas.
              </p>
            </div>
            <Link
              href="/admin/sertifikat/template/baru"
              className={cn(
                buttonVariants({ variant: "coral", size: "md" }),
                "whitespace-nowrap",
              )}
            >
              + Tambah sertifikat
            </Link>
          </div>

          {templateCount === 0 ? (
            <AdminEmpty
              title="Belum ada template sertifikat"
              description="Buat template desain pertama dengan mengunggah background dan menata teks otomatis di kanvas."
              action={
                <Link
                  href="/admin/sertifikat/template/baru"
                  className={cn(
                    buttonVariants({ variant: "coral", size: "md" }),
                  )}
                >
                  + Tambah sertifikat
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {templates.map((template) => {
                const thumbnailUrl = storageFileUrl(template.bgImagePath);
                const certificateCount =
                  certificateCountByTemplate.get(template.id) ?? 0;
                const publishedCourses = template.courses.filter(
                  (course) => course.status === "PUBLISHED",
                );
                const deleteBlocked =
                  certificateCount > 0 || publishedCourses.length > 0;
                const deleteBlockedReason =
                  publishedCourses.length > 0
                    ? `Template masih dipakai kelas berstatus Terbit: ${publishedCourses
                        .map((course) => course.title)
                        .join(", ")}`
                    : `Template masih dipakai ${certificateCount.toLocaleString(
                        "id-ID",
                      )} sertifikat siswa (termasuk riwayat yang sudah terbit)`;
                const draftCourseNames = template.courses
                  .filter((course) => course.status === "DRAFT")
                  .map((course) => course.title);
                const firstCourse = template.courses[0];
                const editHref = `/admin/sertifikat/template/${template.id}${
                  firstCourse
                    ? `?courseId=${encodeURIComponent(firstCourse.id)}`
                    : ""
                }`;
                return (
                  <article
                    key={template.id}
                    className="card-3d flex flex-col rounded-2xl bg-surface p-4"
                  >
                    <div className="overflow-hidden rounded-xl border border-subtle bg-sand">
                      {thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thumbnailUrl}
                          alt={`Thumbnail template ${template.name}`}
                          className="h-40 w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-40 items-center justify-center text-xs text-muted">
                          Thumbnail tidak tersedia
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-serif text-lg font-semibold leading-tight tracking-tight text-ink">
                          {template.name}
                        </h3>
                        <p className="mt-1 text-xs text-muted">
                          {template.bgWidth} × {template.bgHeight} px
                        </p>
                      </div>
                      {template.isDefault && (
                        <Badge variant="success">Default</Badge>
                      )}
                    </div>

                    <div className="mt-2">
                      <p className="text-xs font-medium text-muted">
                        {template.courses.length > 0
                          ? `Dipakai ${template.courses.length} kelas`
                          : "Belum dihubungkan ke kelas"}
                      </p>
                      {template.courses.length > 0 && (
                        <div
                          className="mt-1.5 flex flex-wrap gap-1.5"
                          title={template.courses
                            .map(
                              (course) =>
                                `${course.title} (${course.status === "PUBLISHED" ? "Terbit" : "Draft"})`,
                            )
                            .join(", ")}
                        >
                          {template.courses.slice(0, 5).map((course) => (
                            <span
                              key={course.id}
                              className="inline-flex max-w-full items-center gap-1 rounded-full border border-subtle bg-cream px-2 py-1 text-[11px] font-medium text-ink"
                            >
                              <span className="max-w-[150px] truncate">
                                {course.title}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                                  course.status === "PUBLISHED"
                                    ? "bg-[#e3f1d8] text-[#265c2b]"
                                    : "bg-sand text-muted",
                                )}
                              >
                                {course.status === "PUBLISHED"
                                  ? "Terbit"
                                  : "Draft"}
                              </span>
                            </span>
                          ))}
                          {template.courses.length > 5 && (
                            <span className="inline-flex items-center rounded-full border border-subtle bg-sand px-2 py-1 text-[11px] font-medium text-muted">
                              +{template.courses.length - 5} lainnya
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {certificateCount > 0 && (
                      <p className="mt-2 text-xs text-[#8a5a19]">
                        Dipakai {certificateCount.toLocaleString("id-ID")}{" "}
                        sertifikat terbit.
                      </p>
                    )}
                    {publishedCourses.length > 0 && (
                      <p className="mt-1 text-xs text-[#8a5a19]">
                        Terkunci hapus: masih dipakai kelas Terbit.
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        href={editHref}
                        className={cn(
                          buttonVariants({ variant: "admin", size: "sm" }),
                          "whitespace-nowrap",
                        )}
                      >
                        Edit
                      </Link>
                      {deleteBlocked ? (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled
                          title={deleteBlockedReason}
                        >
                          Hapus
                        </Button>
                      ) : (
                        <AdminConfirmButton
                          label="Hapus"
                          confirmTitle="Hapus template sertifikat ini?"
                          confirmDescription={
                            draftCourseNames.length > 0
                              ? `Template "${template.name}" akan dihapus permanen. Kelas Draft berikut akan dilepas dan tidak lagi memakai template ini: ${draftCourseNames.join(", ")}.`
                              : `Template "${template.name}" akan dihapus permanen.`
                          }
                          confirmLabel="Hapus template"
                          endpoint={`/api/admin/certificates/templates/${template.id}`}
                          method="DELETE"
                          successMessage="Template sertifikat dihapus"
                          variant="danger"
                          confirmVariant="danger"
                          size="sm"
                        />
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <AdminPagination
            page={templatePagination.page}
            pageSize={PAGE_SIZE}
            totalItems={templateCount}
            totalPages={templatePagination.totalPages}
            basePath="/admin/sertifikat"
            filters={{ tab: "template" }}
            itemLabel="template"
          />
        </section>
      )}
    </div>
  );
}
