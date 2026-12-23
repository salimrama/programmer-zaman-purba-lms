import Image from "next/image";
import { ArticleDocument } from "@/components/player/ArticleDocument";
import {
  buildFileUrl,
  formatDurationText,
  parseStringArray,
} from "@/components/student/utils";

export interface ArticleViewerProps {
  title: string;
  content: unknown;
  imagePath: string | null;
  tags: unknown;
  durationSeconds: number | null;
}

export function ArticleViewer({
  title,
  content,
  imagePath,
  tags,
  durationSeconds,
}: ArticleViewerProps) {
  const coverUrl = buildFileUrl(imagePath);
  const tagList = parseStringArray(tags);
  const readingTime = formatDurationText(durationSeconds);

  return (
    <div>
      <article className="rounded-2xl border-[1.5px] border-ink bg-surface p-5 shadow-hard sm:p-7">
        {coverUrl && (
          <div className="mb-6 overflow-hidden rounded-xl border border-ink bg-cream">
            <Image
              src={coverUrl}
              alt={`Sampul artikel ${title}`}
              width={1200}
              height={630}
              priority
              unoptimized
              className="h-auto w-full object-cover"
            />
          </div>
        )}

        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          ARTIKEL
        </p>
        <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {title}
        </h2>
        <p className="mt-2 text-xs text-muted">
          Tim Programmer Zaman Purba
          {readingTime ? ` · ${readingTime} baca` : ""}
        </p>

        <div className="mt-6">
          <ArticleDocument content={content} />
        </div>
      </article>

      {tagList.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {tagList.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center rounded-full border border-subtle bg-surface px-3 py-1 text-xs font-medium text-muted"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
