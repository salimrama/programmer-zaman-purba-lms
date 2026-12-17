"use client";

import dynamic from "next/dynamic";
import { Download } from "lucide-react";
import { buttonVariants } from "@/components/ui/Button";
import {
  buildFileUrl,
  formatFileSize,
} from "@/components/student/utils";

const SlidePdfViewer = dynamic(() => import("./SlidePdfViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[320px] items-center justify-center bg-surface text-sm text-muted">
      Memuat penampil slide...
    </div>
  ),
});

export interface SlideViewerProps {
  title: string;
  chapterLabel: string;
  pdfPath: string | null;
  originalPath: string | null;
  pageCount: number | null;
  fileSizeBytes: number | null;
}

function getExtension(value: string | null) {
  if (!value) {
    return "";
  }
  const clean = value.split("?")[0];
  const index = clean.lastIndexOf(".");
  return index >= 0 ? clean.slice(index + 1).toLowerCase() : "";
}

export function SlideViewer({
  title,
  chapterLabel,
  pdfPath,
  originalPath,
  pageCount,
  fileSizeBytes,
}: SlideViewerProps) {
  const originalExtension = getExtension(originalPath);
  const fallbackPdfPath =
    !pdfPath && originalExtension === "pdf" ? originalPath : null;
  const effectivePdfPath = pdfPath ?? fallbackPdfPath;
  const pdfUrl = buildFileUrl(effectivePdfPath);

  const originalIsPresentation =
    originalExtension === "ppt" || originalExtension === "pptx";
  const originalLabel = originalExtension
    ? originalExtension.toUpperCase()
    : "PPTX";
  const originalUrl = originalIsPresentation
    ? buildFileUrl(originalPath)
    : null;

  const sizeLabel = formatFileSize(fileSizeBytes);

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-olive shadow-hard">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3 pt-4">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-surface/80">
            {title}
          </p>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-surface/80">
            {chapterLabel}
          </p>
        </div>

        {pdfUrl ? (
          <div className="px-4 pb-4 sm:px-6">
            <div className="overflow-hidden rounded-xl border border-ink bg-surface">
              <SlidePdfViewer
                key={pdfUrl}
                fileUrl={pdfUrl}
                title={title}
                pageCount={pageCount}
              />
            </div>
          </div>
        ) : (
          <div className="px-4 pb-4 sm:px-6">
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 rounded-xl border border-[#2f3e2f] bg-[#0f160f] p-8 text-center text-sm text-surface/80">
              <p className="font-serif text-xl font-semibold text-surface">
                Berkas slide PDF belum tersedia
              </p>
              {originalUrl ? (
                <p>
                  Pratinjau PDF belum tersedia, tetapi berkas presentasi{" "}
                  <span className="font-semibold text-surface">
                    .{originalExtension}
                  </span>{" "}
                  dapat diunduh melalui tombol Unduh {originalLabel} di bawah.
                </p>
              ) : (
                <p>
                  Materi slide ini belum memiliki berkas PDF maupun presentasi
                  yang dapat ditampilkan.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted">
          {effectivePdfPath
            ? "PDF"
            : originalIsPresentation
              ? `Presentasi ${originalLabel}`
              : "Slide"}
          {pageCount ? ` · ${pageCount} slide` : ""}
          {sizeLabel ? ` · ${sizeLabel}` : ""}
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          {pdfUrl && (
            <a
              href={pdfUrl}
              download
              className={buttonVariants({ variant: "primary", size: "sm" })}
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              Unduh PDF
            </a>
          )}
          {originalUrl && (
            <a
              href={originalUrl}
              download
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              Unduh {originalLabel}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
