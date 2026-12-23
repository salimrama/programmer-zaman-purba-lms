"use client";

import { ArticleCanvasEditor } from "@/components/admin/article-editor/ArticleCanvasEditor";

export interface TiptapEditorProps {
  value: unknown;
  onChange: (value: Record<string, unknown>) => void;
  placeholder?: string;
}

export function TiptapEditor({
  value,
  onChange,
  placeholder,
}: TiptapEditorProps) {
  return (
    <ArticleCanvasEditor
      value={value}
      onChange={onChange}
      placeholder={placeholder}
    />
  );
}
