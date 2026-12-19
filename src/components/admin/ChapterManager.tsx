"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { AdminConfirmButton } from "@/components/admin";
import {
  Badge,
  Button,
  Input,
  buttonVariants,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { getQuizDurationMinutes } from "@/lib/quiz-config";
import { MATERIAL_TYPE_LABELS } from "@/app/admin/_lib/constants";

export interface ChapterMaterialItem {
  id: string;
  title: string;
  type: string;
  order: number;
  isFreePreview: boolean;
  quizCount: number;
  slidePageCount: number | null;
}

export interface ChapterItem {
  id: string;
  title: string;
  order: number;
  materials: ChapterMaterialItem[];
}

export interface ChapterManagerProps {
  courseId: string;
  chapters: ChapterItem[];
}

export function ChapterManager({ courseId, chapters }: ChapterManagerProps) {
  const router = useRouter();
  const [hiddenChapters, setHiddenChapters] = useState<Record<string, boolean>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [reordering, setReordering] = useState(false);

  function toggleChapter(id: string) {
    setHiddenChapters((current) => ({
      ...current,
      [id]: !current[id],
    }));
  }

  async function handleAddChapter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) {
      return;
    }
    if (newTitle.trim().length < 2) {
      toast.error("Judul bab terlalu pendek", {
        description: "Isi judul bab minimal 2 karakter.",
      });
      return;
    }
    setAdding(true);
    try {
      const response = await fetch(`/api/admin/courses/${courseId}/chapters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle.trim() }),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menambah bab");
      }
      toast.success("Bab ditambahkan", { description: data?.message });
      setNewTitle("");
      setShowAdd(false);
      router.refresh();
    } catch (error) {
      toast.error("Gagal menambah bab", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setAdding(false);
    }
  }

  async function handleRename(chapterId: string) {
    if (savingEdit) {
      return;
    }
    if (editTitle.trim().length < 2) {
      toast.error("Judul bab terlalu pendek");
      return;
    }
    setSavingEdit(true);
    try {
      const response = await fetch(`/api/admin/chapters/${chapterId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editTitle.trim() }),
      });
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal mengubah judul bab");
      }
      toast.success("Judul bab diperbarui");
      setEditingId(null);
      router.refresh();
    } catch (error) {
      toast.error("Gagal mengubah judul bab", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    if (reordering) {
      return;
    }
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= chapters.length) {
      return;
    }
    const ordered = [...chapters];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(targetIndex, 0, moved);
    setReordering(true);
    try {
      const response = await fetch(
        `/api/admin/courses/${courseId}/chapters/reorder`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderedIds: ordered.map((item) => item.id) }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal mengurutkan bab");
      }
      toast.success("Urutan bab diperbarui");
      router.refresh();
    } catch (error) {
      toast.error("Gagal mengurutkan bab", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setReordering(false);
    }
  }

  return (
    <section className="rounded-2xl border border-subtle bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-semibold tracking-tight text-ink">
            BAB &amp; Materi
          </h2>
          <p className="mt-1 text-sm text-muted">
            Susun bab berurutan dan kelola materi untuk setiap bab.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowAdd((current) => !current)}
        >
          {showAdd ? "Tutup form bab" : "+ Tambah bab"}
        </Button>
      </div>

      {showAdd && (
        <form
          onSubmit={(event) => void handleAddChapter(event)}
          className="mt-4 flex flex-col gap-3 rounded-xl border border-subtle bg-cream p-4 sm:flex-row sm:items-end"
        >
          <Input
            containerClassName="flex-1"
            label="Judul bab baru"
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            placeholder="Contoh: Bab 1: Pengenalan"
            required
          />
          <div className="flex gap-2">
            <Button type="submit" variant="admin" disabled={adding}>
              {adding ? "Menyimpan..." : "Simpan bab"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowAdd(false);
                setNewTitle("");
              }}
              disabled={adding}
            >
              Batal
            </Button>
          </div>
        </form>
      )}

      {chapters.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-subtle px-4 py-8 text-center text-sm text-muted">
          Belum ada bab di kelas ini. Klik &quot;+ Tambah bab&quot; untuk mulai
          menyusun materi.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          {chapters.map((chapter, index) => {
            const hidden = Boolean(hiddenChapters[chapter.id]);
            const isEditing = editingId === chapter.id;
            return (
              <div
                key={chapter.id}
                className="rounded-xl border border-subtle bg-surface p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                    <Badge variant="success" className="rounded-md">
                      BAB {index + 1}
                    </Badge>
                    {isEditing ? (
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        <Input
                          containerClassName="min-w-[200px] flex-1"
                          label="Judul bab"
                          value={editTitle}
                          onChange={(event) => setEditTitle(event.target.value)}
                        />
                        <div className="flex gap-2 self-end">
                          <Button
                            variant="admin"
                            size="sm"
                            onClick={() => void handleRename(chapter.id)}
                            disabled={savingEdit}
                          >
                            {savingEdit ? "Menyimpan..." : "Simpan"}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setEditingId(null)}
                            disabled={savingEdit}
                          >
                            Batal
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <h3 className="min-w-0 break-words font-medium text-ink">
                        {chapter.title}
                      </h3>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isEditing && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingId(chapter.id);
                          setEditTitle(chapter.title);
                        }}
                      >
                        Ubah judul
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label={`Naikkan urutan ${chapter.title}`}
                      title="Naikkan urutan bab"
                      disabled={index === 0 || reordering}
                      onClick={() => void handleMove(index, -1)}
                    >
                      <ArrowUp aria-hidden="true" className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label={`Turunkan urutan ${chapter.title}`}
                      title="Turunkan urutan bab"
                      disabled={index === chapters.length - 1 || reordering}
                      onClick={() => void handleMove(index, 1)}
                    >
                      <ArrowDown aria-hidden="true" className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => toggleChapter(chapter.id)}
                      aria-expanded={!hidden}
                    >
                      {hidden ? "Tampilkan" : "Sembunyikan"}
                    </Button>
                    <AdminConfirmButton
                      label="Hapus bab"
                      confirmTitle="Hapus bab ini?"
                      confirmDescription={`Bab "${chapter.title}" beserta ${chapter.materials.length} materi di dalamnya akan dihapus permanen.`}
                      confirmLabel="Hapus bab"
                      endpoint={`/api/admin/chapters/${chapter.id}`}
                      method="DELETE"
                      successMessage="Bab dihapus"
                      variant="secondary"
                      className="border-[#a6261e] text-[#a6261e] hover:border-[#a6261e]"
                    />
                  </div>
                </div>

                {hidden ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-cream px-3.5 py-3">
                    <p className="text-sm text-muted">
                      Isi materi disembunyikan ({chapter.materials.length}{" "}
                      materi). Klik Tampilkan untuk melihat isi BAB ini.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => toggleChapter(chapter.id)}
                    >
                      Tampilkan
                    </Button>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2">
                    {chapter.materials.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-subtle bg-cream px-3.5 py-4 text-sm text-muted">
                        Belum ada materi di bab ini.
                      </p>
                    ) : (
                      chapter.materials.map((material) => (
                        <div
                          key={material.id}
                          className="flex flex-col gap-3 rounded-lg bg-cream px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">
                              Materi {material.order} · {material.title}
                            </p>
                            {material.isFreePreview && (
                              <p className="mt-0.5 text-xs text-[#8a5a19]">
                                Bisa diakses gratis sebagai preview
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant={
                                material.type === "QUIZ"
                                  ? "warning"
                                  : material.type === "SLIDE"
                                    ? "neutral"
                                    : material.type === "ARTICLE"
                                      ? "success"
                                      : "neutral"
                              }
                            >
                              {MATERIAL_TYPE_LABELS[material.type] ??
                                material.type}
                              {material.type === "QUIZ"
                                ? material.quizCount > 0
                                  ? ` · ${material.quizCount} soal · ${getQuizDurationMinutes(material.quizCount)} menit`
                                  : ""
                                : material.type === "SLIDE" &&
                                    material.slidePageCount !== null
                                  ? ` · ${material.slidePageCount} halaman`
                                  : ""}
                            </Badge>
                            <Link
                              href={`/admin/kelas/${courseId}/materi/${material.id}/edit`}
                              className={cn(
                                buttonVariants({
                                  variant: "secondary",
                                  size: "sm",
                                }),
                              )}
                            >
                              Edit
                            </Link>
                            <AdminConfirmButton
                              label="Hapus"
                              confirmTitle="Hapus materi ini?"
                              confirmDescription={`Materi "${material.title}" akan dihapus permanen.`}
                              confirmLabel="Hapus materi"
                              endpoint={`/api/admin/materials/${material.id}`}
                              method="DELETE"
                              successMessage="Materi dihapus"
                              variant="secondary"
                              className="border-[#a6261e] text-[#a6261e] hover:border-[#a6261e]"
                            />
                          </div>
                        </div>
                      ))
                    )}
                    <div className="pt-1">
                      <Link
                        href={`/admin/kelas/${courseId}/materi/tambah?bab=${chapter.id}`}
                        className={cn(
                          buttonVariants({ variant: "secondary", size: "sm" }),
                        )}
                      >
                        + Tambah materi
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
