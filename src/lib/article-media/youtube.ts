function normalizeCandidate(rawValue: string) {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return null;
  }

  let candidate = trimmed;
  const srcMatch = trimmed.match(/src=["']([^"']+)["']/i);
  if (srcMatch?.[1]) {
    candidate = srcMatch[1];
  }

  if (candidate.startsWith("//")) {
    candidate = `https:${candidate}`;
  }
  return candidate;
}

function isAllowedYouTubeHost(host: string) {
  const normalized = host.replace(/^www\./i, "").toLowerCase();
  return (
    normalized === "youtu.be" ||
    normalized === "youtube.com" ||
    normalized === "m.youtube.com" ||
    normalized === "youtube-nocookie.com"
  );
}

function buildEmbedUrl(videoId: string) {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;
}

export function extractYouTubeEmbedUrl(rawValue: string): string | null {
  const candidate = normalizeCandidate(rawValue);
  if (!candidate) {
    return null;
  }

  if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) {
    return buildEmbedUrl(candidate);
  }

  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    if (!isAllowedYouTubeHost(url.hostname)) {
      return null;
    }

    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    let videoId = "";

    if (host === "youtu.be") {
      videoId = url.pathname.split("/").filter(Boolean)[0] ?? "";
    } else if (url.pathname === "/watch") {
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

    if (!videoId && url.searchParams.get("v")) {
      videoId = url.searchParams.get("v") ?? "";
    }

    if (!/^[A-Za-z0-9_-]{6,}$/.test(videoId)) {
      return null;
    }

    return buildEmbedUrl(videoId);
  } catch {
    return null;
  }
}
