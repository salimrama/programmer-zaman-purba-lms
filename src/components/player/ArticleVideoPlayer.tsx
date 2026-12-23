"use client";

import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { MediaPlayer, MediaProvider } from "@vidstack/react";
import {
  DefaultVideoLayout,
  defaultLayoutIcons,
} from "@vidstack/react/player/layouts/default";
import { VIDEO_TRANSLATIONS } from "@/components/player/video-config";

export interface ArticleVideoPlayerProps {
  src: string;
  title: string;
  className?: string;
}

export function ArticleVideoPlayer({
  src,
  title,
  className,
}: ArticleVideoPlayerProps) {
  return (
    <div className={className ?? "w-full bg-black"}>
      <MediaPlayer
        title={title}
        src={{ src, type: "video/mp4" }}
        playsInline
        preload="metadata"
        className="aspect-video w-full"
      >
        <MediaProvider />
        <DefaultVideoLayout
          icons={defaultLayoutIcons}
          colorScheme="dark"
          translations={VIDEO_TRANSLATIONS}
        />
      </MediaPlayer>
    </div>
  );
}
