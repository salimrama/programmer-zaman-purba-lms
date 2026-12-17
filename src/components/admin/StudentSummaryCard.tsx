import { StatusBadge } from "@/components/admin/StatusBadge";
import { getInitials } from "@/lib/utils";
import { formatDateTimeId, formatShortDateId } from "@/app/admin/_lib/format";

export interface StudentSummaryCardProps {
  student: {
    name: string;
    email: string;
    status: string;
    phone: string | null;
    city: string | null;
    emailVerified: boolean;
    createdAt: Date;
    lastActiveAt: Date | null;
  };
}

export function StudentSummaryCard({ student }: StudentSummaryCardProps) {
  return (
    <section className="rounded-2xl border border-subtle bg-surface p-5">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-olive font-serif text-xl font-semibold text-surface"
          >
            {getInitials(student.name)}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                {student.name}
              </h2>
              <StatusBadge value={student.status} />
            </div>
            <p className="mt-1 break-words text-sm text-muted">
              {student.email}
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
              <span className="rounded-lg border border-subtle bg-cream px-2.5 py-1">
                Siswa
              </span>
              <span className="rounded-lg border border-subtle bg-cream px-2.5 py-1">
                Bergabung {formatShortDateId(student.createdAt)}
              </span>
              {student.city && (
                <span className="rounded-lg border border-subtle bg-cream px-2.5 py-1">
                  {student.city}
                </span>
              )}
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:shrink-0">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Email
            </dt>
            <dd className="mt-1 font-medium text-ink">
              {student.emailVerified ? "Terverifikasi" : "Belum terverifikasi"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Telepon
            </dt>
            <dd className="mt-1 font-medium text-ink">
              {student.phone || "Belum diisi"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Terakhir aktif
            </dt>
            <dd className="mt-1 font-medium text-ink">
              {student.lastActiveAt
                ? formatDateTimeId(student.lastActiveAt)
                : "Belum ada aktivitas"}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
