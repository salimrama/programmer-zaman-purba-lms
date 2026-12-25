"use client";

import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Info,
  Lightbulb,
  Move,
  Presentation,
  Trash2,
  Video,
} from "lucide-react";
import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import { ArticleVideoPlayer } from "@/components/player/ArticleVideoPlayer";
import { storageFileUrl } from "@/app/admin/_lib/client-utils";
import {
  ARTICLE_ALIGN_LABELS,
  ARTICLE_BLOCK_ALIGNS,
  ARTICLE_IMAGE_SIZES,
  ARTICLE_SIZE_LABELS,
  CALLOUT_VARIANTS,
  CALLOUT_VARIANT_LABELS,
  articleMediaKindForPath,
  getArticleAlign,
  getArticleSize,
  getCalloutVariant,
  normalizeArticleMediaPath,
  type ArticleBlockAlign,
  type ArticleImageSize,
  type ArticleMediaKindValue,
  type CalloutVariant,
} from "@/lib/article-media/document";
import { extractYouTubeEmbedUrl } from "@/lib/article-media/youtube";
import { cn } from "@/lib/utils";
import { moveBlockNode } from "./editor-utils";

const SlidePdfViewer = dynamic(
  () => import("@/components/player/SlidePdfViewer"),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-40 items-center justify-center bg-surface text-xs text-muted">
        Memuat pratinjau slide...
      </div>
    ),
  },
);

const SIZE_CLASSES: Record<ArticleImageSize, string> = {
  sm: "max-w-[320px]",
  md: "max-w-[560px]",
  full: "max-w-full",
};

const ALIGN_CLASSES: Record<ArticleBlockAlign, string> = {
  left: "mr-auto ml-0",
  center: "mx-auto",
  right: "ml-auto mr-0",
};

const CALLOUT_STYLES: Record<CalloutVariant, string> = {
  tip: "bg-[#eef7d8]",
  info: "bg-[#efeaf4]",
  warning: "bg-[#fbe9e7]",
};

const CALLOUT_ICONS: Record<CalloutVariant, typeof Lightbulb> = {
  tip: Lightbulb,
  info: Info,
  warning: AlertTriangle,
};

const controlButtonClass =
  "flex h-9 w-9 items-center justify-center rounded-lg border border-subtle bg-surface text-ink transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const controlSelectClass =
  "min-h-9 rounded-lg border border-subtle bg-surface px-2 text-xs text-ink focus:border-ink focus:outline-none";

function articleMediaPreviewUrl(
  rawPath: unknown,
  expectedKind: ArticleMediaKindValue,
) {
  const normalized = normalizeArticleMediaPath(rawPath);
  if (!normalized || articleMediaKindForPath(normalized) !== expectedKind) {
    return null;
  }
  return storageFileUrl(normalized);
}

