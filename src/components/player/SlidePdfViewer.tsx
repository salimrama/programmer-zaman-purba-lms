"use client";

import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";

pdfjs.GlobalWorkerOptions.workerSrc = "/api/learning/pdf-worker";

export interface SlidePdfViewerProps {
  fileUrl: string;
  title: string;
  pageCount: number | null;
}

export default function SlidePdfViewer({
  fileUrl,
  title,
  pageCount,
}: SlidePdfViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(640);
  const [numPages, setNumPages] = useState(pageCount ?? 0);
  const [pageNumber, setPageNumber] = useState(1);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const updateWidth = () => {
      const nextWidth = Math.max(
        260,
        Math.min(element.clientWidth - 32, 760),
      );
      setContainerWidth(nextWidth);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const totalPages = numPages > 0 ? numPages : (pageCount ?? 0);

  if (loadError) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 bg-surface p-8 text-center">
        <p className="font-serif text-xl font-semibold text-ink">
          Slide gagal dimuat
        </p>
        <p className="max-w-sm text-sm text-muted">
          Berkas PDF tidak dapat ditampilkan saat ini. Periksa koneksi lalu coba
          lagi.
        </p>
        <button
          type="button"
          onClick={() => {
            setLoadError(false);
            setRetryKey((value) => value + 1);
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-ink bg-surface px-5 text-sm font-medium text-ink shadow-hard-sm transition-all hover:border-ink active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
        >
          <RefreshCw aria-hidden="true" className="h-4 w-4" />
          Coba lagi
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="bg-surface">
      <div className="flex min-h-[260px] justify-center overflow-hidden bg-sand/60 p-4 sm:p-5">
        <Document
          key={`${fileUrl}-${retryKey}`}
          file={fileUrl}
          onLoadSuccess={(document) => {
            setNumPages(document.numPages);
            setPageNumber((current) =>
              Math.min(Math.max(current, 1), document.numPages || 1),
            );
          }}
          onLoadError={() => setLoadError(true)}
          loading={
            <div className="flex min-h-[240px] items-center justify-center text-sm text-muted">
              Memuat slide...
            </div>
          }
          error={
            <div className="flex min-h-[240px] items-center justify-center text-sm text-[#a6261e]">
              Gagal memuat slide PDF.
            </div>
          }
        >
          <Page
            pageNumber={pageNumber}
            width={containerWidth}
            renderTextLayer={false}
            renderAnnotationLayer={false}
            loading={
              <div className="flex min-h-[240px] items-center justify-center text-sm text-muted">
                Memuat halaman...
              </div>
            }
            aria-label={`Halaman ${pageNumber} ${title}`}
          />
        </Document>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2f3e2f] bg-olive px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Halaman sebelumnya"
            disabled={pageNumber <= 1}
            onClick={() =>
              setPageNumber((current) => Math.max(1, current - 1))
            }
            className="flex h-11 w-11 items-center justify-center rounded-full border border-ink bg-surface text-ink transition-all hover:bg-cream disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
          </button>
          <span className="min-w-16 text-center text-xs font-medium text-surface">
            {totalPages > 0 ? `${pageNumber} / ${totalPages}` : "1 / -"}
          </span>
          <button
            type="button"
            aria-label="Halaman berikutnya"
            disabled={totalPages === 0 || pageNumber >= totalPages}
            onClick={() =>
              setPageNumber((current) =>
                totalPages > 0 ? Math.min(totalPages, current + 1) : current,
              )
            }
            className="flex h-11 w-11 items-center justify-center rounded-full border border-ink bg-surface text-ink transition-all hover:bg-cream disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ChevronRight aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <span className="text-xs text-surface/80">
          {totalPages > 0
            ? `${Math.round((pageNumber / totalPages) * 100)}%`
            : "Menyiapkan slide"}
        </span>
      </div>
    </div>
  );
}
