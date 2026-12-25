import path from "node:path";
import { Prisma } from "@/generated/prisma/client";
import type {
  MaterialType,
  VideoSource,
} from "@/generated/prisma/enums";
import { AdminActionError, firstZodMessage } from "@/app/admin/_lib/api";
import {
  materialBaseSchema,
  quizQuestionSchema,
} from "@/app/admin/_lib/validation";
import {
  ARTICLE_MEDIA_MAX_SIZES,
  createStorageFileName,
  deleteStorageFile,
  saveUploadedFile,
  validateFileUpload,
  writeStorageFile,
} from "@/lib/storage";
import {
  convertOfficeBufferToPdf,
  countPdfPages,
} from "@/lib/slide-converter/libreoffice";
import {
  addCoverReference,
  verifyArticleMediaReferences,
} from "@/app/admin/_lib/article-media";
import {
  articleDocumentHasContent,
  collectArticleMediaPaths,
  collectArticleMediaReferences,
  type ArticleMediaReference,
} from "@/lib/article-media/document";
import { z } from "zod";

export interface ExistingMaterialRecord {
  id: string;
  type: MaterialType;
  videoSource: VideoSource | null;
  videoPathOrUrl: string | null;
  articleContent?: unknown;
  articleImagePath: string | null;
  articleMediaPaths?: string[];
  slideOriginalPath: string | null;
  slidePdfPath: string | null;
  slidePageCount: number | null;
  slideFileSizeBytes: number | null;
}

export interface MaterialQuizItem {
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string | null;
  order: number;
}

export interface MaterialPayload {
  title: string;
  type: MaterialType;
  order: number;
  isFreePreview: boolean;
  durationSeconds: number | null;
  videoSource: VideoSource | null;
  videoPathOrUrl: string | null;
  articleContent: Prisma.InputJsonValue | typeof Prisma.DbNull;
  articleImagePath: string | null;
  articleTags: Prisma.InputJsonValue | typeof Prisma.DbNull;
  slideOriginalPath: string | null;
  slidePdfPath: string | null;
  slidePageCount: number | null;
  slideFileSizeBytes: number | null;
}

export interface PreparedMaterial {
  payload: MaterialPayload;
  questions: MaterialQuizItem[];
  articleMediaReferences: ArticleMediaReference[];
  oldFilesToDelete: string[];
  createdFiles: string[];
}

