"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Textarea } from "@/components/ui";

export interface ForumReplyFormProps {
  threadId: string;
  studentName: string;
}

export function ForumReplyForm({
  threadId,
  studentName,
}: ForumReplyFormProps) {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) {
      return;
    }
    setErrorMessage(null);
    if (content.trim().length < 2) {
      setErrorMessage("Balasan minimal 2 karakter");
      return;
    }
    setSending(true);
    try {
      const response = await fetch(
        `/api/admin/forum/threads/${encodeURIComponent(threadId)}/reply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: content.trim() }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal mengirim balasan");
      }
      toast.success("Balasan terkirim", { description: data?.message });
      setContent("");
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Coba lagi beberapa saat.";
      setErrorMessage(message);
      toast.error("Gagal mengirim balasan", { description: message });
    } finally {
      setSending(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="mt-4 rounded-xl border border-subtle bg-cream p-4"
    >
      <Textarea
        label={`Balasan admin untuk ${studentName}`}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder="Tulis jawaban yang jelas dan mudah dipahami..."
        rows={3}
        maxLength={500}
        error={errorMessage ?? undefined}
        hint="Balasan akan dikirim ke siswa dan tampil di diskusi materi."
        required
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-muted">{content.length} / 500</span>
        <Button type="submit" variant="coral" size="sm" disabled={sending}>
          {sending ? "Mengirim..." : "Kirim jawaban"}
        </Button>
      </div>
    </form>
  );
}
