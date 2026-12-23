"use client";

import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { MediaPlayer, MediaProvider } from "@vidstack/react";
import {
  DefaultVideoLayout,
  defaultLayoutIcons,
} from "@vidstack/react/player/layouts/default";
import { buildFileUrl } from "@/components/student/utils";
import { VIDEO_TRANSLATIONS } from "@/components/player/video-config";
import { extractYouTubeEmbedUrl } from "@/lib/article-media/youtube";

export interface VideoPlayerProps {
  title: string;
  chapterLabel: string;
  videoSource: string | null;
  videoPathOrUrl: string | null;
}




export function VideoPlayer({
  title,
  chapterLabel,
  videoSource,
  videoPathOrUrl,
}: VideoPlayerProps) {
  const isYouTube = videoSource === "YOUTUBE";
  const localUrl = !isYouTube ? buildFileUrl(videoPathOrUrl) : null;
  const youTubeEmbedUrl =
    isYouTube && videoPathOrUrl ? extractYouTubeEmbedUrl(videoPathOrUrl) : null;

  return (
    <div className="overflow-hidden rounded-2xl border-[1.5px] border-ink bg-olive shadow-hard">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3 pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-surface/80">
          {chapterLabel}
        </p>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-surface/80">
          VIDEO
        </p>
      </div>

      {isYouTube ? (
        youTubeEmbedUrl ? (
          <div className="aspect-video w-full bg-black">
            <iframe
              src={youTubeEmbedUrl}
              title={title}
              width={960}
              height={540}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className="h-full w-full border-0"
            />
          </div>
        ) : (
          <div className="flex aspect-video w-full items-center justify-center bg-[#0f160f] px-6 text-center text-sm text-surface/80">
            Tautan video YouTube untuk materi ini tidak valid.
          </div>
        )
      ) : localUrl ? (
        <div className="w-full bg-black">
          <MediaPlayer
            title={title}
            src={{ src: localUrl, type: "video/mp4" }}
            playsInline
            className="w-full"
          >
            <MediaProvider />
            <DefaultVideoLayout
              icons={defaultLayoutIcons}
              colorScheme="dark"
              translations={VIDEO_TRANSLATIONS}
            />
          </MediaPlayer>
        </div>
      ) : (
        <div className="flex aspect-video w-full items-center justify-center bg-[#0f160f] px-6 text-center text-sm text-surface/80">
          Berkas video untuk materi ini belum tersedia.
        </div>
      )}
    </div>
  );
}