function formatSlideSize(bytes: number | null | undefined) {
  if (!bytes || bytes <= 0) {
    return null;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface BlockChromeProps {
  editor: NodeViewProps["editor"];
  getPos: NodeViewProps["getPos"];
  deleteNode: () => void;
  selected: boolean;
  label: string;
  extraControls?: ReactNode;
  children: ReactNode;
}

function BlockChrome({
  editor,
  getPos,
  deleteNode,
  selected,
  label,
  extraControls,
  children,
}: BlockChromeProps) {
  return (
    <NodeViewWrapper
      className={cn(
        "my-4 rounded-xl border-[1.5px] bg-cream p-3 transition-colors sm:p-4",
        selected
          ? "border-ink shadow-[3px_3px_0_#182218]"
          : "border-subtle",
      )}
    >
      <div
        contentEditable={false}
        className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-2"
      >
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
          <Move aria-hidden="true" className="h-3.5 w-3.5" data-drag-handle />
          {label}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {extraControls}
          <button
            type="button"
            aria-label="Naikkan blok"
            title="Naikkan blok"
            className={controlButtonClass}
            onClick={() => moveBlockNode(editor, getPos(), -1)}
          >
            <ArrowUp aria-hidden="true" className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Turunkan blok"
            title="Turunkan blok"
            className={controlButtonClass}
            onClick={() => moveBlockNode(editor, getPos(), 1)}
          >
            <ArrowDown aria-hidden="true" className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Hapus blok"
            title="Hapus blok"
            className={cn(
              controlButtonClass,
              "border-[#f3c6c1] text-[#a6261e] hover:border-[#a6261e]",
            )}
            onClick={deleteNode}
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>
      {children}
    </NodeViewWrapper>
  );
}

function SizeAlignControls({
  node,
  updateAttributes,
  label,
}: {
  node: NodeViewProps["node"];
  updateAttributes: NodeViewProps["updateAttributes"];
  label: string;
}) {
  const size = getArticleSize(node.attrs.size);
  const align = getArticleAlign(node.attrs.align);
  return (
    <>
      <select
        aria-label={`Ukuran tampilan ${label}`}
        title="Ukuran tampilan"
        value={size}
        onChange={(event) =>
          updateAttributes({ size: event.target.value as ArticleImageSize })
        }
        className={controlSelectClass}
      >
        {ARTICLE_IMAGE_SIZES.map((option) => (
          <option key={option} value={option}>
            {ARTICLE_SIZE_LABELS[option]}
          </option>
        ))}
      </select>
      <select
        aria-label={`Perataan ${label}`}
        title="Perataan tampilan"
        value={align}
        onChange={(event) =>
          updateAttributes({ align: event.target.value as ArticleBlockAlign })
        }
        className={controlSelectClass}
      >
        {ARTICLE_BLOCK_ALIGNS.map((option) => (
          <option key={option} value={option}>
            {ARTICLE_ALIGN_LABELS[option]}
          </option>
        ))}
      </select>
    </>
  );
}

function CaptionInput({
  value,
  placeholder,
  onChange,
}: {
  value: unknown;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      type="text"
      value={typeof value === "string" ? value : ""}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
        }
      }}
      placeholder={placeholder}
      aria-label={placeholder}
      className="mt-2 w-full rounded-lg border border-subtle bg-surface px-3 py-2 text-xs text-ink placeholder:text-[#8e948c] focus:border-ink focus:outline-none"
    />
  );
}

export function ArticleImageNodeView({
  node,
  editor,
  getPos,
  deleteNode,
  selected,
  updateAttributes,
}: NodeViewProps) {
  const rawSrc = typeof node.attrs.src === "string" ? node.attrs.src : "";
  const src = articleMediaPreviewUrl(rawSrc, "IMAGE");
  const size = getArticleSize(node.attrs.size);
  const align = getArticleAlign(node.attrs.align);
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
  const alt =
    typeof node.attrs.alt === "string" && node.attrs.alt.trim()
      ? node.attrs.alt
      : caption || "Foto artikel";

  return (
    <BlockChrome
      editor={editor}
      getPos={getPos}
      deleteNode={deleteNode}
      selected={selected}
      label="FOTO"
      extraControls={
        <SizeAlignControls
          node={node}
          updateAttributes={updateAttributes}
          label="foto"
        />
      }
    >
      <figure className="w-full">
        <div className={cn("w-full", SIZE_CLASSES[size], ALIGN_CLASSES[align])}>
          {src ? (
            <Image
              src={src}
              alt={alt}
              width={1200}
              height={700}
              unoptimized
              className="h-auto max-h-[420px] w-full rounded-lg border border-ink bg-sand object-contain"
            />
          ) : (
            <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-subtle bg-surface px-4 text-center text-xs text-muted">
              Berkas foto tidak tersedia. Hapus blok ini lalu sisipkan ulang.
            </div>
          )}
          <CaptionInput
            value={caption}
            placeholder="Tulis keterangan foto (opsional)"
            onChange={(value) => updateAttributes({ caption: value })}
          />
        </div>
      </figure>
    </BlockChrome>
  );
}

export function LegacyImageNodeView({
  node,
  editor,
  getPos,
  deleteNode,
  selected,
}: NodeViewProps) {
  const rawSrc = typeof node.attrs.src === "string" ? node.attrs.src : "";
  const safeSrc = articleMediaPreviewUrl(rawSrc, "IMAGE");
  const alt =
    typeof node.attrs.alt === "string" && node.attrs.alt.trim()
      ? node.attrs.alt
      : "Gambar artikel";

  return (
    <BlockChrome
      editor={editor}
      getPos={getPos}
      deleteNode={deleteNode}
      selected={selected}
      label="GAMBAR"
    >
      {safeSrc ? (
        <Image
          src={safeSrc}
          alt={alt}
          width={1200}
          height={700}
          unoptimized
          className="mx-auto h-auto max-h-[420px] w-full rounded-lg border border-ink bg-sand object-contain"
        />
      ) : (
        <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-subtle bg-surface px-4 text-center text-xs text-muted">
          Sumber gambar lama tidak tersedia.
        </div>
      )}
    </BlockChrome>
  );
}

