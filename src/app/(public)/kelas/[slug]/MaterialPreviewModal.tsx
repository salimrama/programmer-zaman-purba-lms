"use client";

import Image from "next/image";
import Link from "next/link";
import { Modal } from "@/components/ui";
import { ArticleDocument } from "@/components/player/ArticleDocument";
import {
  buildPublicFileUrl,
  type PreviewMaterialData,
} from "../../_lib/course-detail";
import { getMaterialTypeLabel } from "../../_lib/theme";
import { extractYouTubeEmbedUrl } from "@/lib/article-media/youtube";

function MaterialPreviewBody({ material }: { material: PreviewMaterialData }) {
  if (material.type === "VIDEO") {
    if (material.videoSource === "YOUTUBE") {
      const embedUrl = material.videoPathOrUrl
        ? extractYouTubeEmbedUrl(material.videoPathOrUrl)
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
            loading="lazy"
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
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
        {material.articleContent ? (
          <ArticleDocument content={material.articleContent} />
        ) : (
          <p className="text-sm text-muted">
            Konten artikel belum tersedia untuk materi ini.
          </p>
        )}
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
