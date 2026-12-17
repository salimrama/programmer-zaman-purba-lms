"use client";

import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import { MediaPlayer, MediaProvider } from "@vidstack/react";
import {
  DefaultVideoLayout,
  defaultLayoutIcons,
  type DefaultLayoutTranslations,
} from "@vidstack/react/player/layouts/default";
import { buildFileUrl } from "@/components/student/utils";

export interface VideoPlayerProps {
  title: string;
  chapterLabel: string;
  videoSource: string | null;
  videoPathOrUrl: string | null;
}

const TRANSLATIONS: Partial<DefaultLayoutTranslations> = {
  Announcements: "Pengumuman",
  Accessibility: "Aksesibilitas",
  Audio: "Audio",
  Auto: "Otomatis",
  Boost: "Penguatan",
  Captions: "Teks",
  "Caption Styles": "Gaya teks",
  "Captions look like this": "Teks terlihat seperti ini",
  Chapters: "Bab",
  "Closed-Captions Off": "Teks mati",
  "Closed-Captions On": "Teks nyala",
  Connected: "Terhubung",
  Continue: "Lanjutkan",
  Connecting: "Menghubungkan",
  Default: "Bawaan",
  Disabled: "Nonaktif",
  Disconnected: "Terputus",
  "Display Background": "Latar tampilan",
  Download: "Unduh",
  "Enter Fullscreen": "Masuk layar penuh",
  "Enter PiP": "Mode gambar dalam gambar",
  "Exit Fullscreen": "Keluar layar penuh",
  "Exit PiP": "Keluar mode gambar dalam gambar",
  Font: "Font",
  Family: "Keluarga",
  Fullscreen: "Layar penuh",
  "Keyboard Animations": "Animasi keyboard",
  LIVE: "LANGSUNG",
  Loop: "Ulang",
  Mute: "Bisukan",
  Normal: "Normal",
  Off: "Mati",
  Pause: "Jeda",
  Play: "Putar",
  Playback: "Pemutaran",
  PiP: "Gambar dalam gambar",
  Quality: "Kualitas",
  Replay: "Putar ulang",
  Reset: "Atur ulang",
  "Seek Backward": "Mundur",
  "Seek Forward": "Maju",
  Seek: "Geser",
  Settings: "Pengaturan",
  "Skip To Live": "Ke siaran langsung",
  Speed: "Kecepatan",
  Size: "Ukuran",
  Color: "Warna",
  Opacity: "Opasitas",
  Shadow: "Bayangan",
  Text: "Teks",
  "Text Background": "Latar teks",
  Track: "Trek",
  Unmute: "Nyalakan suara",
  Volume: "Volume",
};

function extractYouTubeEmbedSrc(rawValue: string): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return null;
  }

  let candidate = trimmed;
  const srcMatch = trimmed.match(/src=["']([^"']+)["']/i);
  if (srcMatch && srcMatch[1]) {
    candidate = srcMatch[1];
  }

  const normalized = candidate.startsWith("//")
    ? `https:${candidate}`
    : candidate;

  try {
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    let videoId = "";

    if (host === "youtu.be") {
      videoId = url.pathname.split("/").filter(Boolean)[0] ?? "";
    } else if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      if (url.pathname === "/watch") {
        videoId = url.searchParams.get("v") ?? "";
      } else {
        const segments = url.pathname.split("/").filter(Boolean);
        if (
          segments[0] === "embed" ||
          segments[0] === "shorts" ||
          segments[0] === "live"
        ) {
          videoId = segments[1] ?? "";
        }
      }
    }

    if (videoId && /^[A-Za-z0-9_-]{6,}$/.test(videoId)) {
      return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
    }

    if (
      (host === "youtube.com" ||
        host === "m.youtube.com" ||
        host === "youtube-nocookie.com") &&
      url.pathname.startsWith("/embed/")
    ) {
      return normalized;
    }
  } catch {
    if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
      return `https://www.youtube-nocookie.com/embed/${trimmed}?rel=0`;
    }
    return null;
  }

  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return `https://www.youtube-nocookie.com/embed/${trimmed}?rel=0`;
  }

  return null;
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
    isYouTube && videoPathOrUrl ? extractYouTubeEmbedSrc(videoPathOrUrl) : null;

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
              translations={TRANSLATIONS}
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
