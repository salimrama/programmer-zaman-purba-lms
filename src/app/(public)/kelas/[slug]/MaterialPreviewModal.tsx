"use client";

import { Fragment, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Modal } from "@/components/ui";
import {
  buildPublicFileUrl,
  type PreviewMaterialData,
} from "../../_lib/course-detail";
import { getMaterialTypeLabel } from "../../_lib/theme";

interface TiptapMark {
  type?: string;
  attrs?: Record<string, unknown>;
}

interface TiptapNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: TiptapMark[];
  content?: TiptapNode[];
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
  let content: ReactNode = node.text ?? "";
  const marks = Array.isArray(node.marks) ? node.marks : [];

  for (const mark of marks) {
    switch (mark.type) {
      case "bold":
        content = <strong>{content}</strong>;
        break;
      case "italic":
        content = <em>{content}</em>;
        break;
      case "strike":
        content = <s>{content}</s>;
        break;
      case "underline":
        content = <u>{content}</u>;
        break;
      case "code":
        content = (
          <code className="rounded bg-sand px-1 py-0.5 text-xs">{content}</code>
        );
        break;
      case "link": {
        const href =
          typeof mark.attrs?.href === "string" ? mark.attrs.href : undefined;
        content =
          href && isSafeHref(href) ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
            >
              {content}
            </a>
          ) : (
            content
          );
        break;
      }
      default:
        break;
    }
  }

  return <Fragment key={key}>{content}</Fragment>;
}

function renderTiptapNode(node: TiptapNode, key: string): ReactNode {
  if (!node || typeof node !== "object") {
    return null;
  }

  if (node.type === "text") {
    return renderTextNode(node, key);
  }

  const children = Array.isArray(node.content)
    ? node.content.map((child, index) =>
        renderTiptapNode(child, `${key}-${index}`),
      )
    : null;

  switch (node.type) {
    case "doc":
      return <Fragment key={key}>{children}</Fragment>;
    case "paragraph":
      return (
        <p key={key} className="leading-relaxed">
          {children}
        </p>
      );
    case "heading": {
      const level = typeof node.attrs?.level === "number" ? node.attrs.level : 2;
      if (level <= 2) {
        return (
          <h3
            key={key}
            className="pt-2 font-serif text-xl font-semibold tracking-tight text-ink"
          >
            {children}
          </h3>
        );
      }
      return (
        <h4
          key={key}
          className="pt-1 text-base font-semibold text-ink"
        >
          {children}
        </h4>
      );
    }
    case "bulletList":
      return (
        <ul key={key} className="list-disc space-y-1 pl-5">
          {children}
        </ul>
      );
    case "orderedList":
      return (
        <ol key={key} className="list-decimal space-y-1 pl-5">
          {children}
        </ol>
      );
    case "listItem":
      return <li key={key}>{children}</li>;
    case "blockquote":
      return (
        <blockquote
          key={key}
          className="border-l-2 border-ink pl-3 italic text-muted"
        >
          {children}
        </blockquote>
      );
    case "codeBlock":
      return (
        <pre
          key={key}
          className="overflow-x-auto rounded-xl border border-ink bg-olive p-4 text-xs leading-relaxed text-surface"
        >
          <code>{children}</code>
        </pre>
      );
    case "hardBreak":
      return <br key={key} />;
    case "horizontalRule":
      return <hr key={key} className="border-subtle" />;
    case "image": {
      const src =
        typeof node.attrs?.src === "string"
          ? buildPublicFileUrl(node.attrs.src)
          : null;
      const alt =
        typeof node.attrs?.alt === "string" ? node.attrs.alt : "Gambar artikel";
      return src ? (
        <Image
          key={key}
          src={src}
          alt={alt}
          width={1200}
          height={675}
          unoptimized
          className="aspect-video w-full rounded-xl border border-ink object-cover"
        />
      ) : null;
    }
    default:
      return children ? <Fragment key={key}>{children}</Fragment> : null;
  }
}

function ArticleContent({ content }: { content: unknown }) {
  if (!content || typeof content !== "object") {
    return (
      <p className="text-sm text-muted">
        Konten artikel belum tersedia untuk materi ini.
      </p>
    );
  }
  const document = content as TiptapNode;
  return (
    <div className="space-y-3 text-sm text-ink">
      {renderTiptapNode(document, "article-root")}
    </div>
  );
}