export function ArticleVideoNodeView({
  node,
  editor,
  getPos,
  deleteNode,
  selected,
  updateAttributes,
}: NodeViewProps) {
  const source = node.attrs.source === "LOCAL" ? "LOCAL" : "YOUTUBE";
  const rawUrl = typeof node.attrs.url === "string" ? node.attrs.url : "";
  const size = getArticleSize(node.attrs.size);
  const align = getArticleAlign(node.attrs.align);
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
  const localSrc =
    source === "LOCAL" ? articleMediaPreviewUrl(rawUrl, "VIDEO") : null;
  const embedUrl =
    source === "YOUTUBE" ? extractYouTubeEmbedUrl(rawUrl) : null;

  return (
    <BlockChrome
      editor={editor}
      getPos={getPos}
      deleteNode={deleteNode}
      selected={selected}
      label={source === "YOUTUBE" ? "VIDEO YOUTUBE" : "VIDEO MP4"}
      extraControls={
        <SizeAlignControls
          node={node}
          updateAttributes={updateAttributes}
          label="video"
        />
      }
    >
      <div className={cn("w-full", SIZE_CLASSES[size], ALIGN_CLASSES[align])}>
        {source === "YOUTUBE" ? (
          embedUrl ? (
            <div className="overflow-hidden rounded-lg border border-ink bg-black">
              <iframe
                src={embedUrl}
                title={caption || "Video YouTube artikel"}
                width={960}
                height={540}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="aspect-video w-full border-0"
              />
            </div>
          ) : (
            <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-subtle bg-surface px-4 text-center text-xs text-muted">
              Tautan YouTube belum valid. Hapus blok ini lalu sisipkan ulang
              video dengan tautan yang benar.
            </div>
          )
        ) : localSrc ? (
          <div className="overflow-hidden rounded-lg border border-ink">
            <ArticleVideoPlayer
              src={localSrc}
              title={caption || "Video artikel"}
            />
          </div>
        ) : (
          <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-subtle bg-surface px-4 text-center text-xs text-muted">
            Berkas video belum tersedia. Hapus blok ini lalu unggah ulang video.
          </div>
        )}
        <CaptionInput
          value={caption}
          placeholder="Tulis keterangan video (opsional)"
          onChange={(value) => updateAttributes({ caption: value })}
        />
      </div>
    </BlockChrome>
  );
}

