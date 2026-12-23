"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Download, Presentation } from "lucide-react";
import { buttonVariants } from "@/components/ui/Button";
import {
  buildFileUrl,
  formatFileSize,
} from "@/components/student/utils";

const SlidePdfViewer = dynamic(() => import("./SlidePdfViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[260px] items-center justify-center bg-surface text-sm text-muted">
      Memuat penampil slide...
    </div>
  ),
});

export interface ArticleSlideEmbedProps {
  pdfPath: string;
  originalPath: string;
  fileName: string;
  pageCount: number | null;
  fileSizeBytes: number | null;
  allowDownload: boolean;
  caption?: string;
}

function getExtension(value: string) {
  const clean = value.split("?")[0] ?? value;
  const index = clean.lastIndexOf(".");
  return index >= 0 ? clean.slice(index + 1).toLowerCase() : "";
}

export function ArticleSlideEmbed({
  pdfPath,
  originalPath,
  fileName,
  pageCount,
  fileSizeBytes,
  allowDownload,
  caption,
}: ArticleSlideEmbedProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) {
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setShouldLoad(true), 0);
      return () => window.clearTimeout(timer);
    }
    const element = containerRef.current;
    if (!element) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [shouldLoad]);

  const pdfUrl = buildFileUrl(pdfPath);
  const originalExtension = getExtension(originalPath);
  const hasSeparateOriginal =
    Boolean(originalPath) && originalPath !== pdfPath;
  const originalUrl = hasSeparateOriginal
    ? buildFileUrl(originalPath)
    : null;
  const originalIsPresentation =
    originalExtension === "ppt" || originalExtension === "pptx";
  const sizeLabel = formatFileSize(fileSizeBytes);

  return (
    <figure className="my-5">
      <div
        ref={containerRef}
        className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-olive shadow-[3px_3px_0_#182218]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2f3e2f] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-surface/20 bg-purple/30 text-surface">
              <Presentation aria-hidden="true" className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="break-all text-xs font-semibold text-surface">
                {fileName || "Slide"}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-surface/70">
                SLIDE
                {pageCount ? ` · ${pageCount} halaman` : ""}
                {sizeLabel ? ` · ${sizeLabel}` : ""}
              </p>
            </div>
          </div>
        </div>

        {pdfUrl ? (
          <div className="bg-surface p-2 sm:p-3">
            <div className="overflow-hidden rounded-xl border border-ink bg-surface">
              {shouldLoad ? (
                <SlidePdfViewer
                  fileUrl={pdfUrl}
                  title={fileName || "Slide artikel"}
                  pageCount={pageCount}
                />
              ) : (
                <div className="flex min-h-[260px] items-center justify-center bg-sand/50 px-4 text-center text-sm text-muted">
                  Slide akan dimuat saat mendekati layar.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex min-h-[220px] items-center justify-center bg-[#0f160f] px-6 text-center text-sm text-surface/80">
            Berkas PDF slide belum tersedia.
          </div>
        )}
      </div>

      {allowDownload ? (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2.5">
          {pdfUrl ? (
            <a
              href={pdfUrl}
              download
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              Unduh PDF
            </a>
          ) : null}
          {originalIsPresentation && originalUrl ? (
            <a
              href={originalUrl}
              download
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              Unduh {originalExtension.toUpperCase()}
            </a>
          ) : null}
        </div>
      ) : null}

      {caption ? (
        <figcaption className="mt-2 text-center text-xs text-muted">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
