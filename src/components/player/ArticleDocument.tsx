import type { ReactNode } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  Info,
  Lightbulb,
} from "lucide-react";
import { ArticleVideoPlayer } from "@/components/player/ArticleVideoPlayer";
import { ArticleSlideEmbed } from "@/components/player/LazyArticleSlide";
import { buildFileUrl } from "@/components/student/utils";
import {
  articleMediaKindForPath,
  getArticleAlign,
  getArticleSize,
  getCalloutVariant,
  getSafeTextAlign,
  normalizeArticleMediaPath,
  type ArticleBlockAlign,
  type ArticleImageSize,
  type CalloutVariant,
} from "@/lib/article-media/document";
import { extractYouTubeEmbedUrl } from "@/lib/article-media/youtube";
import { cn } from "@/lib/utils";

interface TiptapMark {
  type?: string;
  attrs?: Record<string, unknown>;
}

interface TiptapNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
}

export interface ArticleDocumentProps {
  content: unknown;
}

const SIZE_CLASSES: Record<ArticleImageSize, string> = {
  sm: "max-w-[360px]",
  md: "max-w-[680px]",
  full: "max-w-full",
};

const ALIGN_CLASSES: Record<ArticleBlockAlign, string> = {
  left: "mr-auto ml-0",
  center: "mx-auto",
  right: "ml-auto mr-0",
};

const CALLOUT_STYLES: Record<
  CalloutVariant,
  { wrapper: string; label: string; icon: typeof Lightbulb }
> = {
  tip: {
    wrapper: "border-ink bg-[#eef7d8]",
    label: "Tips",
    icon: Lightbulb,
  },
  info: {
    wrapper: "border-ink bg-[#efeaf4]",
    label: "Info",
    icon: Info,
  },
  warning: {
    wrapper: "border-ink bg-[#fbe9e7]",
    label: "Peringatan",
    icon: AlertTriangle,
  },
};

function isTiptapNode(value: unknown): value is TiptapNode {
  return typeof value === "object" && value !== null;
}

function isSafeHref(href: string) {
  if (!href || href.startsWith("//") || href.includes("\\")) {
    return false;
  }
  return (
    href.startsWith("http://") ||
    href.startsWith("https://") ||
    href.startsWith("mailto:") ||
    (href.startsWith("/") && !href.startsWith("//"))
  );
}

