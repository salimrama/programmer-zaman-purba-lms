import Link from "next/link";
import { buttonVariants } from "@/components/ui";
import { formatRupiah } from "@/lib/utils";
import { getCardBgClass, getLevelLabel } from "../_lib/theme";

export interface CourseCardData {
  slug: string;
  title: string;
  category: string;
  level: string;
  price: number;
  discountPrice: number | null;
  cardTheme: string;
}

export function CourseCard({ course }: { course: CourseCardData }) {
  const hasDiscount =
    course.discountPrice !== null &&
    course.discountPrice > 0 &&
    course.discountPrice < course.price;
  const finalPrice = hasDiscount
    ? (course.discountPrice as number)
    : course.price;

  return (
    <article
      className={`flex h-full flex-col rounded-2xl border-[1.5px] border-ink p-6 shadow-hard ${getCardBgClass(course.cardTheme)}`}
    >
      <div className="flex items-start justify-between gap-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
        <span>{course.category}</span>
        <span>{getLevelLabel(course.level)}</span>
      </div>
      <div aria-hidden="true" className="mt-2 h-px bg-ink/30" />

      <h3 className="mt-4 font-serif text-2xl font-semibold leading-tight tracking-tight text-ink">
        <Link
          href={`/kelas/${course.slug}`}
          className="underline-offset-4 hover:underline"
        >
          {course.title}
        </Link>
      </h3>

      <p className="mt-auto pb-3 pt-8 text-xs font-medium text-ink">
        Akses selamanya · Sertifikat
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink/15 bg-surface px-4 py-3">
        <div className="min-w-0 flex-1 basis-28">
          {hasDiscount ? (
            <p className="text-xs text-muted line-through">
              {formatRupiah(course.price)}
            </p>
          ) : null}
          <p className="font-serif text-2xl font-semibold leading-tight tracking-tight text-ink">
            {formatRupiah(finalPrice)}
          </p>
          <p className="text-[11px] text-muted">sekali bayar</p>
        </div>
        <Link
          href={`/kelas/${course.slug}`}
          className={buttonVariants({
            variant: "primary",
            size: "sm",
            className: "shrink-0 px-4",
          })}
        >
          Lihat kelas
        </Link>
      </div>
    </article>
  );
}
