import type { ReactNode } from "react";
import Image from "next/image";
import {
  buildFileUrl,
  formatDurationText,
  parseStringArray,
} from "@/components/student/utils";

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

export interface ArticleViewerProps {
  title: string;
  content: unknown;
  imagePath: string | null;
  tags: unknown;
  durationSeconds: number | null;
}

function isTiptapNode(value: unknown): value is TiptapNode {
  return typeof value === "object" && value !== null;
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

function renderNode(node: TiptapNode, key: string): ReactNode {
  if (!node || typeof node !== "object") {
    return null;
  }

  if (node.type === "text") {
    return renderTextNode(node, key);
  }

  const children = renderChildren(node.content, key);

  switch (node.type) {
    case "doc":
      return <div key={key}>{children}</div>;
    case "paragraph":
      return (
        <p key={key} className="text-[15px] leading-7 text-ink">
          {children.length > 0 ? children : "\u00a0"}
        </p>
      );
    case "heading": {
      const level =
        typeof node.attrs?.level === "number" ? node.attrs.level : 2;
      if (level <= 2) {
        return (
          <h3
            key={key}
            className="pt-2 font-serif text-2xl font-semibold tracking-tight text-ink"
          >
            {children}
          </h3>
        );
      }
      if (level === 3) {
        return (
          <h4
            key={key}
            className="pt-1 font-serif text-xl font-semibold tracking-tight text-ink"
          >
            {children}
          </h4>
        );
      }
      return (
        <h5
          key={key}
          className="pt-1 font-serif text-lg font-semibold tracking-tight text-ink"
        >
          {children}
        </h5>
      );
    }
    case "bulletList":
      return (
        <ul key={key} className="list-disc space-y-1.5 pl-6 text-[15px] leading-7 text-ink">
          {children}
        </ul>
      );
    case "orderedList":
      return (
        <ol key={key} className="list-decimal space-y-1.5 pl-6 text-[15px] leading-7 text-ink">
          {children}
        </ol>
      );
    case "listItem":
      return <li key={key}>{children}</li>;
    case "blockquote":
      return (
        <blockquote
          key={key}
          className="rounded-r-xl border-l-4 border-lime bg-sand px-4 py-3 text-[15px] leading-7 text-ink"
        >
          {children}
        </blockquote>
      );
    case "codeBlock": {
      const codeText = collectText(node);
      const language =
        typeof node.attrs?.language === "string" ? node.attrs.language : "";
      return (
        <div key={key} className="overflow-hidden rounded-xl border border-ink bg-olive">
          {language && (
            <div className="border-b border-[#2f3e2f] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#b8c4b4]">
              {language}
            </div>
          )}
          <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-surface">
            <code>{codeText}</code>
          </pre>
        </div>
      );
    }
    case "horizontalRule":
      return <hr key={key} className="border-subtle" />;
    case "hardBreak":
      return <br key={key} />;
    case "image": {
      const rawSrc = typeof node.attrs?.src === "string" ? node.attrs.src : "";
      const url = buildFileUrl(rawSrc);
      if (!url) {
        return null;
      }
      const width =
        typeof node.attrs?.width === "number" && node.attrs.width > 0
          ? Math.round(node.attrs.width)
          : 1200;
      const height =
        typeof node.attrs?.height === "number" && node.attrs.height > 0
          ? Math.round(node.attrs.height)
          : 630;
      const alt =
        typeof node.attrs?.alt === "string" && node.attrs.alt.length > 0
          ? node.attrs.alt
          : "Gambar artikel";
      return (
        <Image
          key={key}
          src={url}
          alt={alt}
          width={width}
          height={height}
          unoptimized
          className="h-auto w-full rounded-xl border border-subtle object-cover"
        />
      );
    }
    default:
      if (children.length > 0) {
        return <div key={key}>{children}</div>;
      }
      return null;
  }
}

function renderArticleContent(content: unknown): ReactNode {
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

  const doc = content as TiptapNode;
  if (Array.isArray(doc.content)) {
    return doc.content.map((node, index) =>
      renderNode(node, `article-${index}`),
    );
  }

  return renderNode(doc, "article-root");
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
  const renderedContent = renderArticleContent(content);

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

        <div className="mt-6 space-y-4">
          {renderedContent ? (
            renderedContent
          ) : (
            <p className="rounded-xl border border-subtle bg-cream p-4 text-sm text-muted">
              Konten artikel ini belum tersedia.
            </p>
          )}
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
