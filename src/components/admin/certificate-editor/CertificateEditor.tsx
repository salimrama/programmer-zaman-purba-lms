"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type Konva from "konva";
import {
  Image as KonvaImage,
  Layer,
  Line,
  Stage,
  Text as KonvaText,
  Transformer,
} from "react-konva";
import { Download, ImagePlus, RotateCcw, Save, Wand2 } from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Input,
  Modal,
  Select,
  Switch,
  buttonVariants,
} from "@/components/ui";
import { CERTIFICATE_FONTS } from "@/lib/certificate-fonts";
import {
  CERTIFICATE_FIELD_KEYS,
  CERTIFICATE_FIELD_LABELS,
  CERTIFICATE_FONT_FAMILIES,
  CERTIFICATE_FONT_WEIGHTS,
  DEFAULT_CERTIFICATE_LAYOUT,
  cloneCertificateLayout,
  getCourseTemplateSelectionPolicy,
  isValidHexColor,
  normalizeCertificateFieldText,
  normalizeFieldLayout,
  parseCertificateLayoutConfig,
  type CertificateFieldKey,
  type CertificateFieldLayout,
  type CertificateFontFamily,
  type CertificateLayoutConfig,
} from "@/lib/certificate-template";
import { cn } from "@/lib/utils";
import { CertificateClassMultiSelect } from "./ClassMultiSelect";
import type { CertificateEditorCourse, CertificateEditorProps } from "./types";

const EDITOR_FONTS_CSS = CERTIFICATE_FONTS.flatMap((font) =>
  font.weights.map(
    (weightFile) => `@font-face {
  font-family: "${font.family}";
  font-style: normal;
  font-weight: ${weightFile.weight};
  font-display: swap;
  src: url("/api/certificate-fonts/${weightFile.file}") format("woff2");
}`,
  ),
).join("\n");

const ALIGN_OPTIONS = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
] as const;

const FONT_OPTIONS = CERTIFICATE_FONT_FAMILIES.map((family) => ({
  value: family,
  label: family,
}));

const SNAP_THRESHOLD_PX = 8;

