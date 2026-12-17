"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Italic, List, ListOrdered, Quote } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TiptapEditorProps {
  value: unknown;
  onChange: (value: Record<string, unknown>) => void;
  placeholder?: string;
}

const EMPTY_DOC = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
};

function normalizeDoc(value: unknown): Record<string, unknown> {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    "type" in value
  ) {
    return value as Record<string, unknown>;
  }
  return EMPTY_DOC;
}

export function TiptapEditor({
  value,
  onChange,
  placeholder = "Tulis isi artikel di sini...",
}: TiptapEditorProps) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
    ],
    content: normalizeDoc(value),
    editorProps: {
      attributes: {
        class:
          "prose prose-sm max-w-none min-h-[240px] px-4 py-3 text-sm text-ink focus:outline-none [&_h2]:font-serif [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:font-serif [&_h3]:text-lg [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-ink [&_blockquote]:pl-3 [&_blockquote]:italic",
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      onChange(currentEditor.getJSON() as Record<string, unknown>);
    },
  });

  if (!editor) {
    return (
      <div className="min-h-[320px] rounded-xl border border-subtle bg-surface px-4 py-3 text-sm text-muted">
        Memuat editor artikel...
      </div>
    );
  }

  const toolbarButtons = [
    {
      label: "Tebal",
      icon: Bold,
      active: editor.isActive("bold"),
      onClick: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "Miring",
      icon: Italic,
      active: editor.isActive("italic"),
      onClick: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "Daftar",
      icon: List,
      active: editor.isActive("bulletList"),
      onClick: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "Daftar bernomor",
      icon: ListOrdered,
      active: editor.isActive("orderedList"),
      onClick: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "Kutipan",
      icon: Quote,
      active: editor.isActive("blockquote"),
      onClick: () => editor.chain().focus().toggleBlockquote().run(),
    },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-subtle bg-surface focus-within:border-ink">
      <div className="flex flex-wrap items-center gap-1 border-b border-subtle bg-sand px-2 py-2">
        <button
          type="button"
          aria-label="Judul bagian"
          aria-pressed={editor.isActive("heading", { level: 2 })}
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 2 }).run()
          }
          className={cn(
            "flex h-11 min-w-11 items-center justify-center rounded-lg border px-3 text-xs font-bold transition-colors",
            editor.isActive("heading", { level: 2 })
              ? "border-ink bg-surface text-ink"
              : "border-transparent text-muted hover:border-ink hover:text-ink",
          )}
        >
          H2
        </button>
        {toolbarButtons.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              aria-label={item.label}
              aria-pressed={item.active}
              onClick={item.onClick}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-lg border transition-colors",
                item.active
                  ? "border-ink bg-surface text-ink"
                  : "border-transparent text-muted hover:border-ink hover:text-ink",
              )}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
            </button>
          );
        })}
      </div>
      <EditorContent editor={editor} />
      <p className="border-t border-subtle px-4 py-2 text-xs text-muted">
        {placeholder}
      </p>
    </div>
  );
}