function stringField(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function uploadedFile(formData: FormData, key: string) {
  const value = formData.get(key);
  if (
    typeof File !== "undefined" &&
    value instanceof File &&
    value.size > 0
  ) {
    return value;
  }
  return null;
}

function collectExistingFiles(existing?: ExistingMaterialRecord) {
  if (!existing) {
    return [] as string[];
  }
  const files: string[] = [];
  if (existing.videoPathOrUrl?.startsWith("videos/")) {
    files.push(existing.videoPathOrUrl);
  }
  if (existing.articleImagePath) {
    files.push(existing.articleImagePath);
  }
  for (const filePath of collectArticleMediaPaths(existing.articleContent)) {
    files.push(filePath);
  }
  if (existing.articleMediaPaths) {
    files.push(...existing.articleMediaPaths);
  }
  if (existing.slideOriginalPath) {
    files.push(existing.slideOriginalPath);
  }
  if (existing.slidePdfPath) {
    files.push(existing.slidePdfPath);
  }
  return Array.from(new Set(files));
}

export async function cleanupStorageFiles(paths: string[]) {
  await Promise.all(
    Array.from(new Set(paths))
      .filter(Boolean)
      .map(async (filePath) => {
        try {
          await deleteStorageFile(filePath);
        } catch (error) {
          console.error(
            `[material-service] Gagal menghapus berkas materi ${filePath}:`,
            error,
          );
        }
      }),
  );
}

export async function prepareMaterialPayload(
  formData: FormData,
  existing?: ExistingMaterialRecord,
): Promise<PreparedMaterial> {
  const createdFiles: string[] = [];

  try {
    const rawDuration = stringField(formData, "durationSeconds");
    const baseParsed = materialBaseSchema.safeParse({
      title: stringField(formData, "title"),
      type: stringField(formData, "type"),
      order: stringField(formData, "order"),
      isFreePreview: formData.get("isFreePreview") === "true",
      durationSeconds: rawDuration === "" ? null : rawDuration,
    });

    if (!baseParsed.success) {
      throw new AdminActionError(firstZodMessage(baseParsed.error), 400);
    }

    const base = baseParsed.data;
    const newFiles = new Set<string>();

    const payload: MaterialPayload = {
      title: base.title,
      type: base.type,
      order: base.order,
      isFreePreview: base.isFreePreview,
      durationSeconds: base.durationSeconds ?? null,
      videoSource: null,
      videoPathOrUrl: null,
      articleContent: Prisma.DbNull,
      articleImagePath: null,
      articleTags: Prisma.DbNull,
      slideOriginalPath: null,
      slidePdfPath: null,
      slidePageCount: null,
      slideFileSizeBytes: null,
    };

    let questions: MaterialQuizItem[] = [];
    let articleMediaReferences: ArticleMediaReference[] = [];

    if (base.type === "VIDEO") {
      const source = stringField(formData, "videoSource");
      if (source !== "LOCAL" && source !== "YOUTUBE") {
        throw new AdminActionError("Pilih sumber video lokal atau YouTube", 400);
      }
      payload.videoSource = source;
      if (source === "YOUTUBE") {
        const videoUrl = stringField(formData, "videoUrl");
        if (!videoUrl) {
          throw new AdminActionError(
            "Isi URL atau ID YouTube untuk materi video",
            400,
          );
        }
        if (videoUrl.length > 500) {
          throw new AdminActionError("URL YouTube terlalu panjang", 400);
        }
        payload.videoPathOrUrl = videoUrl;
      } else {
        const videoFile = uploadedFile(formData, "videoFile");
        const removeExisting = formData.get("removeVideoFile") === "true";
        if (videoFile) {
          const buffer = Buffer.from(await videoFile.arrayBuffer());
          const validation = validateFileUpload(
            "videos",
            videoFile.name,
            buffer.byteLength,
          );
          if (!validation.valid) {
            throw new AdminActionError(validation.error, 400);
          }
          const savedPath = await saveUploadedFile(
            "videos",
            videoFile.name,
            buffer,
          );
          createdFiles.push(savedPath);
          payload.videoPathOrUrl = savedPath;
          newFiles.add(savedPath);
        } else if (
          existing &&
          existing.type === "VIDEO" &&
          existing.videoSource === "LOCAL" &&
          existing.videoPathOrUrl &&
          !removeExisting
        ) {
          payload.videoPathOrUrl = existing.videoPathOrUrl;
          newFiles.add(existing.videoPathOrUrl);
        } else {
          throw new AdminActionError(
            "Pilih file video .mp4 yang akan diunggah",
            400,
          );
        }
      }
    } else {
      payload.durationSeconds =
        base.type === "ARTICLE" ? base.durationSeconds ?? null : null;
    }

    if (base.type === "ARTICLE") {
      const contentRaw = stringField(formData, "articleContent");
      let parsedContent: unknown;
      try {
        parsedContent = JSON.parse(contentRaw);
      } catch {
        throw new AdminActionError("Isi artikel tidak valid", 400);
      }
      if (
        !parsedContent ||
        typeof parsedContent !== "object" ||
        Array.isArray(parsedContent)
      ) {
        throw new AdminActionError("Isi artikel wajib diisi", 400);
      }
      const record = parsedContent as Record<string, unknown>;
      if (
        !Array.isArray(record.content) ||
        record.content.length === 0 ||
        !articleDocumentHasContent(parsedContent)
      ) {
        throw new AdminActionError("Isi artikel wajib diisi", 400);
      }
      const contentReferences = collectArticleMediaReferences(parsedContent);
      await verifyArticleMediaReferences(contentReferences);
      payload.articleContent = parsedContent as Prisma.InputJsonValue;

      const tagsRaw = stringField(formData, "articleTags");
      let parsedTags: string[] = [];
      if (tagsRaw) {
        try {
          const tagsParsed = z.array(z.string()).safeParse(JSON.parse(tagsRaw));
          if (!tagsParsed.success) {
            throw new Error("invalid");
          }
          parsedTags = tagsParsed.data
            .map((tag) => tag.trim())
            .filter(Boolean)
            .slice(0, 12);
        } catch {
          throw new AdminActionError("Format tag artikel tidak valid", 400);
        }
      }
      payload.articleTags = parsedTags as Prisma.InputJsonValue;

      const imageFile = uploadedFile(formData, "articleImageFile");
      if (imageFile) {
        const buffer = Buffer.from(await imageFile.arrayBuffer());
        const validation = validateFileUpload(
          "articles",
          imageFile.name,
          buffer.byteLength,
          buffer,
          { maxSizeBytes: ARTICLE_MEDIA_MAX_SIZES.image },
        );
        if (!validation.valid) {
          throw new AdminActionError(validation.error, 400);
        }
        const savedPath = await saveUploadedFile(
          "articles",
          imageFile.name,
          buffer,
          { maxSizeBytes: ARTICLE_MEDIA_MAX_SIZES.image },
        );
        createdFiles.push(savedPath);
        payload.articleImagePath = savedPath;
        newFiles.add(savedPath);
      } else if (
        existing &&
        existing.type === "ARTICLE" &&
        existing.articleImagePath
      ) {
        payload.articleImagePath = existing.articleImagePath;
        newFiles.add(existing.articleImagePath);
      }

      articleMediaReferences = addCoverReference(
        contentReferences,
        payload.articleImagePath,
      );
      await verifyArticleMediaReferences(articleMediaReferences);
      for (const reference of articleMediaReferences) {
        newFiles.add(reference.path);
      }
    }

    if (base.type === "QUIZ") {
      const questionsRaw = stringField(formData, "quizQuestions");
      let rawQuestions: unknown;
      try {
        rawQuestions = JSON.parse(questionsRaw);
      } catch {
        throw new AdminActionError("Data soal kuis tidak valid", 400);
      }
      const parsedQuestions = z
        .array(quizQuestionSchema)
        .min(1, "Tambahkan minimal satu soal kuis")
        .safeParse(rawQuestions);
      if (!parsedQuestions.success) {
        throw new AdminActionError(
          firstZodMessage(parsedQuestions.error),
          400,
        );
      }
      questions = parsedQuestions.data.map((question, index) => ({
        questionText: question.questionText,
        options: question.options,
        correctIndex: question.correctIndex,
        explanation: question.explanation?.trim()
          ? question.explanation.trim()
          : null,
        order: index + 1,
      }));
    }

    if (base.type === "SLIDE") {
      const slideFile = uploadedFile(formData, "slideFile");
      if (slideFile) {
        const buffer = Buffer.from(await slideFile.arrayBuffer());
        const validation = validateFileUpload(
          "slides",
          slideFile.name,
          buffer.byteLength,
        );
        if (!validation.valid) {
          throw new AdminActionError(validation.error, 400);
        }
        const extension = path
          .extname(slideFile.name)
          .toLowerCase()
          .replace(".", "");
        const originalPath = await saveUploadedFile(
          "slides",
          slideFile.name,
          buffer,
        );
        createdFiles.push(originalPath);

        let pdfBuffer: Buffer;
        let pdfPath: string;
        if (extension === "pdf") {
          pdfBuffer = buffer;
          pdfPath = originalPath;
        } else {
          try {
            pdfBuffer = await convertOfficeBufferToPdf(buffer, extension);
          } catch (error) {
            const message =
              error instanceof Error
                ? error.message
                : "Konversi slide gagal diproses";
            throw new AdminActionError(
              message,
              message.includes("tidak tersedia") ? 500 : 400,
            );
          }
          const pdfFileName = createStorageFileName(
            slideFile.name.replace(/\.[^.]+$/, ".pdf"),
          );
          pdfPath = await writeStorageFile(`slides/${pdfFileName}`, pdfBuffer);
          createdFiles.push(pdfPath);
        }

        let pageCount: number;
        try {
          pageCount = await countPdfPages(pdfBuffer);
        } catch (error) {
          throw new AdminActionError(
            error instanceof Error
              ? error.message
              : "Jumlah halaman slide tidak dapat dihitung",
            400,
          );
        }

        payload.slideOriginalPath = originalPath;
        payload.slidePdfPath = pdfPath;
        payload.slidePageCount = pageCount;
        payload.slideFileSizeBytes = buffer.byteLength;
        newFiles.add(originalPath);
        newFiles.add(pdfPath);
      } else if (
        existing &&
        existing.type === "SLIDE" &&
        existing.slideOriginalPath &&
        existing.slidePdfPath &&
        existing.slidePageCount !== null
      ) {
        payload.slideOriginalPath = existing.slideOriginalPath;
        payload.slidePdfPath = existing.slidePdfPath;
        payload.slidePageCount = existing.slidePageCount;
        payload.slideFileSizeBytes = existing.slideFileSizeBytes;
        newFiles.add(existing.slideOriginalPath);
        newFiles.add(existing.slidePdfPath);
      } else {
        throw new AdminActionError(
          "Pilih file slide .pdf, .ppt, atau .pptx",
          400,
        );
      }
    }

    const existingFiles = collectExistingFiles(existing);
    const oldFilesToDelete = existingFiles.filter(
      (filePath) => !newFiles.has(filePath),
    );

    return {
      payload,
      questions,
      articleMediaReferences,
      oldFilesToDelete,
      createdFiles,
    };
  } catch (error) {
    await cleanupStorageFiles(createdFiles);
    if (error instanceof AdminActionError) {
      throw error;
    }
    console.error("Gagal memproses materi:", error);
    throw new AdminActionError(
      "Gagal memproses materi karena gangguan penyimpanan atau server. Coba lagi beberapa saat.",
      500,
    );
  }
}