function getYouTubeEmbedUrl(value: string) {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return `https://www.youtube.com/embed/${trimmed}`;
  }
  try {
    const url = new URL(trimmed);
    if (url.hostname === "youtu.be") {
      const id = url.pathname.replace(/^\/+/, "").split("/")[0];
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (
      url.hostname === "youtube.com" ||
      url.hostname === "www.youtube.com" ||
      url.hostname === "m.youtube.com"
    ) {
      const videoId = url.searchParams.get("v");
      if (videoId) {
        return `https://www.youtube.com/embed/${videoId}`;
      }
      const embedMatch = url.pathname.match(/\/embed\/([^/?]+)/);
      if (embedMatch?.[1]) {
        return `https://www.youtube.com/embed/${embedMatch[1]}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function MaterialPreviewBody({ material }: { material: PreviewMaterialData }) {
  if (material.type === "VIDEO") {
    if (material.videoSource === "YOUTUBE") {
      const embedUrl = material.videoPathOrUrl
        ? getYouTubeEmbedUrl(material.videoPathOrUrl)
        : null;
      if (!embedUrl) {
        return (
          <p className="text-sm text-muted">
            Tautan video YouTube untuk materi ini belum valid.
          </p>
        );
      }
      return (
        <div className="aspect-video w-full overflow-hidden rounded-xl border border-ink bg-olive">
          <iframe
            src={embedUrl}
            title={`Video preview: ${material.title}`}
            width={960}
            height={540}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      );
    }

    if (material.videoPathOrUrl) {
      return (
        <video
          key={material.id}
          controls
          preload="metadata"
          width={960}
          height={540}
          className="aspect-video w-full rounded-xl border border-ink bg-olive"
        >
          <source
            src={buildPublicFileUrl(material.videoPathOrUrl)}
            type="video/mp4"
          />
          Browser kamu tidak mendukung pemutar video.
        </video>
      );
    }

    return (
      <p className="text-sm text-muted">
        Berkas video untuk materi ini belum tersedia.
      </p>
    );
  }

  if (material.type === "ARTICLE") {
    return (
      <div className="space-y-4">
        {material.articleImagePath ? (
          <Image
            src={buildPublicFileUrl(material.articleImagePath)}
            alt={`Gambar sampul artikel ${material.title}`}
            width={1200}
            height={630}
            unoptimized
            className="aspect-[1200/630] w-full rounded-xl border border-ink object-cover"
          />
        ) : null}
        {material.articleTags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {material.articleTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-ink bg-cream px-2.5 py-1 text-[11px] font-medium text-ink"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}
        <ArticleContent content={material.articleContent} />
      </div>
    );
  }

  if (material.type === "SLIDE") {
    if (!material.slidePreviewAvailable) {
      return (
        <p className="text-sm text-muted">
          Berkas slide belum tersedia untuk dipreview. Hubungi admin bila kamu
          membutuhkan materi ini.
        </p>
      );
    }
    const previewUrl = `/api/public/preview/slides/${material.id}`;
    return (
      <div className="space-y-3">
        <iframe
          src={previewUrl}
          title={`Preview slide: ${material.title}`}
          width={960}
          height={600}
          className="h-[60vh] min-h-[320px] w-full rounded-xl border border-ink bg-surface"
        />
        <Link
          href={previewUrl}
          target="_blank"
          rel="noreferrer"
          prefetch={false}
          className="inline-flex min-h-11 items-center text-sm font-medium text-ink underline underline-offset-4"
        >
          Buka PDF di tab baru
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-subtle bg-cream p-4 text-sm leading-relaxed text-ink">
      {material.quizQuestionCount > 0
        ? `Kuis evaluasi ini berisi ${material.quizQuestionCount} soal dan dapat dikerjakan setelah kamu memiliki akses kelas.`
        : "Kuis evaluasi dapat dikerjakan setelah kamu memiliki akses kelas."}
    </div>
  );
}

export interface MaterialPreviewModalProps {
  material: PreviewMaterialData | null;
  onClose: () => void;
}

export function MaterialPreviewModal({
  material,
  onClose,
}: MaterialPreviewModalProps) {
  return (
    <Modal
      open={material !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={material?.title ?? "Preview materi"}
      description={
        material
          ? `${getMaterialTypeLabel(material.type)} · Preview gratis`
          : undefined
      }
      className={material?.type === "SLIDE" ? "max-w-4xl" : "max-w-3xl"}
    >
      {material ? <MaterialPreviewBody material={material} /> : null}
    </Modal>
  );
}
