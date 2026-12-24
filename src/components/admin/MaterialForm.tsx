"use client";

import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Input,
  Select,
  Switch,
  Textarea,
  buttonVariants,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
  QUIZ_PASSING_GRADE_PERCENT,
} from "@/lib/learning-rules";
import {
  MATERIAL_TYPE_OPTIONS,
  VIDEO_SOURCE_OPTIONS,
} from "@/app/admin/_lib/constants";
import {
  baseFileName,
  formatBytes,
  storageFileUrl,
} from "@/app/admin/_lib/client-utils";
import { ArticleCanvasEditor } from "@/components/admin/article-editor/ArticleCanvasEditor";

export interface MaterialChapterOption {
  id: string;
  title: string;
}

export interface MaterialQuizInitial {
  id?: string;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface MaterialInitial {
  id: string;
  chapterId: string;
  title: string;
  type: "VIDEO" | "ARTICLE" | "QUIZ" | "SLIDE";
  order: number;
  isFreePreview: boolean;
  durationSeconds: number | null;
  videoSource: "LOCAL" | "YOUTUBE" | null;
  videoPathOrUrl: string | null;
  articleContent: unknown;
  articleImagePath: string | null;
  articleTags: string[];
  slideOriginalPath: string | null;
  slidePdfPath: string | null;
  slidePageCount: number | null;
  slideFileSizeBytes: number | null;
  quizQuestions: MaterialQuizInitial[];
}

export interface MaterialFormProps {
  mode: "create" | "edit";
  courseId: string;
  chapters: MaterialChapterOption[];
  defaultChapterId?: string;
  initial?: MaterialInitial;
}

interface QuizDraft {
  id?: string;
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

function emptyQuizDraft(): QuizDraft {
  return {
    questionText: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    explanation: "",
  };
}

const EMPTY_ARTICLE_DOC = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
};

function FileInput({
  label,
  hint,
  accept,
  onFileChange,
  fileName,
}: {
  label: string;
  hint?: string;
  accept: string;
  onFileChange: (file: File | null) => void;
  fileName?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted"
      >
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept={accept}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const file = event.target.files?.[0] ?? null;
          onFileChange(file);
        }}
        className="block min-h-11 w-full cursor-pointer rounded-xl border border-subtle bg-surface text-sm text-ink file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:border-r file:border-subtle file:bg-sand file:px-3.5 file:py-2.5 file:text-sm file:font-medium file:text-ink focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      />
      {fileName && (
        <p className="text-xs text-muted">File dipilih: {fileName}</p>
      )}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function MaterialForm({
  mode,
  courseId,
  chapters,
  defaultChapterId,
  initial,
}: MaterialFormProps) {
  const router = useRouter();
  const [chapterId, setChapterId] = useState(
    initial?.chapterId ?? defaultChapterId ?? chapters[0]?.id ?? "",
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [type, setType] = useState<string>(initial?.type ?? "VIDEO");
  const [order, setOrder] = useState(String(initial?.order ?? 1));
  const [isFreePreview, setIsFreePreview] = useState(
    initial?.isFreePreview ?? false,
  );
  const [durationSeconds, setDurationSeconds] = useState(
    initial?.durationSeconds !== null &&
      initial?.durationSeconds !== undefined
      ? String(initial.durationSeconds)
      : "",
  );

  const [videoSource, setVideoSource] = useState<string>(
    initial?.videoSource ?? "LOCAL",
  );
  const [videoUrl, setVideoUrl] = useState(
    initial?.videoSource === "YOUTUBE" ? initial?.videoPathOrUrl ?? "" : "",
  );
  const [videoFile, setVideoFile] = useState<File | null>(null);

  const [articleContent, setArticleContent] = useState(
    initial?.articleContent ?? EMPTY_ARTICLE_DOC,
  );
  const [articleTags, setArticleTags] = useState(
    initial?.articleTags?.join(", ") ?? "",
  );
  const [articleImageFile, setArticleImageFile] = useState<File | null>(null);

  const [questions, setQuestions] = useState<QuizDraft[]>(
    initial?.quizQuestions && initial.quizQuestions.length > 0
      ? initial.quizQuestions.map((question) => ({
          id: question.id,
          questionText: question.questionText,
          options: [
            question.options[0] ?? "",
            question.options[1] ?? "",
            question.options[2] ?? "",
            question.options[3] ?? "",
          ] as [string, string, string, string],
          correctIndex: question.correctIndex,
          explanation: question.explanation ?? "",
        }))
      : [emptyQuizDraft()],
  );

  const [slideFile, setSlideFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedChapterTitle =
    chapters.find((chapter) => chapter.id === initial?.chapterId)?.title ?? "-";

  function updateQuestion(index: number, patch: Partial<QuizDraft>) {
    setQuestions((current) =>
      current.map((question, currentIndex) =>
        currentIndex === index ? { ...question, ...patch } : question,
      ),
    );
  }

  function updateOption(index: number, optionIndex: number, value: string) {
    setQuestions((current) =>
      current.map((question, currentIndex) => {
        if (currentIndex !== index) {
          return question;
        }
        const nextOptions = [...question.options] as [
          string,
          string,
          string,
          string,
        ];
        nextOptions[optionIndex] = value;
        return { ...question, options: nextOptions };
      }),
    );
  }

  function removeQuestion(index: number) {
    setQuestions((current) =>
      current.length <= 1
        ? current
        : current.filter((_, currentIndex) => currentIndex !== index),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    setErrorMessage(null);
    if (!chapterId) {
      const message = "Pilih bab untuk materi ini";
      setErrorMessage(message);
      toast.error(message);
      return;
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.set("title", title.trim());
      formData.set("type", type);
      formData.set("order", order);
      formData.set("isFreePreview", String(isFreePreview));
      if (type === "VIDEO" || type === "ARTICLE") {
        formData.set("durationSeconds", durationSeconds.trim());
      }
      if (type === "VIDEO") {
        formData.set("videoSource", videoSource);
        if (videoSource === "YOUTUBE") {
          formData.set("videoUrl", videoUrl.trim());
        }
        if (videoFile) {
          formData.set("videoFile", videoFile);
        }
      }
      if (type === "ARTICLE") {
        formData.set("articleContent", JSON.stringify(articleContent));
        const tags = articleTags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean);
        formData.set("articleTags", JSON.stringify(tags));
        if (articleImageFile) {
          formData.set("articleImageFile", articleImageFile);
        }
      }
      if (type === "QUIZ") {
        formData.set(
          "quizQuestions",
          JSON.stringify(
            questions.map((question) => ({
              ...(question.id ? { id: question.id } : {}),
              questionText: question.questionText.trim(),
              options: question.options.map((option) => option.trim()),
              correctIndex: question.correctIndex,
              explanation: question.explanation.trim(),
            })),
          ),
        );
      }
      if (type === "SLIDE" && slideFile) {
        formData.set("slideFile", slideFile);
      }

      const endpoint =
        mode === "create"
          ? `/api/admin/chapters/${chapterId}/materials`
          : `/api/admin/materials/${initial?.id}`;
      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PATCH",
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menyimpan materi");
      }
      toast.success(
        mode === "create" ? "Materi ditambahkan" : "Materi diperbarui",
        { description: data?.message },
      );
      router.push(`/admin/kelas/${courseId}/edit`);
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setErrorMessage(message);
      toast.error("Gagal menyimpan materi", { description: message });
    } finally {
      setSaving(false);
    }
  }

  const currentLocalVideo =
    initial?.type === "VIDEO" &&
    initial.videoSource === "LOCAL" &&
    initial.videoPathOrUrl
      ? baseFileName(initial.videoPathOrUrl)
      : "";
  const articleImageUrl = storageFileUrl(initial?.articleImagePath);

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6">
      <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {mode === "create" ? (
            <Select
              label="Bab"
              value={chapterId || undefined}
              onValueChange={setChapterId}
              placeholder="Pilih bab"
              options={chapters.map((chapter) => ({
                value: chapter.id,
                label: chapter.title,
              }))}
            />
          ) : (
            <Input label="Bab" value={selectedChapterTitle} readOnly />
          )}
          <Input
            label="Judul materi"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Contoh: Pengenalan bahasa Go"
            required
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Select
            label="Tipe materi"
            value={type}
            onValueChange={setType}
            disabled={mode === "edit"}
            options={MATERIAL_TYPE_OPTIONS.map((item) => ({ ...item }))}
            hint={
              mode === "edit"
                ? "Tipe materi tidak dapat diubah setelah dibuat."
                : undefined
            }
          />
          <Input
            label="Urutan"
            type="number"
            min={1}
            step={1}
            value={order}
            onChange={(event) => setOrder(event.target.value)}
            required
          />
          {(type === "VIDEO" || type === "ARTICLE") && (
            <Input
              label={
                type === "VIDEO" ? "Durasi (detik)" : "Estimasi baca (detik)"
              }
              type="number"
              min={0}
              step={1}
              value={durationSeconds}
              onChange={(event) => setDurationSeconds(event.target.value)}
              placeholder="Opsional"
            />
          )}
        </div>

        <div className="mt-4">
          <Switch
            checked={isFreePreview}
            onCheckedChange={setIsFreePreview}
            label="Jadikan preview gratis"
            description="Materi ini bisa diakses pengunjung tanpa membeli kelas."
          />
        </div>
      </section>

      {type === "VIDEO" && (
        <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
          <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
            Sumber video
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Select
              label="Sumber video"
              value={videoSource}
              onValueChange={setVideoSource}
              options={VIDEO_SOURCE_OPTIONS.map((item) => ({ ...item }))}
            />
            {videoSource === "YOUTUBE" ? (
              <Input
                label="YouTube ID / URL"
                value={videoUrl}
                onChange={(event) => setVideoUrl(event.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                required
              />
            ) : (
              <div className="space-y-3">
                <FileInput
                  label="File video (.mp4)"
                  accept=".mp4,video/mp4"
                  onFileChange={setVideoFile}
                  fileName={videoFile?.name}
                  hint={
                    currentLocalVideo
                      ? `File saat ini: ${currentLocalVideo}. Unggah file baru untuk mengganti. Maksimal 500 MB.`
                      : "Unggah file .mp4 maksimal 500 MB."
                  }
                />
                {currentLocalVideo && (
                  <a
                    href={storageFileUrl(initial?.videoPathOrUrl) ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center text-xs font-medium text-[#265c2b] underline underline-offset-4"
                  >
                    Buka file video saat ini
                  </a>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {type === "ARTICLE" && (
        <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
          <div>
            <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
              Kanvas artikel
            </h2>
            <p className="mt-1 text-sm text-muted">
              Tulis artikel dalam satu dokumen utuh. Ketik <strong>/</strong>{" "}
              atau klik tombol <strong>Sisipkan</strong> untuk menambahkan foto,
              video YouTube atau MP4, slide PDF/PPT/PPTX, dan kotak catatan di
              posisi kursor. Foto juga bisa ditempel dari clipboard atau diseret
              langsung ke kanvas.
            </p>
          </div>
          <div className="mt-4">
            <ArticleCanvasEditor
              value={articleContent}
              onChange={(nextContent) => setArticleContent(nextContent)}
              placeholder="Tulis isi artikel di sini. Ketik / atau klik + untuk menyisipkan blok media, slide, atau catatan."
            />
          </div>
          <details className="mt-4 rounded-xl border border-subtle bg-cream p-4">
            <summary className="cursor-pointer text-sm font-semibold text-ink">
              Sampul, tag, dan metadata artikel (opsional)
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr]">
              <FileInput
                label="Gambar sampul artikel"
                accept="image/jpeg,image/png,image/webp"
                onFileChange={setArticleImageFile}
                fileName={articleImageFile?.name}
                hint="Rasio 1200x630, format JPG, PNG, atau WebP, maksimal 5 MB. Artikel baru tetap bisa disimpan tanpa gambar sampul."
              />
              <Input
                label="Tag artikel"
                value={articleTags}
                onChange={(event) => setArticleTags(event.target.value)}
                placeholder="React, Fundamental, Komponen"
                hint="Pisahkan antar tag dengan koma."
              />
            </div>
            {articleImageUrl && !articleImageFile && (
              <div className="mt-4 overflow-hidden rounded-xl border border-subtle bg-surface p-2">
                <Image
                  src={articleImageUrl}
                  alt="Gambar sampul artikel saat ini"
                  width={1200}
                  height={630}
                  unoptimized
                  className="h-auto w-full rounded-lg object-cover"
                />
                <p className="px-2 pb-1 pt-2 text-xs text-muted">
                  Gambar saat ini: {baseFileName(initial?.articleImagePath)}
                </p>
              </div>
            )}
          </details>
        </section>
      )}

      {type === "QUIZ" && (
        <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
                Soal kuis
              </h2>
              <p className="mt-1 text-sm text-muted">
                Setiap soal memiliki 4 pilihan dan satu jawaban benar. Nilai
                lulus kuis {QUIZ_PASSING_GRADE_PERCENT}%, dan skor terbaik
                setiap kuis minimal {CERTIFICATE_MIN_QUIZ_SCORE_PERCENT}%
                diperlukan untuk klaim sertifikat.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setQuestions((current) => [...current, emptyQuizDraft()])}
            >
              + Tambah soal
            </Button>
          </div>

          <div className="mt-4 space-y-4">
            {questions.map((question, questionIndex) => (
              <fieldset
                key={questionIndex}
                className="rounded-xl border border-subtle bg-cream p-4"
              >
                <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-medium text-ink">
                  <span>Soal {questionIndex + 1}</span>
                  {questions.length > 1 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="border-[#a6261e] text-[#a6261e]"
                      onClick={() => removeQuestion(questionIndex)}
                    >
                      Hapus soal
                    </Button>
                  )}
                </legend>
                <Textarea
                  label="Pertanyaan"
                  value={question.questionText}
                  onChange={(event) =>
                    updateQuestion(questionIndex, {
                      questionText: event.target.value,
                    })
                  }
                  placeholder="Tulis pertanyaan kuis"
                  rows={2}
                  required
                />
                <p className="mt-3 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                  Pilihan jawaban (tandai jawaban benar)
                </p>
                <div className="mt-2 space-y-2">
                  {question.options.map((option, optionIndex) => {
                    const letter = String.fromCharCode(65 + optionIndex);
                    const isCorrect = question.correctIndex === optionIndex;
                    return (
                      <div
                        key={optionIndex}
                        className={cn(
                          "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2",
                          isCorrect
                            ? "border-ink bg-lime"
                            : "border-subtle bg-surface",
                        )}
                      >
                        <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                          <input
                            type="radio"
                            name={`correct-${questionIndex}`}
                            checked={isCorrect}
                            onChange={() =>
                              updateQuestion(questionIndex, {
                                correctIndex: optionIndex,
                              })
                            }
                            aria-label={`Tandai pilihan ${letter} soal ${questionIndex + 1} sebagai jawaban benar`}
                            className="h-4 w-4 accent-[#182218]"
                          />
                        </label>
                        <span className="w-5 shrink-0 text-xs font-semibold text-muted">
                          {letter}.
                        </span>
                        <input
                          value={option}
                          onChange={(event) =>
                            updateOption(
                              questionIndex,
                              optionIndex,
                              event.target.value,
                            )
                          }
                          aria-label={`Pilihan ${letter} soal ${questionIndex + 1}`}
                          placeholder={`Pilihan ${letter}`}
                          required
                          className="min-h-11 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-sm text-ink placeholder:text-[#8e948c] focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        />
                        {isCorrect && (
                          <span className="hidden shrink-0 text-xs font-semibold text-ink sm:inline">
                            Jawaban benar
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <Textarea
                  containerClassName="mt-3"
                  label="Pembahasan (opsional)"
                  value={question.explanation}
                  onChange={(event) =>
                    updateQuestion(questionIndex, {
                      explanation: event.target.value,
                    })
                  }
                  placeholder="Tulis pembahasan jawaban"
                  rows={2}
                />
              </fieldset>
            ))}
          </div>
        </section>
      )}

      {type === "SLIDE" && (
        <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
          <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
            File slide
          </h2>
          <div className="mt-4 space-y-4">
            <FileInput
              label="File slide (.pdf, .ppt, atau .pptx)"
              accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              onFileChange={setSlideFile}
              fileName={slideFile?.name}
              hint="Maksimal 50 MB. File .ppt/.pptx akan dikonversi otomatis menjadi PDF dengan LibreOffice."
            />
            {initial?.type === "SLIDE" && initial.slidePdfPath && (
              <div className="rounded-xl border border-subtle bg-cream p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="neutral">
                    PDF · {initial.slidePageCount ?? 0} halaman
                  </Badge>
                  <span className="text-xs text-muted">
                    Ukuran {formatBytes(initial.slideFileSizeBytes)}
                  </span>
                </div>
                <dl className="mt-3 space-y-1 text-xs text-muted">
                  <div className="flex flex-wrap gap-1">
                    <dt className="font-medium text-ink">File asli:</dt>
                    <dd className="break-all">
                      {baseFileName(initial.slideOriginalPath)}
                    </dd>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <dt className="font-medium text-ink">PDF:</dt>
                    <dd className="break-all">
                      {baseFileName(initial.slidePdfPath)}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </section>
      )}

      {errorMessage && (
        <p
          role="alert"
          className="rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-4 py-3 text-sm text-[#a6261e]"
        >
          {errorMessage}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href={`/admin/kelas/${courseId}/edit`}
          className={cn(buttonVariants({ variant: "secondary", size: "md" }))}
        >
          Batal
        </Link>
        <Button type="submit" variant="coral" disabled={saving}>
          {saving
            ? type === "SLIDE"
              ? "Mengunggah dan mengonversi..."
              : "Menyimpan..."
            : mode === "create"
              ? "Simpan materi"
              : "Simpan perubahan"}
        </Button>
      </div>
    </form>
  );
}
