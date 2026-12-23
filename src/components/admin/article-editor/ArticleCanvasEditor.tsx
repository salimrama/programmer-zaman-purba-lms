"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Code2,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Plus,
  Presentation,
  Quote,
  Redo2,
  StickyNote,
  Underline as UnderlineIcon,
  Undo2,
  Video as VideoIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button, Input, Modal } from "@/components/ui";
import { cn } from "@/lib/utils";
import {
  articleDocumentHasContent,
  collectArticleMediaPaths,
  EMPTY_ARTICLE_DOC,
  normalizeArticleDocument,
} from "@/lib/article-media/document";
import { extractYouTubeEmbedUrl } from "@/lib/article-media/youtube";
import { ARTICLE_EDITOR_EXTENSIONS } from "./extensions";
import { applyTextAlign, insertBlockAt } from "./editor-utils";

export interface ArticleCanvasEditorProps {
  value: unknown;
  onChange: (value: Record<string, unknown>) => void;
  placeholder?: string;
}

interface StoredUploadResponse {
  kind: "IMAGE" | "VIDEO" | "SLIDE";
  path: string;
  url?: string;
  pdfPath?: string;
  originalPath?: string;
  originalExtension?: string;
  fileName?: string;
  pageCount?: number;
  fileSizeBytes?: number;
  error?: string;
}

interface SlashRange {
  from: number;
  to: number;
}

type SlashItemId =
  | "heading2"
  | "heading3"
  | "paragraph"
  | "bulletList"
  | "orderedList"
  | "blockquote"
  | "codeBlock"
  | "callout"
  | "image"
  | "video"
  | "slide";

interface SlashItem {
  id: SlashItemId;
  label: string;
  description: string;
  icon: typeof Heading2;
}

const SLASH_ITEMS: SlashItem[] = [
  {
    id: "heading2",
    label: "Judul bagian",
    description: "Heading besar untuk bagian artikel",
    icon: Heading2,
  },
  {
    id: "heading3",
    label: "Subjudul",
    description: "Heading kecil untuk subbagian",
    icon: Heading3,
  },
  {
    id: "paragraph",
    label: "Paragraf",
    description: "Teks paragraf biasa",
    icon: Pilcrow,
  },
  {
    id: "bulletList",
    label: "Daftar poin",
    description: "Daftar dengan simbol bullet",
    icon: List,
  },
  {
    id: "orderedList",
    label: "Daftar bernomor",
    description: "Daftar dengan nomor urut",
    icon: ListOrdered,
  },
  {
    id: "blockquote",
    label: "Kutipan",
    description: "Kutipan teks bergaya editorial",
    icon: Quote,
  },
  {
    id: "codeBlock",
    label: "Blok kode",
    description: "Potongan kode dengan latar gelap",
    icon: Code2,
  },
  {
    id: "callout",
    label: "Catatan",
    description: "Callout tips, info, atau peringatan",
    icon: StickyNote,
  },
  {
    id: "image",
    label: "Foto",
    description: "Unggah foto JPG, PNG, atau WebP (maks. 5 MB)",
    icon: ImageIcon,
  },
  {
    id: "video",
    label: "Video",
    description: "Tautan YouTube atau unggah MP4 (maks. 100 MB)",
    icon: VideoIcon,
  },
  {
    id: "slide",
    label: "Slide",
    description: "Unggah PDF, PPT, atau PPTX (maks. 20 MB)",
    icon: Presentation,
  },
];

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];
const SLIDE_EXTENSIONS = ["pdf", "ppt", "pptx"];

function fileExtension(name: string) {
  const clean = name.split("?")[0] ?? name;
  const index = clean.lastIndexOf(".");
  return index >= 0 ? clean.slice(index + 1).toLowerCase() : "";
}

