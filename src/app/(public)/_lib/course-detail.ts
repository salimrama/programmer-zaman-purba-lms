export interface PreviewMaterialData {
  id: string;
  title: string;
  type: "VIDEO" | "ARTICLE" | "QUIZ" | "SLIDE";
  isFreePreview: boolean;
  durationSeconds: number | null;
  videoSource: "LOCAL" | "YOUTUBE" | null;
  videoPathOrUrl: string | null;
  articleContent: unknown | null;
  articleImagePath: string | null;
  articleTags: string[];
  slidePreviewAvailable: boolean;
  quizQuestionCount: number;
}

export interface CurriculumChapterData {
  id: string;
  title: string;
  order: number;
  materials: PreviewMaterialData[];
}

export function buildPublicFileUrl(path: string) {
  const trimmed = path.trim();
  if (!trimmed) {
    return "";
  }
  if (trimmed.startsWith("/api/files/")) {
    return trimmed;
  }
  const normalized = trimmed.replace(/^\/+/, "");
  return `/api/files/${normalized}`;
}