export function ArticleSlideNodeView({
  node,
  editor,
  getPos,
  deleteNode,
  selected,
  updateAttributes,
}: NodeViewProps) {
  const [showPreview, setShowPreview] = useState(false);
  const pdfPath = typeof node.attrs.pdfPath === "string" ? node.attrs.pdfPath : "";
  const originalPath =
    typeof node.attrs.originalPath === "string" ? node.attrs.originalPath : "";
  const fileName =
    typeof node.attrs.fileName === "string" ? node.attrs.fileName : "Slide";
  const pageCount =
    typeof node.attrs.pageCount === "number" ? node.attrs.pageCount : null;
  const fileSizeBytes =
    typeof node.attrs.fileSizeBytes === "number"
      ? node.attrs.fileSizeBytes
      : null;
  const allowDownload = node.attrs.allowDownload !== false;
  const caption = typeof node.attrs.caption === "string" ? node.attrs.caption : "";
  const pdfUrl = articleMediaPreviewUrl(pdfPath, "SLIDE");
  const size = getArticleSize(node.attrs.size);
  const align = getArticleAlign(node.attrs.align);
  const sizeLabel = formatSlideSize(fileSizeBytes);
  const originalExtension = originalPath.split(".").pop()?.toLowerCase() ?? "";
  const hasPresentation =
    originalPath && originalPath !== pdfPath && originalExtension !== "pdf";

  return (
    <BlockChrome
      editor={editor}
      getPos={getPos}
      deleteNode={deleteNode}
      selected={selected}
      label="SLIDE"
      extraControls={
        <>
          <label className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-subtle bg-surface px-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={allowDownload}
              onChange={(event) =>
                updateAttributes({ allowDownload: event.target.checked })
              }
              className="h-3.5 w-3.5 accent-[#182218]"
            />
            Tombol unduh
          </label>
          <SizeAlignControls
            node={node}
            updateAttributes={updateAttributes}
            label="slide"
          />
        </>
      }
    >
      <div className={cn("w-full", SIZE_CLASSES[size], ALIGN_CLASSES[align])}>
        <div className="rounded-lg border border-ink bg-surface p-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-ink bg-purple/40 text-ink">
                <Presentation aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="break-all text-sm font-semibold text-ink">
                  {fileName}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  PDF
                  {pageCount ? ` · ${pageCount} halaman` : ""}
                  {sizeLabel ? ` · ${sizeLabel}` : ""}
                  {hasPresentation
                    ? ` · Berkas asli .${originalExtension.toUpperCase()}`
                    : ""}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="min-h-9 rounded-lg border-[1.5px] border-ink bg-lime px-3 text-xs font-semibold text-ink shadow-[2px_2px_0_#182218] transition-transform hover:-translate-x-[1px] hover:-translate-y-[1px]"
              onClick={() => setShowPreview((current) => !current)}
            >
              {showPreview ? "Sembunyikan pratinjau" : "Pratinjau slide"}
            </button>
          </div>

          {showPreview ? (
            <div className="mt-3 overflow-hidden rounded-lg border border-ink">
              {pdfUrl ? (
                <SlidePdfViewer
                  fileUrl={pdfUrl}
                  title={fileName}
                  pageCount={pageCount}
                />
              ) : (
                <div className="flex min-h-32 items-center justify-center bg-surface px-4 text-center text-xs text-muted">
                  Berkas PDF slide belum tersedia.
                </div>
              )}
            </div>
          ) : null}
        </div>
        <CaptionInput
          value={caption}
          placeholder="Tulis keterangan slide (opsional)"
          onChange={(value) => updateAttributes({ caption: value })}
        />
      </div>
    </BlockChrome>
  );
}

export function CalloutNodeView({
  node,
  editor,
  getPos,
  deleteNode,
  selected,
  updateAttributes,
}: NodeViewProps) {
  const variant = getCalloutVariant(node.attrs.variant);
  const Icon = CALLOUT_ICONS[variant];

  return (
    <NodeViewWrapper
      className={cn(
        "my-4 rounded-xl border-[1.5px] border-ink shadow-[3px_3px_0_#182218]",
        CALLOUT_STYLES[variant],
        selected && "ring-2 ring-ink ring-offset-1 ring-offset-surface",
      )}
    >
      <div
        contentEditable={false}
        className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/20 px-3 py-2 sm:px-4"
      >
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink">
          <Move aria-hidden="true" className="h-3.5 w-3.5" data-drag-handle />
          <Icon aria-hidden="true" className="h-3.5 w-3.5" />
          Catatan · {CALLOUT_VARIANT_LABELS[variant]}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Jenis catatan"
            title="Jenis catatan"
            value={variant}
            onChange={(event) =>
              updateAttributes({ variant: event.target.value as CalloutVariant })
            }
            className={controlSelectClass}
          >
            {CALLOUT_VARIANTS.map((option) => (
              <option key={option} value={option}>
                {CALLOUT_VARIANT_LABELS[option]}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Naikkan blok"
            title="Naikkan blok"
            className={controlButtonClass}
            onClick={() => moveBlockNode(editor, getPos(), -1)}
          >
            <ArrowUp aria-hidden="true" className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Turunkan blok"
            title="Turunkan blok"
            className={controlButtonClass}
            onClick={() => moveBlockNode(editor, getPos(), 1)}
          >
            <ArrowDown aria-hidden="true" className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Hapus blok"
            title="Hapus blok"
            className={cn(
              controlButtonClass,
              "border-[#f3c6c1] text-[#a6261e] hover:border-[#a6261e]",
            )}
            onClick={deleteNode}
          >
            <Trash2 aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>
      <NodeViewContent
        as="div"
        className="px-3 py-3 text-sm leading-6 text-ink sm:px-4 [&_p]:my-0 [&_p+p]:mt-2"
      />
    </NodeViewWrapper>
  );
}

export const ARTICLE_EDITOR_ICONS = {
  AlignLeft,
  AlignCenter,
  AlignRight,
  ImageIcon,
  Video,
  Presentation,
};