function fileUrlFor(relativePath: string) {
  const encoded = relativePath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/api/files/${encoded}`;
}

function formatTodayId() {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function roundPercent(value: number) {
  return Math.round(value * 100) / 100;
}

function resolveInitialCourseIds(
  courses: CertificateEditorCourse[],
  linkedCourseIds: readonly string[],
  requestedCourseId: string,
  templateId: string | null,
) {
  const selected = new Set<string>();
  for (const courseId of linkedCourseIds) {
    if (courses.some((course) => course.id === courseId)) {
      selected.add(courseId);
    }
  }
  const requested = courses.find(
    (course) => course.id === requestedCourseId,
  );
  if (requested) {
    const policy = getCourseTemplateSelectionPolicy(requested, templateId);
    if (policy.attachedToCurrent || !policy.isLocked) {
      selected.add(requested.id);
    }
  }
  return Array.from(selected);
}

function findLongestCourse(courses: CertificateEditorCourse[]) {
  return courses.reduce<CertificateEditorCourse | null>((longest, course) => {
    if (!longest || course.title.length > longest.title.length) {
      return course;
    }
    return longest;
  }, null);
}

function useCanvasImage(src: string | null) {
  const [loaded, setLoaded] = useState<{
    src: string;
    image: HTMLImageElement | null;
    failed: boolean;
  } | null>(null);

  useEffect(() => {
    if (!src) {
      return;
    }
    let active = true;
    const element = new window.Image();
    element.decoding = "async";
    element.onload = () => {
      if (active) {
        setLoaded({ src, image: element, failed: false });
      }
    };
    element.onerror = () => {
      if (active) {
        setLoaded({ src, image: null, failed: true });
      }
    };
    element.src = src;
    return () => {
      active = false;
      element.onload = null;
      element.onerror = null;
    };
  }, [src]);

  if (!src || loaded?.src !== src) {
    return { image: null, failed: false };
  }
  return { image: loaded.image, failed: loaded.failed };
}

interface BackgroundState {
  bgImagePath: string;
  bgWidth: number;
  bgHeight: number;
  previewUrl: string;
}

export function CertificateEditor({
  mode,
  templateId,
  initialTemplate,
  courses,
  initialCourseId,
}: CertificateEditorProps) {
  const router = useRouter();
  const initialLayout = useMemo(
    () =>
      initialTemplate
        ? parseCertificateLayoutConfig(initialTemplate.layoutConfig)
        : cloneCertificateLayout(DEFAULT_CERTIFICATE_LAYOUT),
    [initialTemplate],
  );

  const [name, setName] = useState(initialTemplate?.name ?? "");
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>(() =>
    resolveInitialCourseIds(
      courses,
      initialTemplate?.linkedCourseIds ?? [],
      initialCourseId,
      initialTemplate?.id ?? null,
    ),
  );
  const initialSelectedCourses = courses.filter((course) =>
    selectedCourseIds.includes(course.id),
  );
  const initialLongestCourse = findLongestCourse(initialSelectedCourses);
  const initialSingleCourse =
    initialSelectedCourses.length === 1 ? initialSelectedCourses[0] : undefined;
  const [coursePreviewId, setCoursePreviewId] = useState(
    initialLongestCourse?.id ?? "",
  );
  const [certPrefix, setCertPrefix] = useState(
    initialSingleCourse?.certPrefix ??
      initialLongestCourse?.certPrefix ??
      "PZP-KLS",
  );
  const [isDefault, setIsDefault] = useState(
    initialTemplate?.isDefault ?? false,
  );
  const [background, setBackground] = useState<BackgroundState | null>(
    initialTemplate
      ? {
          bgImagePath: initialTemplate.bgImagePath,
          bgWidth: initialTemplate.bgWidth,
          bgHeight: initialTemplate.bgHeight,
          previewUrl: fileUrlFor(initialTemplate.bgImagePath),
        }
      : null,
  );
  const [layout, setLayout] = useState<CertificateLayoutConfig>(initialLayout);
  const [selectedField, setSelectedField] =
    useState<CertificateFieldKey>("name");
  const [sampleTexts, setSampleTexts] = useState<
    Record<CertificateFieldKey, string>
  >({
    name: "Nama Siswa",
    course: initialLongestCourse?.title ?? "Nama Kelas",
    code: `${(initialLongestCourse?.certPrefix ?? "PZP-KLS").toUpperCase()}-0001`,
    date: formatTodayId(),
  });
  const [hexDraft, setHexDraft] = useState<{
    field: CertificateFieldKey;
    value: string;
  } | null>(null);
  const [confirmTransferOpen, setConfirmTransferOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingPreview, setDownloadingPreview] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [fontTick, setFontTick] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const verticalGuideRef = useRef<Konva.Line | null>(null);
  const horizontalGuideRef = useRef<Konva.Line | null>(null);
  const textRefs = useRef<Record<CertificateFieldKey, Konva.Text | null>>({
    name: null,
    course: null,
    code: null,
    date: null,
  });

  const currentTemplateId = templateId ?? null;
  const forcedSelectedIds = courses
    .filter((course) => {
      const policy = getCourseTemplateSelectionPolicy(course, currentTemplateId);
      return policy.attachedToCurrent && policy.isLocked;
    })
    .map((course) => course.id);
  const effectiveSelectedIds = Array.from(
    new Set([...selectedCourseIds, ...forcedSelectedIds]),
  );
  const selectedCourses = courses.filter((course) =>
    effectiveSelectedIds.includes(course.id),
  );
  const singleSelectedCourse =
    selectedCourses.length === 1 ? selectedCourses[0] : undefined;
  const transferCourses = selectedCourses.filter((course) => {
    const policy = getCourseTemplateSelectionPolicy(course, currentTemplateId);
    return policy.statusKey === "other-draft";
  });
  const longestSelectedCourse = findLongestCourse(selectedCourses);
  const activePreviewCourse =
    selectedCourses.find((course) => course.id === coursePreviewId) ??
    longestSelectedCourse;
  const previewCode = `${(certPrefix.trim() || "PZP-KLS").toUpperCase()}-0001`;
  const selectedLayout = layout.fields[selectedField];
  const hexInput =
    hexDraft?.field === selectedField ? hexDraft.value : selectedLayout.color;
  const { image: backgroundImage, failed: backgroundLoadFailed } =
    useCanvasImage(background?.previewUrl ?? null);

  const stageScale = useMemo(() => {
    if (!background || viewportWidth <= 0) {
      return 0;
    }
    return Math.min(
      viewportWidth / background.bgWidth,
      680 / background.bgHeight,
    );
  }, [background, viewportWidth]);
  const stageWidth = background ? background.bgWidth * stageScale : 0;
  const stageHeight = background ? background.bgHeight * stageScale : 0;

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }
    const update = () => {
      setViewportWidth(element.clientWidth);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === "undefined" || !("fonts" in document)) {
      return;
    }
    let active = true;
    const loads = CERTIFICATE_FONTS.flatMap((font) =>
      font.weights.map((weightFile) =>
        document.fonts.load(
          `${weightFile.weight} 16px "${font.family}"`,
        ),
      ),
    );
    void Promise.allSettled(loads).then(() => {
      if (active) {
        setFontTick((tick) => tick + 1);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (fontTick <= 0) {
      return;
    }
    stageRef.current?.getLayers().forEach((layer) => layer.batchDraw());
  }, [fontTick]);

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) {
      return;
    }
    const field = layout.fields[selectedField];
    const node = field.visible ? textRefs.current[selectedField] : null;
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [layout, selectedField, backgroundImage, stageWidth, stageHeight]);

  function updateField(
    key: CertificateFieldKey,
    patch: Partial<CertificateFieldLayout>,
  ) {
    setLayout((current) => ({
      version: 1,
      fields: {
        ...current.fields,
        [key]: normalizeFieldLayout(
          { ...current.fields[key], ...patch },
          current.fields[key],
        ),
      },
    }));
  }

  function hideGuides() {
    verticalGuideRef.current?.visible(false);
    horizontalGuideRef.current?.visible(false);
    stageRef.current?.batchDraw();
  }

  function handleDragStart(key: CertificateFieldKey) {
    setSelectedField(key);
    hideGuides();
  }

  function handleDragMove(key: CertificateFieldKey) {
    const node = textRefs.current[key];
    if (!node || stageWidth <= 0 || stageHeight <= 0) {
      return;
    }
    const boxWidth = node.width();
    const boxHeight = node.height();
    let nextX = node.x();
    let nextY = node.y();

    const verticalSnap =
      Math.abs(nextX + boxWidth / 2 - stageWidth / 2) <= SNAP_THRESHOLD_PX;
    if (verticalSnap) {
      nextX = stageWidth / 2 - boxWidth / 2;
    }
    const horizontalSnap =
      Math.abs(nextY + boxHeight / 2 - stageHeight / 2) <= SNAP_THRESHOLD_PX;
    if (horizontalSnap) {
      nextY = stageHeight / 2 - boxHeight / 2;
    }

    nextX = clamp(nextX, 0, Math.max(0, stageWidth - boxWidth));
    nextY = clamp(nextY, 0, Math.max(0, stageHeight - boxHeight));
    node.position({ x: nextX, y: nextY });

    const verticalGuide = verticalGuideRef.current;
    if (verticalGuide) {
      verticalGuide.visible(verticalSnap);
      if (verticalSnap) {
        verticalGuide.points([stageWidth / 2, 0, stageWidth / 2, stageHeight]);
      }
    }
    const horizontalGuide = horizontalGuideRef.current;
    if (horizontalGuide) {
      horizontalGuide.visible(horizontalSnap);
      if (horizontalSnap) {
        horizontalGuide.points([0, stageHeight / 2, stageWidth, stageHeight / 2]);
      }
    }
    stageRef.current?.batchDraw();
  }

  function handleDragEnd(key: CertificateFieldKey) {
    const node = textRefs.current[key];
    if (!node || stageWidth <= 0 || stageHeight <= 0) {
      return;
    }
    const boxWidth = node.width();
    const boxHeight = node.height();
    const x = clamp(node.x(), 0, Math.max(0, stageWidth - boxWidth));
    const y = clamp(node.y(), 0, Math.max(0, stageHeight - boxHeight));
    updateField(key, {
      xPercent: roundPercent(clamp((x / stageWidth) * 100, 0, 100)),
      yPercent: roundPercent(clamp((y / stageHeight) * 100, 0, 100)),
    });
    hideGuides();
  }

  function handleTransformEnd(key: CertificateFieldKey) {
    const node = textRefs.current[key];
    if (!node || stageWidth <= 0) {
      return;
    }
    const nextWidth = node.width() * node.scaleX();
    node.scaleX(1);
    node.scaleY(1);
    updateField(key, {
      maxWidthPercent: roundPercent(
        clamp((nextWidth / stageWidth) * 100, 5, 100),
      ),
    });
  }

  function handleCourseSelectionChange(nextIds: string[]) {
    setSelectedCourseIds(nextIds);
    const nextCourses = courses.filter((course) =>
      nextIds.includes(course.id),
    );
    const longest = findLongestCourse(nextCourses);
    setCoursePreviewId(longest?.id ?? "");
    setSampleTexts((current) => ({
      ...current,
      course: longest?.title ?? "Nama Kelas",
    }));
    if (nextIds.length === 1) {
      const onlyCourse = courses.find((course) => course.id === nextIds[0]);
      if (onlyCourse) {
        setCertPrefix(onlyCourse.certPrefix);
        setSampleTexts((current) => ({
          ...current,
          code: `${(onlyCourse.certPrefix || "PZP-KLS").toUpperCase()}-0001`,
        }));
      }
    }
  }

  function handleCoursePreviewChange(courseId: string) {
    setCoursePreviewId(courseId);
    const course = selectedCourses.find((item) => item.id === courseId);
    if (course) {
      setSampleTexts((current) => ({
        ...current,
        course: course.title,
      }));
    }
  }

  function handlePrefixChange(value: string) {
    const normalized = value.toUpperCase();
    setCertPrefix(normalized);
    setSampleTexts((current) => ({
      ...current,
      code: `${normalized.trim() || "PZP-KLS"}-0001`,
    }));
  }

  async function handleUploadBackground(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ukuran gambar terlalu besar", {
        description: "Ukuran maksimal gambar background adalah 5 MB.",
      });
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(
        "/api/admin/certificates/templates/upload",
        {
          method: "POST",
          body: formData,
        },
      );
      const data = (await response.json().catch(() => null)) as
        | {
            error?: string;
            bgImagePath?: string;
            bgWidth?: number;
            bgHeight?: number;
            previewUrl?: string;
          }
        | null;
      if (
        !response.ok ||
        !data?.bgImagePath ||
        !data?.bgWidth ||
        !data?.bgHeight
      ) {
        throw new Error(
          data?.error ?? "Gagal mengunggah gambar background sertifikat",
        );
      }
      const previousWidth = background?.bgWidth ?? 1123;
      const factor = data.bgWidth / previousWidth;
      setBackground({
        bgImagePath: data.bgImagePath,
        bgWidth: data.bgWidth,
        bgHeight: data.bgHeight,
        previewUrl: data.previewUrl ?? fileUrlFor(data.bgImagePath),
      });
      if (Math.abs(factor - 1) > 0.001) {
        setLayout((current) => ({
          version: 1,
          fields: Object.fromEntries(
            CERTIFICATE_FIELD_KEYS.map((key) => [
              key,
              {
                ...current.fields[key],
                fontSizePx: roundPercent(
                  clamp(current.fields[key].fontSizePx * factor, 8, 400),
                ),
              },
            ]),
          ) as Record<CertificateFieldKey, CertificateFieldLayout>,
        }));
      }
      toast.success("Gambar background diunggah", {
        description: `Dimensi ${data.bgWidth} × ${data.bgHeight} px langsung diterapkan ke kanvas.`,
      });
    } catch (error) {
      toast.error("Gagal mengunggah background", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleDownloadPreview() {
    if (!background) {
      toast.error("Background belum tersedia", {
        description: "Unggah gambar background sertifikat terlebih dahulu.",
      });
      return;
    }
    if (downloadingPreview) {
      return;
    }
    setDownloadingPreview(true);
    try {
      const response = await fetch(
        "/api/admin/certificates/templates/preview",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bgImagePath: background.bgImagePath,
            bgWidth: background.bgWidth,
            bgHeight: background.bgHeight,
            layoutConfig: layout,
            fieldTexts: sampleTexts,
          }),
        },
      );
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? "Gagal membuat pratinjau PNG");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "pratinjau-sertifikat.png";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Pratinjau PNG diunduh");
    } catch (error) {
      toast.error("Gagal mengunduh pratinjau", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setDownloadingPreview(false);
    }
  }

  async function executeSave() {
    if (saving) {
      return;
    }
    const trimmedName = name.trim();
    if (!background) {
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(
        mode === "edit" && templateId
          ? `/api/admin/certificates/templates/${templateId}`
          : "/api/admin/certificates/templates",
        {
          method: mode === "edit" && templateId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            bgImagePath: background.bgImagePath,
            bgWidth: background.bgWidth,
            bgHeight: background.bgHeight,
            layoutConfig: layout,
            courseIds: effectiveSelectedIds,
            certPrefix:
              effectiveSelectedIds.length === 1
                ? certPrefix.trim().toUpperCase()
                : "",
            isDefault,
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | { error?: string; message?: string }
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Gagal menyimpan template sertifikat");
      }
      setConfirmTransferOpen(false);
      toast.success("Template sertifikat disimpan", {
        description: data?.message,
      });
      router.push("/admin/sertifikat?tab=template");
      router.refresh();
    } catch (error) {
      setConfirmTransferOpen(false);
      toast.error("Gagal menyimpan template", {
        description:
          error instanceof Error ? error.message : "Coba lagi beberapa saat.",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSave() {
    if (saving) {
      return;
    }
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      toast.error("Nama template belum diisi", {
        description: "Nama template minimal 2 karakter.",
      });
      return;
    }
    if (!background) {
      toast.error("Background belum diunggah", {
        description: "Unggah gambar background sertifikat terlebih dahulu.",
      });
      return;
    }
    if (
      effectiveSelectedIds.length === 1 &&
      certPrefix.trim().length < 3
    ) {
      toast.error("Kode sertifikat belum valid", {
        description: "Awalan kode sertifikat minimal 3 karakter.",
      });
      return;
    }
    if (transferCourses.length > 0) {
      setConfirmTransferOpen(true);
      return;
    }
    void executeSave();
  }

  function handleCenterHorizontal() {
    updateField(selectedField, {
      xPercent: roundPercent((100 - selectedLayout.maxWidthPercent) / 2),
    });
  }

  function handleResetPosition() {
    const defaults = DEFAULT_CERTIFICATE_LAYOUT.fields[selectedField];
    updateField(selectedField, {
      xPercent: defaults.xPercent,
      yPercent: defaults.yPercent,
      maxWidthPercent: defaults.maxWidthPercent,
    });
  }

  const weightOptions = CERTIFICATE_FONT_WEIGHTS[selectedLayout.fontFamily].map(
    (weight) => ({ value: String(weight), label: String(weight) }),
  );

  return (
    <>
      <style>{EDITOR_FONTS_CSS}</style>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[360px_minmax(0,1fr)] xl:items-start">
        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-subtle bg-surface p-4">
            <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
              Pengaturan template
            </h2>
            <div className="mt-3 space-y-3">
              <Input
                label="Nama template"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Contoh: Template Kelas Golang"
                maxLength={120}
                required
              />

              <Switch
                label="Jadikan template default"
                description="Template default diprioritaskan saat admin membuat template baru."
                checked={isDefault}
                onCheckedChange={setIsDefault}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-subtle bg-surface p-4">
            <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
              Kelas pengguna template
            </h2>
            <p className="mb-3 mt-1 text-xs text-muted">
              Satu kelas hanya dapat terhubung ke satu template sertifikat.
            </p>
            <CertificateClassMultiSelect
              courses={courses}
              templateId={currentTemplateId}
              selectedIds={effectiveSelectedIds}
              onSelectionChange={handleCourseSelectionChange}
            />

            <div className="mt-4">
              <Input
                label="Kode sertifikat"
                value={
                  effectiveSelectedIds.length === 1 ? certPrefix : ""
                }
                onChange={(event) => handlePrefixChange(event.target.value)}
                placeholder={
                  effectiveSelectedIds.length === 1
                    ? "Contoh: PZP-GO-2026"
                    : "Diatur per kelas"
                }
                hint={
                  effectiveSelectedIds.length === 1
                    ? `Pratinjau nomor urut ${singleSelectedCourse?.title ?? "kelas"}: ${previewCode}`
                    : "Pilih tepat satu kelas untuk mengubah awalan kode sertifikat kelas tersebut."
                }
                maxLength={30}
                disabled={effectiveSelectedIds.length !== 1}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-subtle bg-surface p-4">
            <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
              Gambar background
            </h2>
            <p className="mt-1 text-xs text-muted">
              Unggah PNG atau JPG kosong. Maksimal 5 MB dan 4096 × 4096 px.
              Kanvas otomatis mengikuti rasio gambar.
            </p>
            <input
              ref={fileInputRef}
              id="certificate-background-upload"
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(event) => void handleUploadBackground(event)}
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="admin"
                size="sm"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus aria-hidden="true" className="h-4 w-4" />
                {uploading
                  ? "Mengunggah..."
                  : background
                    ? "Ganti gambar"
                    : "Unggah gambar"}
              </Button>
              {background && (
                <span className="text-xs font-medium text-ink">
                  {background.bgWidth} × {background.bgHeight} px
                </span>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-subtle bg-surface p-4">
            <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
              Elemen teks otomatis
            </h2>
            <ul className="mt-3 space-y-2">
              {CERTIFICATE_FIELD_KEYS.map((key) => {
                const field = layout.fields[key];
                const isSelected = selectedField === key;
                return (
                  <li
                    key={key}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors",
                      isSelected
                        ? "border-[1.5px] border-ink bg-lime"
                        : "border-subtle bg-cream",
                    )}
                  >
                    <input
                      id={`field-visible-${key}`}
                      type="checkbox"
                      checked={field.visible}
                      onChange={(event) =>
                        updateField(key, { visible: event.target.checked })
                      }
                      className="h-4 w-4 shrink-0 accent-[#182218]"
                      aria-label={`Tampilkan ${CERTIFICATE_FIELD_LABELS[key]}`}
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedField(key)}
                      aria-pressed={isSelected}
                      className="flex min-h-9 flex-1 items-center justify-between gap-2 text-left text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                      <span>{CERTIFICATE_FIELD_LABELS[key]}</span>
                      <span className="text-[11px] font-normal text-muted">
                        {field.visible ? "Tampil" : "Disembunyikan"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-2xl border border-subtle bg-surface p-4">
            <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
              Properti {CERTIFICATE_FIELD_LABELS[selectedField]}
            </h2>
            <div className="mt-3 space-y-3">
              {selectedField === "course" && selectedCourses.length > 1 && (
                <Select
                  label="Pratinjau nama kelas"
                  value={activePreviewCourse?.id ?? ""}
                  onValueChange={handleCoursePreviewChange}
                  options={selectedCourses.map((course) => ({
                    value: course.id,
                    label: `${course.title} (${course.code})`,
                  }))}
                  hint="Default menampilkan nama kelas terpanjang di antara kelas terpilih."
                />
              )}

              <Input
                label="Teks sampel uji"
                value={sampleTexts[selectedField]}
                onChange={(event) =>
                  setSampleTexts((current) => ({
                    ...current,
                    [selectedField]: event.target.value,
                  }))
                }
                placeholder="Coba nama atau teks yang sangat panjang"
                maxLength={500}
              />

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Posisi X (%)"
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={selectedLayout.xPercent}
                  onChange={(event) =>
                    updateField(selectedField, {
                      xPercent: clamp(Number(event.target.value) || 0, 0, 100),
                    })
                  }
                />
                <Input
                  label="Posisi Y (%)"
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={selectedLayout.yPercent}
                  onChange={(event) =>
                    updateField(selectedField, {
                      yPercent: clamp(Number(event.target.value) || 0, 0, 100),
                    })
                  }
                />
              </div>

              <Input
                label="Lebar area maxWidth (%)"
                type="number"
                min={5}
                max={100}
                step={0.1}
                value={selectedLayout.maxWidthPercent}
                onChange={(event) =>
                  updateField(selectedField, {
                    maxWidthPercent: clamp(
                      Number(event.target.value) || 5,
                      5,
                      100,
                    ),
                  })
                }
                hint="Lebar kotak teks relatif terhadap lebar gambar."
              />

              <Input
                label="Ukuran font (px pada lebar asli gambar)"
                type="number"
                min={8}
                max={400}
                step={1}
                value={selectedLayout.fontSizePx}
                onChange={(event) =>
                  updateField(selectedField, {
                    fontSizePx: clamp(
                      Number(event.target.value) || 8,
                      8,
                      400,
                    ),
                  })
                }
                hint="Diskalakan otomatis di kanvas agar hasil PNG 1:1."
              />

              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Jenis font"
                  value={selectedLayout.fontFamily}
                  onValueChange={(value) => {
                    const family = value as CertificateFontFamily;
                    const weights = CERTIFICATE_FONT_WEIGHTS[family];
                    updateField(selectedField, {
                      fontFamily: family,
                      fontWeight: weights[0] ?? 400,
                    });
                  }}
                  options={FONT_OPTIONS}
                />
                <Select
                  label="Ketebalan font"
                  value={String(selectedLayout.fontWeight)}
                  onValueChange={(value) =>
                    updateField(selectedField, {
                      fontWeight: Number(value),
                    })
                  }
                  options={weightOptions}
                />
              </div>

              <div>
                <label
                  htmlFor="certificate-text-color"
                  className="block text-xs font-semibold uppercase tracking-[0.08em] text-muted"
                >
                  Warna teks
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="certificate-text-color"
                    type="color"
                    value={selectedLayout.color}
                    onChange={(event) => {
                      setHexDraft(null);
                      updateField(selectedField, {
                        color: event.target.value.toUpperCase(),
                      });
                    }}
                    className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-subtle bg-surface p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    aria-label="Pilih warna teks"
                  />
                  <Input
                    containerClassName="flex-1"
                    value={hexInput}
                    onChange={(event) => {
                      const value = event.target.value.toUpperCase();
                      setHexDraft({ field: selectedField, value });
                      if (isValidHexColor(value)) {
                        updateField(selectedField, { color: value });
                      }
                    }}
                    onBlur={() => setHexDraft(null)}
                    placeholder="#182218"
                    maxLength={7}
                    aria-label="Kode warna hex"
                  />
                </div>
              </div>

              <Select
                label="Perataan"
                value={selectedLayout.align}
                onValueChange={(value) =>
                  updateField(selectedField, {
                    align: value as CertificateFieldLayout["align"],
                  })
                }
                options={ALIGN_OPTIONS.map((option) => ({ ...option }))}
              />

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCenterHorizontal}
                >
                  <Wand2 aria-hidden="true" className="h-4 w-4" />
                  Tengahkan horizontal
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleResetPosition}
                >
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                  Reset posisi
                </Button>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="admin"
              size="md"
              onClick={() => void handleSave()}
              disabled={saving || uploading}
            >
              <Save aria-hidden="true" className="h-4 w-4" />
              {saving ? "Menyimpan..." : "Simpan template"}
            </Button>
            <Link
              href="/admin/sertifikat?tab=template"
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              Batal
            </Link>
            <Button
              variant="surfaceAdmin"
              size="md"
              onClick={() => void handleDownloadPreview()}
              disabled={downloadingPreview || !background}
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              {downloadingPreview
                ? "Menyiapkan..."
                : "Unduh pratinjau PNG"}
            </Button>
          </div>
        </div>

        <section className="min-w-0 rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-semibold tracking-tight text-ink">
                Kanvas sertifikat
              </h2>
              <p className="text-xs text-muted">
                {background
                  ? `${background.bgWidth} × ${background.bgHeight} px · geser teks untuk memindahkan, tarik ujung kotak untuk mengubah lebar.`
                  : "Unggah gambar background untuk mulai menata teks."}
              </p>
            </div>
            {background && (
              <span className="inline-flex min-h-9 items-center rounded-full border border-ink bg-sand px-3 text-xs font-semibold text-ink">
                {Math.round(stageScale * 100)}% pratinjau
              </span>
            )}
          </div>

          <div
            ref={containerRef}
            className="w-full overflow-hidden rounded-xl border border-subtle bg-cream p-3"
          >
            {!background ? (
              <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-subtle bg-surface p-6 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border-[1.5px] border-ink bg-lime text-ink shadow-hard-sm">
                  <ImagePlus aria-hidden="true" className="h-5 w-5" />
                </span>
                <p className="font-serif text-xl font-semibold tracking-tight text-ink">
                  Belum ada gambar background
                </p>
                <p className="max-w-md text-sm text-muted">
                  Unggah gambar sertifikat kosong berformat PNG atau JPG. Ukuran
                  kanvas dan hasil PNG akan otomatis mengikuti dimensi gambar.
                </p>
              </div>
            ) : backgroundLoadFailed ? (
              <div className="rounded-xl border border-[#a6261e] bg-[#f7dcd8] p-4 text-sm text-[#a6261e]">
                Gambar background gagal dimuat. Coba unggah ulang gambar.
              </div>
            ) : backgroundImage && stageWidth > 0 && stageHeight > 0 ? (
              <div className="flex justify-center">
                <div
                  className="overflow-hidden rounded-lg border-[1.5px] border-ink bg-surface shadow-hard-sm"
                  style={{ width: stageWidth, height: stageHeight }}
                >
                  <Stage
                    ref={stageRef}
                    width={stageWidth}
                    height={stageHeight}
                    onMouseDown={(event) => {
                      if (event.target === event.target.getStage()) {
                        hideGuides();
                      }
                    }}
                  >
                    <Layer>
                      <KonvaImage
                        image={backgroundImage}
                        x={0}
                        y={0}
                        width={stageWidth}
                        height={stageHeight}
                        listening={false}
                      />
                      {CERTIFICATE_FIELD_KEYS.map((key) => {
                        const field = layout.fields[key];
                        if (!field.visible) {
                          return null;
                        }
                        return (
                          <KonvaText
                            key={key}
                            ref={(node) => {
                              textRefs.current[key] = node;
                            }}
                            text={normalizeCertificateFieldText(
                              sampleTexts[key],
                            )}
                            x={(field.xPercent / 100) * stageWidth}
                            y={(field.yPercent / 100) * stageHeight}
                            width={(field.maxWidthPercent / 100) * stageWidth}
                            fontFamily={field.fontFamily}
                            fontStyle={String(field.fontWeight)}
                            fontSize={field.fontSizePx * stageScale}
                            fill={field.color}
                            align={field.align}
                            lineHeight={1.15}
                            wrap="word"
                            draggable
                            onClick={() => setSelectedField(key)}
                            onTap={() => setSelectedField(key)}
                            onDragStart={() => handleDragStart(key)}
                            onDragMove={() => handleDragMove(key)}
                            onDragEnd={() => handleDragEnd(key)}
                            onTransformEnd={() => handleTransformEnd(key)}
                            onMouseDown={() => setSelectedField(key)}
                            onTouchStart={() => setSelectedField(key)}
                          />
                        );
                      })}
                      <Line
                        ref={verticalGuideRef}
                        points={[0, 0, 0, 0]}
                        stroke="#F26444"
                        strokeWidth={1.5}
                        dash={[6, 4]}
                        visible={false}
                        listening={false}
                      />
                      <Line
                        ref={horizontalGuideRef}
                        points={[0, 0, 0, 0]}
                        stroke="#F26444"
                        strokeWidth={1.5}
                        dash={[6, 4]}
                        visible={false}
                        listening={false}
                      />
                      <Transformer
                        ref={transformerRef}
                        rotateEnabled={false}
                        keepRatio={false}
                        flipEnabled={false}
                        enabledAnchors={["middle-left", "middle-right"]}
                        anchorSize={9}
                        anchorStroke="#182218"
                        anchorFill="#B8E356"
                        borderStroke="#F26444"
                        borderDash={[4, 4]}
                        boundBoxFunc={(oldBox, newBox) => {
                          if (Math.abs(newBox.width) < stageWidth * 0.05) {
                            return oldBox;
                          }
                          return newBox;
                        }}
                      />
                    </Layer>
                  </Stage>
                </div>
              </div>
            ) : (
              <div className="flex min-h-[320px] items-center justify-center text-sm text-muted">
                Memuat gambar background...
              </div>
            )}
          </div>
        </section>
      </div>

      <Modal
        open={confirmTransferOpen}
        onOpenChange={(open) => {
          if (!saving) {
            setConfirmTransferOpen(open);
          }
        }}
        title="Konfirmasi pemindahan kelas"
        description="Kelas Draft berikut akan dipindahkan dari template lamanya saat template ini disimpan."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmTransferOpen(false)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button
              variant="admin"
              onClick={() => void executeSave()}
              disabled={saving}
            >
              {saving ? "Menyimpan..." : "Konfirmasi & simpan"}
            </Button>
          </>
        }
      >
        <ul className="space-y-2">
          {transferCourses.map((course) => {
            const policy = getCourseTemplateSelectionPolicy(
              course,
              currentTemplateId,
            );
            return (
              <li
                key={course.id}
                className="rounded-xl border border-[#f3c6c1] bg-[#fbe9e7] px-4 py-3 text-sm"
              >
                <p className="font-medium text-ink">
                  {course.title}{" "}
                  <span className="text-xs font-normal text-muted">
                    ({course.code})
                  </span>
                </p>
                <p className="mt-1 text-xs text-[#7a2b25]">
                  Dipindahkan dari{" "}
                  <strong>{policy.sourceTemplateName}</strong> ke{" "}
                  <strong>{name.trim() || "Template baru"}</strong>
                </p>
              </li>
            );
          })}
        </ul>
      </Modal>
    </>
  );
}
