"use client";

import { useState, type FormEvent } from "react";
import { Loader2, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button } from "@/components/ui";
import { cn, getInitials } from "@/lib/utils";
import { formatRelativeTimeId } from "@/components/student/utils";
import type { ForumThreadItem } from "./types";

export interface MaterialDiscussionProps {
  materialId: string;
  initialThreads: ForumThreadItem[];
  currentUserId: string | null;
  canPost?: boolean;
}

export function MaterialDiscussion({
  materialId,
  initialThreads,
  currentUserId,
  canPost = Boolean(currentUserId),
}: MaterialDiscussionProps) {
  const [threads, setThreads] =
    useState<ForumThreadItem[]>(initialThreads);
  const [content, setContent] = useState("");
  const [posting, setPosting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<Set<string>>(new Set());
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyErrors, setReplyErrors] = useState<Record<string, string>>({});
  const [replyingIds, setReplyingIds] = useState<Set<string>>(new Set());

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (posting) {
      return;
    }
    const trimmed = content.trim();
    if (trimmed.length < 3) {
      setFormError("Pertanyaan minimal 3 karakter.");
      return;
    }

    setPosting(true);
    setFormError(null);
    try {
      const response = await fetch("/api/forum/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ materialId, content: trimmed }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { thread?: ForumThreadItem; error?: string }
        | null;
      if (!response.ok || !payload?.thread) {
        throw new Error(payload?.error ?? "Gagal mengirim pertanyaan");
      }
      setThreads((current) => [...current, payload.thread as ForumThreadItem]);
      setContent("");
      toast.success("Pertanyaan terkirim", {
        description: "Tim admin akan menjawab pertanyaanmu di diskusi ini.",
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal mengirim pertanyaan";
      setFormError(message);
      toast.error("Gagal mengirim pertanyaan", { description: message });
    } finally {
      setPosting(false);
    }
  }

  async function handleReplySubmit(
    event: FormEvent<HTMLFormElement>,
    threadId: string,
  ) {
    event.preventDefault();
    if (replyingIds.has(threadId)) {
      return;
    }
    const draft = (replyDrafts[threadId] ?? "").trim();
    if (draft.length < 2) {
      setReplyErrors((current) => ({
        ...current,
        [threadId]: "Balasan minimal 2 karakter.",
      }));
      return;
    }

    setReplyingIds((current) => new Set(current).add(threadId));
    setReplyErrors((current) => {
      const next = { ...current };
      delete next[threadId];
      return next;
    });
    try {
      const response = await fetch(
        `/api/forum/threads/${threadId}/replies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ content: draft }),
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | {
            reply?: ForumThreadItem["replies"][number];
            isAnsweredByAdmin?: boolean;
            error?: string;
          }
        | null;
      if (!response.ok || !payload?.reply) {
        throw new Error(payload?.error ?? "Gagal mengirim balasan");
      }
      const createdReply = payload.reply;
      const nextAnsweredByAdmin =
        typeof payload.isAnsweredByAdmin === "boolean"
          ? payload.isAnsweredByAdmin
          : null;
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                replies: [...thread.replies, createdReply],
                isAnsweredByAdmin:
                  nextAnsweredByAdmin ?? thread.isAnsweredByAdmin,
              }
            : thread,
        ),
      );
      setReplyDrafts((current) => {
        const next = { ...current };
        delete next[threadId];
        return next;
      });
      toast.success("Balasan terkirim");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Gagal mengirim balasan";
      setReplyErrors((current) => ({ ...current, [threadId]: message }));
      toast.error("Gagal mengirim balasan", { description: message });
    } finally {
      setReplyingIds((current) => {
        const next = new Set(current);
        next.delete(threadId);
        return next;
      });
    }
  }

  async function handleLike(threadId: string) {
    if (likingIds.has(threadId)) {
      return;
    }
    setLikingIds((current) => new Set(current).add(threadId));
    try {
      const response = await fetch(`/api/forum/threads/${threadId}/like`, {
        method: "POST",
        credentials: "include",
      });
      const payload = (await response.json().catch(() => null)) as
        | { liked?: boolean; likesCount?: number; error?: string }
        | null;
      if (!response.ok || typeof payload?.liked !== "boolean") {
        throw new Error(payload?.error ?? "Gagal memperbarui suka");
      }
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                likedByMe: payload.liked as boolean,
                likesCount:
                  typeof payload.likesCount === "number"
                    ? payload.likesCount
                    : thread.likesCount,
              }
            : thread,
        ),
      );
    } catch (error) {
      toast.error("Gagal memberi suka", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setLikingIds((current) => {
        const next = new Set(current);
        next.delete(threadId);
        return next;
      });
    }
  }

  return (
    <section
      aria-labelledby="diskusi-materi-heading"
      className="rounded-2xl border-[1.5px] border-ink bg-surface p-6 shadow-hard sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
            DISKUSI MATERI & SOAL
          </p>
          <h2
            id="diskusi-materi-heading"
            className="mt-1.5 font-serif text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
          >
            Ada soal yang belum dipahami?
          </h2>
          <p className="mt-1 text-sm text-muted">
            Tanyakan seputar materi dan soal di sini. Tim admin akan menjawab
            pertanyaanmu.
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center rounded-full border border-subtle bg-cream px-3 py-1 text-xs font-medium text-muted">
          {threads.length} diskusi
        </span>
      </div>

      {canPost ? (
        <form onSubmit={handleSubmit} className="mt-5 space-y-1.5" noValidate>
          <label
            htmlFor="pertanyaan-baru"
            className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted"
          >
            Pertanyaanmu
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <textarea
              id="pertanyaan-baru"
              rows={2}
              value={content}
              onChange={(event) => {
                setContent(event.target.value);
                if (formError) {
                  setFormError(null);
                }
              }}
              placeholder="Tulis pertanyaanmu tentang materi atau soal ini..."
              aria-invalid={formError ? true : undefined}
              aria-describedby={formError ? "pertanyaan-baru-error" : undefined}
              className={cn(
                "min-h-12 w-full flex-1 scroll-mt-28 resize-y rounded-2xl border bg-cream px-4 py-2.5 text-sm text-ink placeholder:text-[#8e948c] focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                formError ? "border-[#a6261e]" : "border-subtle",
              )}
            />
            <Button
              type="submit"
              disabled={posting}
              className="h-12 shrink-0 self-end px-6 sm:self-auto sm:mt-0"
            >
              {posting ? (
                <>
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                  Mengirim...
                </>
              ) : (
                "Kirim"
              )}
            </Button>
          </div>
          {formError && (
            <p
              id="pertanyaan-baru-error"
              role="alert"
              className="text-xs text-[#a6261e]"
            >
              {formError}
            </p>
          )}
        </form>
      ) : (
        <p className="mt-5 rounded-xl border border-subtle bg-cream px-4 py-3 text-sm text-muted">
          Masuk sebagai siswa yang terdaftar untuk mengirim pertanyaan di
          diskusi materi ini.
        </p>
      )}

      <div className="mt-5 space-y-3">
        {threads.length === 0 ? (
          <div className="rounded-xl bg-sand/70 px-4 py-8 text-center text-sm text-muted">
            Belum ada pertanyaan untuk materi ini. Kirim pertanyaan pertamamu
            lewat form di atas.
          </div>
        ) : (
          threads.map((thread) => {
            const isLiking = likingIds.has(thread.id);
            return (
              <article
                key={thread.id}
                className="rounded-xl bg-sand/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-ink",
                        thread.user.id === currentUserId
                          ? "bg-lime"
                          : "bg-[#d7e8b5]",
                      )}
                    >
                      {getInitials(thread.user.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {thread.user.name}
                      </p>
                      <span className="mt-0.5 inline-flex rounded-full border border-subtle bg-surface px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted">
                        Peserta
                      </span>
                    </div>
                  </div>
                  <time
                    dateTime={thread.createdAt}
                    suppressHydrationWarning
                    className="text-[11px] text-muted"
                  >
                    {formatRelativeTimeId(thread.createdAt)}
                  </time>
                </div>

                <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-ink">
                  {thread.content}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={thread.likedByMe}
                    disabled={isLiking}
                    onClick={() => void handleLike(thread.id)}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60",
                      thread.likedByMe
                        ? "text-olive"
                        : "text-muted hover:text-ink",
                    )}
                  >
                    <ThumbsUp
                      aria-hidden="true"
                      className={cn(
                        "h-3.5 w-3.5",
                        thread.likedByMe && "fill-current",
                      )}
                    />
                    {isLiking ? "Memproses..." : "Suka"} · {thread.likesCount}
                  </button>
                  {thread.replies.length > 0 && (
                    <span className="text-xs text-muted">
                      {thread.replies.length} balasan
                    </span>
                  )}
                </div>

                {thread.replies.length > 0 && (
                  <div className="mt-2.5 space-y-2.5">
                    {thread.replies.map((reply) => (
                      <div
                        key={reply.id}
                        className="rounded-xl border border-[#182218] bg-surface p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              aria-hidden="true"
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                                reply.isAdminReply
                                  ? "bg-ink text-surface"
                                  : "bg-purple text-ink",
                              )}
                            >
                              {getInitials(reply.user.name)}
                            </span>
                            <span className="truncate text-sm font-semibold text-ink">
                              {reply.user.name}
                            </span>
                            {reply.isAdminReply && (
                              <Badge variant="dark" className="text-[10px]">
                                Admin
                              </Badge>
                            )}
                          </div>
                          <time
                            dateTime={reply.createdAt}
                            suppressHydrationWarning
                            className="text-[11px] text-muted"
                          >
                            {formatRelativeTimeId(reply.createdAt)}
                          </time>
                        </div>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
                          {reply.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {thread.replies.length === 0 && !thread.isAnsweredByAdmin && (
                  <span className="mt-2.5 inline-flex items-center rounded-full border border-subtle bg-surface px-2.5 py-1 text-[11px] text-muted">
                    Menunggu jawaban admin
                  </span>
                )}

                {canPost && (
                  <form
                    onSubmit={(event) => void handleReplySubmit(event, thread.id)}
                    className="mt-3 space-y-1.5 border-t border-subtle pt-3"
                    noValidate
                  >
                    <label
                      htmlFor={`balasan-${thread.id}`}
                      className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted"
                    >
                      Tulis balasan
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <textarea
                        id={`balasan-${thread.id}`}
                        rows={2}
                        value={replyDrafts[thread.id] ?? ""}
                        onChange={(event) => {
                          const value = event.target.value;
                          setReplyDrafts((current) => ({
                            ...current,
                            [thread.id]: value,
                          }));
                          if (replyErrors[thread.id]) {
                            setReplyErrors((current) => {
                              const next = { ...current };
                              delete next[thread.id];
                              return next;
                            });
                          }
                        }}
                        placeholder="Tulis balasan untuk diskusi ini..."
                        aria-invalid={
                          replyErrors[thread.id] ? true : undefined
                        }
                        aria-describedby={
                          replyErrors[thread.id]
                            ? `balasan-${thread.id}-error`
                            : undefined
                        }
                        className={cn(
                          "min-h-10 w-full flex-1 resize-y rounded-xl border bg-surface px-3 py-2 text-sm text-ink placeholder:text-[#8e948c] focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
                          replyErrors[thread.id]
                            ? "border-[#a6261e]"
                            : "border-subtle",
                        )}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={replyingIds.has(thread.id)}
                        className="shrink-0 self-end sm:self-auto"
                      >
                        {replyingIds.has(thread.id) ? (
                          <>
                            <Loader2
                              aria-hidden="true"
                              className="h-4 w-4 animate-spin"
                            />
                            Mengirim...
                          </>
                        ) : (
                          "Balas"
                        )}
                      </Button>
                    </div>
                    {replyErrors[thread.id] && (
                      <p
                        id={`balasan-${thread.id}-error`}
                        role="alert"
                        className="text-xs text-[#a6261e]"
                      >
                        {replyErrors[thread.id]}
                      </p>
                    )}
                  </form>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