function renderTextNode(node: TiptapNode, key: string): ReactNode {
  let element: ReactNode = node.text ?? "";

  if (Array.isArray(node.marks)) {
    for (const mark of node.marks) {
      if (!mark || typeof mark.type !== "string") {
        continue;
      }
      switch (mark.type) {
        case "bold":
          element = <strong className="font-semibold">{element}</strong>;
          break;
        case "italic":
          element = <em>{element}</em>;
          break;
        case "strike":
          element = <s>{element}</s>;
          break;
        case "underline":
          element = <u>{element}</u>;
          break;
        case "code":
          element = (
            <code className="rounded bg-sand px-1.5 py-0.5 font-mono text-[0.85em] text-ink">
              {element}
            </code>
          );
          break;
        case "link": {
          const rawHref =
            typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
          if (rawHref && isSafeHref(rawHref)) {
            const isExternal =
              rawHref.startsWith("http://") || rawHref.startsWith("https://");
            element = (
              <a
                href={rawHref}
                {...(isExternal
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
                className="font-medium underline decoration-lime decoration-2 underline-offset-2 hover:text-olive"
              >
                {element}
              </a>
            );
          }
          break;
        }
        default:
          break;
      }
    }
  }

  return <span key={key}>{element}</span>;
}

function collectText(node: TiptapNode): string {
  if (typeof node.text === "string") {
    return node.text;
  }
  if (!Array.isArray(node.content)) {
    return "";
  }
  return node.content.map(collectText).join("");
}

function renderChildren(
  nodes: TiptapNode[] | undefined,
  keyPrefix: string,
): ReactNode[] {
  if (!Array.isArray(nodes)) {
    return [];
  }
  return nodes.map((child, index) =>
    renderNode(child, `${keyPrefix}-${index}`),
  );
}

function textAlignStyle(value: unknown) {
  const textAlign = getSafeTextAlign(value);
  return textAlign ? { textAlign } : undefined;
}

function renderMediaFigure({
  key,
  size,
  align,
  caption,
  children,
}: {
  key?: string;
  size: ArticleImageSize;
  align: ArticleBlockAlign;
  caption: string;
  children: ReactNode;
}) {
  return (
    <figure key={key} className="my-5">
      <div className={cn("w-full", SIZE_CLASSES[size], ALIGN_CLASSES[align])}>
        {children}
        {caption ? (
          <figcaption className="mt-2 text-center text-xs text-muted">
            {caption}
          </figcaption>
        ) : null}
      </div>
    </figure>
  );
}

function renderNode(node: TiptapNode, key: string): ReactNode {
  if (!node || typeof node !== "object") {
    return null;
  }

  if (node.type === "text") {
    return renderTextNode(node, key);
  }

  const children = renderChildren(node.content, key);
  const attrs = node.attrs ?? {};

  switch (node.type) {
    case "doc":
      return <div key={key}>{children}</div>;
    case "paragraph":
      return (
        <p
          key={key}
          style={textAlignStyle(attrs.textAlign)}
          className="my-2 text-[15px] leading-7 text-ink"
        >
          {children.length > 0 ? children : "\u00a0"}
        </p>
      );
    case "heading": {
      const level = typeof attrs.level === "number" ? attrs.level : 2;
      const style = textAlignStyle(attrs.textAlign);
      if (level <= 2) {
        return (
          <h3
            key={key}
            style={style}
            className="pt-3 font-serif text-2xl font-semibold tracking-tight text-ink"
          >
            {children}
          </h3>
        );
      }
      if (level === 3) {
        return (
          <h4
            key={key}
            style={style}
            className="pt-2 font-serif text-xl font-semibold tracking-tight text-ink"
          >
            {children}
          </h4>
        );
      }
      return (
        <h5
          key={key}
          style={style}
          className="pt-1 font-serif text-lg font-semibold tracking-tight text-ink"
        >
          {children}
        </h5>
      );
    }
    case "bulletList":
      return (
        <ul
          key={key}
          className="my-2 list-disc space-y-1.5 pl-6 text-[15px] leading-7 text-ink"
        >
          {children}
        </ul>
      );
    case "orderedList":
      return (
        <ol
          key={key}
          className="my-2 list-decimal space-y-1.5 pl-6 text-[15px] leading-7 text-ink"
        >
          {children}
        </ol>
      );
    case "listItem":
      return <li key={key}>{children}</li>;
    case "blockquote":
      return (
        <blockquote
          key={key}
          className="my-3 rounded-r-xl border-l-4 border-lime bg-sand px-4 py-3 text-[15px] leading-7 text-ink"
        >
          {children}
        </blockquote>
      );
    case "codeBlock": {
      const codeText = collectText(node);
      const language =
        typeof attrs.language === "string" ? attrs.language : "";
      return (
        <div
          key={key}
          className="my-4 overflow-hidden rounded-xl border border-ink bg-olive"
        >
          {language ? (
            <div className="border-b border-[#2f3e2f] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#b8c4b4]">
              {language}
            </div>
          ) : null}
          <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-surface">
            <code>{codeText}</code>
          </pre>
        </div>
      );
    }
    case "horizontalRule":
      return <hr key={key} className="my-5 border-subtle" />;
    case "hardBreak":
      return <br key={key} />;
    case "callout": {
      const variant = getCalloutVariant(attrs.variant);
      const config = CALLOUT_STYLES[variant];
      const Icon = config.icon;
      return (
        <aside
          key={key}
          className={cn(
            "my-5 rounded-2xl border-[1.5px] p-4 shadow-[3px_3px_0_#182218] sm:p-5",
            config.wrapper,
          )}
        >
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
            <Icon aria-hidden="true" className="h-4 w-4" />
            Catatan · {config.label}
          </p>
          <div className="mt-2 space-y-1.5 text-sm leading-6 text-ink [&_p]:my-0 [&_p+p]:mt-2">
            {children}
          </div>
        </aside>
      );
    }
    case "articleImage": {
      const rawSrc = typeof attrs.src === "string" ? attrs.src : "";
      const safePath = normalizeArticleMediaPath(rawSrc);
      const url =
        safePath && articleMediaKindForPath(safePath) === "IMAGE"
          ? buildFileUrl(safePath)
          : null;
      if (!url) {
        return null;
      }
      const size = getArticleSize(attrs.size);
      const align = getArticleAlign(attrs.align);
      const caption =
        typeof attrs.caption === "string" ? attrs.caption : "";
      const alt =
        typeof attrs.alt === "string" && attrs.alt.trim().length > 0
          ? attrs.alt
          : caption || "Foto artikel";
      return renderMediaFigure({
        key,
        size,
        align,
        caption,
        children: (
          <div className="overflow-hidden rounded-xl border border-ink bg-cream">
            <Image
              src={url}
              alt={alt}
              width={1200}
              height={675}
              unoptimized
              className="h-auto w-full object-cover"
            />
          </div>
        ),
      });
    }
    case "image": {
      const rawSrc = typeof attrs.src === "string" ? attrs.src : "";
      const safePath = normalizeArticleMediaPath(rawSrc);
      const url =
        safePath && articleMediaKindForPath(safePath) === "IMAGE"
          ? buildFileUrl(safePath)
          : null;
      if (!url) {
        return null;
      }
      const alt =
        typeof attrs.alt === "string" && attrs.alt.length > 0
          ? attrs.alt
          : "Gambar artikel";
      return (
        <Image
          key={key}
          src={url}
          alt={alt}
          width={1200}
          height={630}
          unoptimized
          className="my-4 h-auto w-full rounded-xl border border-subtle object-cover"
        />
      );
    }
    case "articleVideo": {
      const source = attrs.source === "LOCAL" ? "LOCAL" : "YOUTUBE";
      const rawUrl = typeof attrs.url === "string" ? attrs.url : "";
      const size = getArticleSize(attrs.size);
      const align = getArticleAlign(attrs.align);
      const caption =
        typeof attrs.caption === "string" ? attrs.caption : "";
      if (source === "YOUTUBE") {
        const embedUrl = extractYouTubeEmbedUrl(rawUrl);
        if (!embedUrl) {
          return (
            <div
              key={key}
              className="my-4 rounded-xl border border-subtle bg-cream p-4 text-sm text-muted"
            >
              Tautan video YouTube pada artikel ini tidak valid.
            </div>
          );
        }
        return renderMediaFigure({
          key,
          size,
          align,
          caption,
          children: (
            <div className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-olive shadow-[3px_3px_0_#182218]">
              <div className="aspect-video w-full bg-black">
                <iframe
                  src={embedUrl}
                  title={caption || "Video YouTube artikel"}
                  width={960}
                  height={540}
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="h-full w-full border-0"
                />
              </div>
            </div>
          ),
        });
      }
      const safeLocalPath = normalizeArticleMediaPath(rawUrl);
      const localUrl =
        safeLocalPath && articleMediaKindForPath(safeLocalPath) === "VIDEO"
          ? buildFileUrl(safeLocalPath)
          : null;
      if (!localUrl) {
        return (
          <div
            key={key}
            className="my-4 rounded-xl border border-subtle bg-cream p-4 text-sm text-muted"
          >
            Berkas video pada artikel ini belum tersedia.
          </div>
        );
      }
      return renderMediaFigure({
        key,
        size,
        align,
        caption,
        children: (
          <div className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-olive shadow-[3px_3px_0_#182218]">
            <ArticleVideoPlayer
              src={localUrl}
              title={caption || "Video artikel"}
            />
          </div>
        ),
      });
    }
    case "articleSlide": {
      const rawPdfPath =
        typeof attrs.pdfPath === "string" ? attrs.pdfPath : "";
      const safePdfPath = normalizeArticleMediaPath(rawPdfPath);
      const pdfPath =
        safePdfPath && articleMediaKindForPath(safePdfPath) === "SLIDE"
          ? safePdfPath
          : "";
      if (!pdfPath) {
        return (
          <div
            key={key}
            className="my-4 rounded-xl border border-subtle bg-cream p-4 text-sm text-muted"
          >
            Berkas slide pada artikel ini belum tersedia.
          </div>
        );
      }
      const rawOriginalPath =
        typeof attrs.originalPath === "string" ? attrs.originalPath : "";
      const safeOriginalPath = normalizeArticleMediaPath(rawOriginalPath);
      const originalPath =
        safeOriginalPath && articleMediaKindForPath(safeOriginalPath) === "SLIDE"
          ? safeOriginalPath
          : pdfPath;
      const size = getArticleSize(attrs.size);
      const align = getArticleAlign(attrs.align);
      const allowDownload = attrs.allowDownload !== false;
      return (
        <div
          key={key}
          className={cn("w-full", SIZE_CLASSES[size], ALIGN_CLASSES[align])}
        >
          <ArticleSlideEmbed
            pdfPath={pdfPath}
            originalPath={originalPath}
            fileName={
              typeof attrs.fileName === "string" ? attrs.fileName : "Slide"
            }
            pageCount={
              typeof attrs.pageCount === "number" ? attrs.pageCount : null
            }
            fileSizeBytes={
              typeof attrs.fileSizeBytes === "number"
                ? attrs.fileSizeBytes
                : null
            }
            allowDownload={allowDownload}
            caption={
              typeof attrs.caption === "string" ? attrs.caption : undefined
            }
          />
        </div>
      );
    }
    default:
      if (children.length > 0) {
        return <div key={key}>{children}</div>;
      }
      return null;
  }
}

export function ArticleDocument({ content }: ArticleDocumentProps) {
  if (typeof content === "string" && content.trim().length > 0) {
    return (
      <p className="whitespace-pre-line text-[15px] leading-7 text-ink">
        {content}
      </p>
    );
  }

  if (!isTiptapNode(content)) {
    return null;
  }

  if (Array.isArray(content.content)) {
    return (
      <div className="space-y-1">
        {content.content.map((node, index) =>
          renderNode(node, `article-${index}`),
        )}
      </div>
    );
  }

  return <div className="space-y-1">{renderNode(content, "article-root")}</div>;
}