function classifyMediaFile(file: File): "image" | "video" | "slide" | null {
  const extension = fileExtension(file.name);
  if (
    file.type.startsWith("image/") ||
    IMAGE_EXTENSIONS.includes(extension)
  ) {
    return "image";
  }
  if (file.type.startsWith("video/") || extension === "mp4") {
    return "video";
  }
  if (
    file.type === "application/pdf" ||
    SLIDE_EXTENSIONS.includes(extension)
  ) {
    return "slide";
  }
  return null;
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        active
          ? "border-ink bg-olive text-surface"
          : "border-transparent text-muted hover:border-ink hover:bg-surface hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function SlashItemList({
  activeIndex,
  onSelect,
  onHover,
}: {
  activeIndex: number;
  onSelect: (id: SlashItemId) => void;
  onHover?: (index: number) => void;
}) {
  return (
    <div className="max-h-80 overflow-y-auto p-1.5">
      <p className="px-2 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
        Sisipkan blok
      </p>
      {SLASH_ITEMS.map((item, index) => {
        const Icon = item.icon;
        const active = index === activeIndex;
        return (
          <button
            key={item.id}
            type="button"
            role="option"
            aria-selected={active}
            onMouseEnter={() => onHover?.(index)}
            onClick={() => onSelect(item.id)}
            className={cn(
              "flex w-full items-start gap-2.5 rounded-lg border px-2 py-2 text-left transition-colors",
              active
                ? "border-ink bg-olive text-surface"
                : "border-transparent text-ink hover:border-ink hover:bg-cream",
            )}
          >
            <span
              className={cn(
                "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border",
                active
                  ? "border-surface/30 bg-surface/10 text-lime"
                  : "border-subtle bg-surface text-ink",
              )}
            >
              <Icon aria-hidden="true" className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold">{item.label}</span>
              <span
                className={cn(
                  "mt-0.5 block text-[11px] leading-4",
                  active ? "text-surface/75" : "text-muted",
                )}
              >
                {item.description}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ArticleCanvasEditor({
  value,
  onChange,
  placeholder = "Tulis artikel di sini. Ketik / atau klik + untuk menyisipkan blok media, slide, atau catatan.",
}: ArticleCanvasEditorProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const slideInputRef = useRef<HTMLInputElement | null>(null);
  const sessionUploadedPathsRef = useRef<Set<string>>(new Set());
  const pendingInsertPosRef = useRef<number | null>(null);
  const slashOpenRef = useRef(false);
  const slashRangeRef = useRef<SlashRange | null>(null);
  const slashIndexRef = useRef(0);
  const insertMenuOpenRef = useRef(false);
  const handleKeyDownRef = useRef<
    (view: unknown, event: KeyboardEvent) => boolean
  >(() => false);
  const handlePasteRef = useRef<
    (view: unknown, event: ClipboardEvent) => boolean
  >(() => false);

  const [slashOpen, setSlashOpen] = useState(false);
  const [slashRange, setSlashRange] = useState<SlashRange | null>(null);
  const [slashPosition, setSlashPosition] = useState({ top: 0, left: 0 });
  const [slashIndex, setSlashIndex] = useState(0);
  const [insertMenuOpen, setInsertMenuOpen] = useState(false);
  const [insertMenuIndex, setInsertMenuIndex] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [videoDialogOpen, setVideoDialogOpen] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoDialogError, setVideoDialogError] = useState<string | null>(null);

  const closeSlashMenu = useCallback(() => {
    slashOpenRef.current = false;
    slashRangeRef.current = null;
    slashIndexRef.current = 0;
    setSlashOpen(false);
    setSlashRange(null);
    setSlashIndex(0);
  }, []);

  const closeInsertMenu = useCallback(() => {
    insertMenuOpenRef.current = false;
    setInsertMenuOpen(false);
    setInsertMenuIndex(0);
  }, []);

  const discardSessionPaths = useCallback((paths: string[]) => {
    const uniquePaths = Array.from(new Set(paths)).filter(Boolean);
    if (uniquePaths.length === 0) {
      return;
    }
    for (const filePath of uniquePaths) {
      sessionUploadedPathsRef.current.delete(filePath);
    }
    void fetch("/api/admin/article-media", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paths: uniquePaths }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);

  const insertMediaBlock = useCallback(
    async (
      kind: "image" | "video" | "slide",
      file: File,
      position?: number | null,
    ) => {
      const editorInstance = editorRef.current;
      if (!editorInstance) {
        return;
      }
      const label =
        kind === "slide"
          ? "Mengunggah dan mengonversi slide..."
          : kind === "video"
            ? "Mengunggah video..."
            : "Mengunggah foto...";
      setUploadStatus(label);
      setEditorError(null);

      const formData = new FormData();
      formData.set("kind", kind);
      formData.set("file", file);

      try {
        const response = await fetch("/api/admin/article-media", {
          method: "POST",
          body: formData,
        });
        const payload = (await response.json().catch(() => null)) as
          | StoredUploadResponse
          | null;
        if (!response.ok || !payload?.path) {
          throw new Error(
            payload?.error ?? "Gagal mengunggah media artikel.",
          );
        }

        const storedPaths = [
          payload.path,
          payload.originalPath,
          payload.pdfPath,
        ].filter((item): item is string => Boolean(item));
        for (const storedPath of storedPaths) {
          sessionUploadedPathsRef.current.add(storedPath);
        }

        const targetPos =
          position === undefined ? pendingInsertPosRef.current : position;
        pendingInsertPosRef.current = null;

        if (payload.kind === "IMAGE") {
          insertBlockAt(editorInstance, targetPos, {
            type: "articleImage",
            attrs: {
              src: payload.path,
              alt: payload.fileName || file.name || "Foto artikel",
              caption: "",
              size: "full",
              align: "center",
            },
          });
        } else if (payload.kind === "VIDEO") {
          insertBlockAt(editorInstance, targetPos, {
            type: "articleVideo",
            attrs: {
              source: "LOCAL",
              url: payload.path,
              caption: "",
              size: "full",
              align: "center",
            },
          });
        } else {
          insertBlockAt(editorInstance, targetPos, {
            type: "articleSlide",
            attrs: {
              pdfPath: payload.pdfPath ?? payload.path,
              originalPath: payload.originalPath ?? payload.path,
              fileName: payload.fileName ?? file.name,
              pageCount: payload.pageCount ?? null,
              fileSizeBytes: payload.fileSizeBytes ?? file.size,
              allowDownload: true,
              caption: "",
              size: "full",
              align: "center",
            },
          });
        }
        toast.success(
          kind === "slide"
            ? "Slide disisipkan"
            : kind === "video"
              ? "Video disisipkan"
              : "Foto disisipkan",
        );
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Gagal mengunggah media artikel.";
        setEditorError(message);
        toast.error("Gagal mengunggah media", { description: message });
      } finally {
        setUploadStatus(null);
      }
    },
    [],
  );

  const syncRemovedSessionPaths = useCallback(
    (editorInstance: Editor) => {
      if (sessionUploadedPathsRef.current.size === 0) {
        return;
      }
      const currentPaths = new Set(
        collectArticleMediaPaths(editorInstance.getJSON()),
      );
      const removedPaths = Array.from(
        sessionUploadedPathsRef.current,
      ).filter((filePath) => !currentPaths.has(filePath));
      if (removedPaths.length > 0) {
        discardSessionPaths(removedPaths);
      }
    },
    [discardSessionPaths],
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, linkOnPaste: true },
      }),
      ...ARTICLE_EDITOR_EXTENSIONS,
    ],
    content: normalizeArticleDocument(value),
    editorProps: {
      attributes: {
        class:
          "article-canvas min-h-[420px] px-5 py-5 text-[15px] leading-7 text-ink focus:outline-none sm:px-8 sm:py-7 [&_h2]:mt-5 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2:first-child]:mt-0 [&_h3]:mt-4 [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:tracking-tight [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-lime [&_blockquote]:bg-sand [&_blockquote]:px-4 [&_blockquote]:py-2 [&_blockquote]:italic [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-ink [&_pre]:bg-olive [&_pre]:p-4 [&_pre]:text-xs [&_pre]:leading-relaxed [&_pre]:text-surface [&_code]:font-mono [&_hr]:my-5 [&_hr]:border-subtle",
      },
      handleKeyDown: (view, event) => handleKeyDownRef.current(view, event),
      handlePaste: (view, event) => handlePasteRef.current(view, event),
    },
    onCreate: ({ editor: createdEditor }) => {
      editorRef.current = createdEditor;
    },
    onUpdate: ({ editor: currentEditor }) => {
      editorRef.current = currentEditor;
      onChange(currentEditor.getJSON() as Record<string, unknown>);
      syncRemovedSessionPaths(currentEditor);

      if (!currentEditor.state.selection.empty) {
        closeSlashMenu();
        return;
      }
      const { $from } = currentEditor.state.selection;
      if ($from.parent.type.name !== "paragraph") {
        if (slashOpenRef.current) {
          closeSlashMenu();
        }
        return;
      }
      const textBefore = $from.parent.textContent.slice(0, $from.parentOffset);
      const isSlashCommand = /(?:^|\s)\/$/.test(textBefore);
      if (!isSlashCommand) {
        if (slashOpenRef.current) {
          closeSlashMenu();
        }
        return;
      }

      const slashFrom = currentEditor.state.selection.from - 1;
      const slashTo = currentEditor.state.selection.from;
      const coords = currentEditor.view.coordsAtPos(slashTo);
      const shellRect = shellRef.current?.getBoundingClientRect();
      if (shellRect) {
        const menuWidth = 300;
        const left = Math.min(
          Math.max(coords.left - shellRect.left, 8),
          Math.max(8, shellRect.width - menuWidth - 8),
        );
        setSlashPosition({
          top: coords.bottom - shellRect.top + 8,
          left,
        });
      }
      const range = { from: slashFrom, to: slashTo };
      slashRangeRef.current = range;
      slashOpenRef.current = true;
      slashIndexRef.current = 0;
      setSlashRange(range);
      setSlashIndex(0);
      setSlashOpen(true);
    },
  });

  useEffect(() => {
    if (editor) {
      editorRef.current = editor;
    }
  }, [editor]);

  useEffect(() => {
    function handleOutsidePointer(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }
      if (
        slashOpenRef.current &&
        shellRef.current &&
        !shellRef.current.contains(target)
      ) {
        closeSlashMenu();
      }
      if (
        insertMenuOpenRef.current &&
        shellRef.current &&
        !shellRef.current.contains(target)
      ) {
        closeInsertMenu();
      }
    }
    document.addEventListener("mousedown", handleOutsidePointer);
    return () =>
      document.removeEventListener("mousedown", handleOutsidePointer);
  }, [closeInsertMenu, closeSlashMenu]);

  useEffect(() => {
    const uploadedPaths = sessionUploadedPathsRef.current;
    return () => {
      const remainingPaths = Array.from(uploadedPaths);
      if (remainingPaths.length > 0) {
        uploadedPaths.clear();
        void fetch("/api/admin/article-media", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paths: remainingPaths }),
          keepalive: true,
        }).catch(() => undefined);
      }
    };
  }, []);

  const openImagePicker = useCallback((position: number | null) => {
    pendingInsertPosRef.current = position;
    imageInputRef.current?.click();
  }, []);

  const openSlidePicker = useCallback((position: number | null) => {
    pendingInsertPosRef.current = position;
    slideInputRef.current?.click();
  }, []);

  const openVideoDialog = useCallback((position: number | null) => {
    pendingInsertPosRef.current = position;
    setYoutubeUrl("");
    setVideoFile(null);
    setVideoDialogError(null);
    setVideoDialogOpen(true);
  }, []);

  const runSlashItem = useCallback(
    (itemId: SlashItemId) => {
      const editorInstance = editorRef.current;
      if (!editorInstance) {
        return;
      }
      const range = slashRangeRef.current;
      const isSlashMode = Boolean(range);
      const slashTargetPos = range?.from ?? editorInstance.state.selection.from;
      closeSlashMenu();
      closeInsertMenu();

      const removePendingSlash = () => {
        if (!isSlashMode) {
          return slashTargetPos;
        }
        const currentSize = editorInstance.state.doc.content.size;
        const safeFrom = Math.min(slashTargetPos, currentSize);
        const safeTo = Math.min(range?.to ?? safeFrom, currentSize);
        if (safeTo > safeFrom) {
          editorInstance
            .chain()
            .focus()
            .deleteRange({ from: safeFrom, to: safeTo })
            .run();
        }
        return Math.min(safeFrom, editorInstance.state.doc.content.size);
      };

      if (itemId === "image") {
        openImagePicker(removePendingSlash());
        return;
      }
      if (itemId === "slide") {
        openSlidePicker(removePendingSlash());
        return;
      }
      if (itemId === "video") {
        openVideoDialog(removePendingSlash());
        return;
      }

      if (isSlashMode && range) {
        if (itemId === "callout") {
          const insertPos = removePendingSlash();
          insertBlockAt(editorInstance, insertPos, {
            type: "callout",
            attrs: { variant: "tip" },
            content: [{ type: "paragraph" }],
          });
          return;
        }
        const chain = editorInstance.chain().focus().deleteRange(range);
        if (itemId === "heading2") {
          chain.toggleHeading({ level: 2 }).run();
        } else if (itemId === "heading3") {
          chain.toggleHeading({ level: 3 }).run();
        } else if (itemId === "paragraph") {
          chain.setParagraph().run();
        } else if (itemId === "bulletList") {
          chain.toggleBulletList().run();
        } else if (itemId === "orderedList") {
          chain.toggleOrderedList().run();
        } else if (itemId === "blockquote") {
          chain.toggleBlockquote().run();
        } else if (itemId === "codeBlock") {
          chain.toggleCodeBlock().run();
        }
        return;
      }

      if (itemId === "callout") {
        editorInstance
          .chain()
          .focus()
          .insertContent({
            type: "callout",
            attrs: { variant: "tip" },
            content: [{ type: "paragraph" }],
          })
          .run();
        return;
      }

      const chain = editorInstance.chain().focus();
      if (itemId === "heading2") {
        chain.toggleHeading({ level: 2 }).run();
      } else if (itemId === "heading3") {
        chain.toggleHeading({ level: 3 }).run();
      } else if (itemId === "paragraph") {
        chain.setParagraph().run();
      } else if (itemId === "bulletList") {
        chain.toggleBulletList().run();
      } else if (itemId === "orderedList") {
        chain.toggleOrderedList().run();
      } else if (itemId === "blockquote") {
        chain.toggleBlockquote().run();
      } else if (itemId === "codeBlock") {
        chain.toggleCodeBlock().run();
      }
    },
    [
      closeInsertMenu,
      closeSlashMenu,
      openImagePicker,
      openSlidePicker,
      openVideoDialog,
    ],
  );

  useEffect(() => {
    handleKeyDownRef.current = (_view, event) => {
      if (slashOpenRef.current && SLASH_ITEMS.length > 0) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          const nextIndex = (slashIndexRef.current + 1) % SLASH_ITEMS.length;
          slashIndexRef.current = nextIndex;
          setSlashIndex(nextIndex);
          return true;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          const nextIndex =
            (slashIndexRef.current - 1 + SLASH_ITEMS.length) %
            SLASH_ITEMS.length;
          slashIndexRef.current = nextIndex;
          setSlashIndex(nextIndex);
          return true;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          const item = SLASH_ITEMS[slashIndexRef.current] ?? SLASH_ITEMS[0];
          if (item) {
            runSlashItem(item.id);
          }
          return true;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          closeSlashMenu();
          return true;
        }
      }
      if (event.key === "Escape" && insertMenuOpenRef.current) {
        event.preventDefault();
        closeInsertMenu();
        return true;
      }
      return false;
    };
  }, [closeInsertMenu, closeSlashMenu, runSlashItem]);

  useEffect(() => {
    handlePasteRef.current = (_view, event) => {
      const clipboardFiles = Array.from(event.clipboardData?.files ?? []);
      if (clipboardFiles.length === 0) {
        for (const item of Array.from(event.clipboardData?.items ?? [])) {
          if (item.kind === "file") {
            const file = item.getAsFile();
            if (file) {
              clipboardFiles.push(file);
            }
          }
        }
      }
      const imageFiles = clipboardFiles.filter(
        (file) => classifyMediaFile(file) === "image",
      );
      if (imageFiles.length === 0) {
        return false;
      }
      event.preventDefault();
      const editorInstance = editorRef.current;
      const position = editorInstance?.state.selection.from ?? null;
      pendingInsertPosRef.current = position;
      for (const file of imageFiles) {
        void insertMediaBlock("image", file, position);
      }
      return true;
    };
  }, [insertMediaBlock]);

  function handleFileInput(
    kind: "image" | "video" | "slide",
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) {
      return;
    }
    void insertMediaBlock(kind, file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length === 0) {
      return;
    }
    const mediaFiles = files
      .map((file) => ({ file, kind: classifyMediaFile(file) }))
      .filter(
        (item): item is { file: File; kind: "image" | "video" | "slide" } =>
          Boolean(item.kind),
      );
    if (mediaFiles.length === 0) {
      return;
    }
    event.preventDefault();
    const editorInstance = editorRef.current;
    let dropPosition: number | null = editorInstance?.state.selection.from ?? null;
    if (editorInstance) {
      const coords = editorInstance.view.posAtCoords({
        left: event.clientX,
        top: event.clientY,
      });
      if (coords) {
        dropPosition = coords.pos;
      }
    }
    pendingInsertPosRef.current = dropPosition;
    for (const item of mediaFiles) {
      void insertMediaBlock(item.kind, item.file, dropPosition);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    if (event.dataTransfer?.types.includes("Files")) {
      event.preventDefault();
    }
  }

  function handleInsertMenuSelect(itemId: SlashItemId) {
    closeInsertMenu();
    runSlashItem(itemId);
  }

  async function handleVideoDialogSubmit() {
    const editorInstance = editorRef.current;
    if (!editorInstance) {
      return;
    }
    setVideoDialogError(null);
    const position = pendingInsertPosRef.current;

    if (videoFile) {
      const file = videoFile;
      setVideoDialogOpen(false);
      await insertMediaBlock("video", file, position);
      return;
    }

    const trimmedUrl = youtubeUrl.trim();
    if (!trimmedUrl) {
      setVideoDialogError("Isi tautan YouTube atau pilih berkas .mp4.");
      return;
    }
    const embedUrl = extractYouTubeEmbedUrl(trimmedUrl);
    if (!embedUrl) {
      setVideoDialogError(
        "Tautan YouTube tidak valid. Gunakan tautan youtube.com, youtu.be, atau ID video 11 karakter.",
      );
      return;
    }
    if (trimmedUrl.length > 500) {
      setVideoDialogError("Tautan YouTube terlalu panjang.");
      return;
    }
    insertBlockAt(editorInstance, position, {
      type: "articleVideo",
      attrs: {
        source: "YOUTUBE",
        url: trimmedUrl,
        caption: "",
        size: "full",
        align: "center",
      },
    });
    pendingInsertPosRef.current = null;
    setVideoDialogOpen(false);
    toast.success("Video disisipkan");
  }

  if (!editor) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-2xl border-[1.5px] border-ink bg-surface text-sm text-muted">
        Memuat kanvas artikel...
      </div>
    );
  }

  const alignmentButtons = [
    { value: "left" as const, label: "Rata kiri", icon: AlignLeft },
    { value: "center" as const, label: "Rata tengah", icon: AlignCenter },
    { value: "right" as const, label: "Rata kanan", icon: AlignRight },
    { value: "justify" as const, label: "Rata penuh", icon: AlignJustify },
  ];

  return (
    <div
      ref={shellRef}
      className="relative rounded-2xl border-[1.5px] border-ink bg-cream p-2 shadow-[3px_3px_0_#182218]"
      onDragOverCapture={handleDragOver}
      onDropCapture={handleDrop}
    >
      <div className="overflow-hidden rounded-xl border border-subtle bg-surface">
        <div
          role="toolbar"
          aria-label="Toolbar editor artikel"
          className="sticky top-0 z-20 border-b border-ink bg-surface/95 px-2 py-2 backdrop-blur"
        >
          <div className="flex flex-wrap items-center gap-1">
            <div className="relative">
              <button
                type="button"
                aria-label="Sisipkan blok"
                aria-haspopup="listbox"
                aria-expanded={insertMenuOpen}
                onClick={() => {
                  const next = !insertMenuOpen;
                  insertMenuOpenRef.current = next;
                  setInsertMenuOpen(next);
                  setInsertMenuIndex(0);
                }}
                className="flex h-9 items-center gap-1.5 rounded-lg border-[1.5px] border-ink bg-lime px-2.5 text-xs font-semibold text-ink shadow-[2px_2px_0_#182218] transition-transform hover:-translate-x-[1px] hover:-translate-y-[1px]"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Sisipkan
              </button>
              {insertMenuOpen ? (
                <div
                  role="listbox"
                  aria-label="Pilihan blok"
                  className="absolute left-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-3rem)] rounded-xl border-[1.5px] border-ink bg-surface shadow-[4px_4px_0_#182218]"
                >
                  <SlashItemList
                    activeIndex={insertMenuIndex}
                    onSelect={handleInsertMenuSelect}
                    onHover={setInsertMenuIndex}
                  />
                </div>
              ) : null}
            </div>

            <span className="mx-1 h-6 w-px bg-subtle" aria-hidden="true" />
            <ToolbarButton
              label="Urungkan"
              onClick={() => editor.chain().focus().undo().run()}
            >
              <Undo2 aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Ulangi"
              onClick={() => editor.chain().focus().redo().run()}
            >
              <Redo2 aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>

            <span className="mx-1 h-6 w-px bg-subtle" aria-hidden="true" />
            <ToolbarButton
              label="Judul bagian (H2)"
              active={editor.isActive("heading", { level: 2 })}
              onClick={() =>
                editor.chain().focus().toggleHeading({ level: 2 }).run()
              }
            >
              H2
            </ToolbarButton>
            <ToolbarButton
              label="Subjudul (H3)"
              active={editor.isActive("heading", { level: 3 })}
              onClick={() =>
                editor.chain().focus().toggleHeading({ level: 3 }).run()
              }
            >
              H3
            </ToolbarButton>

            <span className="mx-1 h-6 w-px bg-subtle" aria-hidden="true" />
            <ToolbarButton
              label="Tebal"
              active={editor.isActive("bold")}
              onClick={() => editor.chain().focus().toggleBold().run()}
            >
              <Bold aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Miring"
              active={editor.isActive("italic")}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            >
              <Italic aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Garis bawah"
              active={editor.isActive("underline")}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Kode inline"
              active={editor.isActive("code")}
              onClick={() => editor.chain().focus().toggleCode().run()}
            >
              <Code aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>

            <span className="mx-1 h-6 w-px bg-subtle" aria-hidden="true" />
            {alignmentButtons.map((item) => {
              const Icon = item.icon;
              return (
                <ToolbarButton
                  key={item.value}
                  label={item.label}
                  active={editor.isActive({ textAlign: item.value })}
                  onClick={() => {
                    applyTextAlign(editor, item.value);
                    editor.commands.focus();
                  }}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </ToolbarButton>
              );
            })}

            <span className="mx-1 h-6 w-px bg-subtle" aria-hidden="true" />
            <ToolbarButton
              label="Daftar poin"
              active={editor.isActive("bulletList")}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            >
              <List aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Daftar bernomor"
              active={editor.isActive("orderedList")}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Kutipan"
              active={editor.isActive("blockquote")}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
            >
              <Quote aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Blok kode"
              active={editor.isActive("codeBlock")}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            >
              <Code2 aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Garis pemisah"
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
            >
              <Minus aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>

            <span className="mx-1 h-6 w-px bg-subtle" aria-hidden="true" />
            <ToolbarButton
              label="Sisipkan foto"
              onClick={() => openImagePicker(editor.state.selection.from)}
            >
              <ImageIcon aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Sisipkan video"
              onClick={() => openVideoDialog(editor.state.selection.from)}
            >
              <VideoIcon aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Sisipkan slide"
              onClick={() => openSlidePicker(editor.state.selection.from)}
            >
              <Presentation aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              label="Sisipkan catatan"
              onClick={() => runSlashItem("callout")}
            >
              <StickyNote aria-hidden="true" className="h-4 w-4" />
            </ToolbarButton>
          </div>

          {uploadStatus ? (
            <p className="mt-2 inline-flex items-center rounded-full border border-subtle bg-sand px-3 py-1 text-xs font-medium text-ink">
              {uploadStatus}
            </p>
          ) : null}
        </div>

        <div className="bg-[#FAF9F5]">
          <EditorContent editor={editor} />
        </div>

        <div className="border-t border-subtle bg-cream px-4 py-2.5">
          <p className="text-xs text-muted">{placeholder}</p>
          {!articleDocumentHasContent(editor.getJSON()) ? (
            <p className="mt-1 text-xs text-muted">
              Gunakan tombol Sisipkan atau ketik / untuk memulai blok baru.
            </p>
          ) : null}
        </div>
      </div>

      {slashOpen && slashRange ? (
        <div
          role="listbox"
          aria-label="Menu sisip cepat"
          className="absolute z-30 w-[300px] max-w-[calc(100%-1rem)] rounded-xl border-[1.5px] border-ink bg-surface shadow-[4px_4px_0_#182218]"
          style={{ top: slashPosition.top, left: slashPosition.left }}
        >
          <SlashItemList
            activeIndex={slashIndex}
            onSelect={(itemId) => runSlashItem(itemId)}
            onHover={(index) => {
              slashIndexRef.current = index;
              setSlashIndex(index);
            }}
          />
        </div>
      ) : null}

      {editorError ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-3.5 py-2.5 text-xs text-[#a6261e]"
        >
          {editorError}
        </p>
      ) : null}

      <input
        ref={imageInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => handleFileInput("image", event)}
      />
      <input
        ref={slideInputRef}
        type="file"
        accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        className="hidden"
        onChange={(event) => handleFileInput("slide", event)}
      />

      <Modal
        open={videoDialogOpen}
        onOpenChange={(open) => {
          setVideoDialogOpen(open);
          if (!open) {
            setVideoDialogError(null);
          }
        }}
        title="Sisipkan video"
        description="Tempel tautan YouTube atau unggah berkas .mp4 dari perangkat."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setVideoDialogOpen(false)}
              disabled={uploadStatus !== null}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={() => void handleVideoDialogSubmit()}
              disabled={uploadStatus !== null}
            >
              {uploadStatus === "Mengunggah video..."
                ? "Mengunggah..."
                : "Sisipkan video"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Tautan YouTube"
            value={youtubeUrl}
            onChange={(event) => {
              setYoutubeUrl(event.target.value);
              setVideoFile(null);
              setVideoDialogError(null);
            }}
            placeholder="https://www.youtube.com/watch?v=..."
          />
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-subtle" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
              atau
            </span>
            <span className="h-px flex-1 bg-subtle" />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="article-video-file"
              className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted"
            >
              Berkas video lokal (.mp4)
            </label>
            <input
              id="article-video-file"
              type="file"
              accept=".mp4,video/mp4"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setVideoFile(file);
                if (file) {
                  setYoutubeUrl("");
                  setVideoDialogError(null);
                }
              }}
              className="block min-h-11 w-full cursor-pointer rounded-xl border border-subtle bg-surface text-sm text-ink file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:border-r file:border-subtle file:bg-sand file:px-3.5 file:py-2.5 file:text-sm file:font-medium file:text-ink focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            />
            {videoFile ? (
              <p className="text-xs text-muted">
                Berkas dipilih: {videoFile.name}
              </p>
            ) : (
              <p className="text-xs text-muted">
                Format .mp4, ukuran maksimal 100 MB.
              </p>
            )}
          </div>
          {videoDialogError ? (
            <p
              role="alert"
              className="rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-3.5 py-2.5 text-xs text-[#a6261e]"
            >
              {videoDialogError}
            </p>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

export { EMPTY_ARTICLE_DOC };
