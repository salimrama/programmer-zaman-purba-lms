import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
} from "playwright-core";
import { getCertificateFontDefinition } from "@/lib/certificate-fonts";
import {
  CERTIFICATE_FIELD_KEYS,
  normalizeCertificateFieldText,
  parseCertificateLayoutConfig,
  type CertificateFieldKey,
} from "@/lib/certificate-template";
import {
  detectSupportedImageMime,
  parseImageDimensions,
} from "@/lib/image-dimensions";
import { readStorageFile } from "@/lib/storage";
import {
  buildCertificateHtml,
  type CertificateData,
} from "./certificate-html";
import { loadLocalFontCss } from "./render-certificate-pdf";

export const DEFAULT_CERTIFICATE_IMAGE_WIDTH = 1123;
export const DEFAULT_CERTIFICATE_IMAGE_HEIGHT = 794;

export interface CertificateImageTemplateInput {
  bgImagePath: string;
  bgWidth: number;
  bgHeight: number;
  layoutConfig: unknown;
}

export interface RenderCertificateImageInput {
  data: Omit<CertificateData, "fontCss">;
  template?: CertificateImageTemplateInput | null;
  fieldTexts?: Partial<Record<CertificateFieldKey, string>>;
}

export interface RenderedCertificateImage {
  pngBytes: Buffer;
  width: number;
  height: number;
  mimeType: "image/png";
  usedCustomTemplate: boolean;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return char;
    }
  });
}

function fontFallback(family: string) {
  const definition = getCertificateFontDefinition(family);
  if (!definition) {
    return `"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
  }
  return `"${definition.family}", ${definition.fallback}`;
}

interface LoadedTemplateBackground {
  dataUrl: string;
  width: number;
  height: number;
}

async function loadTemplateBackground(
  template: CertificateImageTemplateInput,
): Promise<LoadedTemplateBackground> {
  if (
    !template.bgImagePath.startsWith("templates/") ||
    !Number.isInteger(template.bgWidth) ||
    !Number.isInteger(template.bgHeight) ||
    template.bgWidth <= 0 ||
    template.bgHeight <= 0 ||
    template.bgWidth > 4096 ||
    template.bgHeight > 4096
  ) {
    console.error(
      "[certificate-image] Konfigurasi background template tidak valid:",
      {
        bgImagePath: template.bgImagePath,
        bgWidth: template.bgWidth,
        bgHeight: template.bgHeight,
      },
    );
    throw new Error("Konfigurasi background template sertifikat tidak valid");
  }

  let buffer: Buffer;
  try {
    buffer = await readStorageFile(template.bgImagePath);
  } catch (error) {
    console.error(
      "[certificate-image] Gagal membaca background template:",
      template.bgImagePath,
      error,
    );
    throw new Error(
      "Gambar background template sertifikat tidak dapat dibaca dari penyimpanan",
    );
  }

  const mimeType = detectSupportedImageMime(buffer);
  const dimensions = parseImageDimensions(buffer);
  if (!mimeType || !dimensions) {
    console.error(
      "[certificate-image] Format gambar background template tidak valid:",
      template.bgImagePath,
    );
    throw new Error(
      "Format gambar background template sertifikat tidak valid. Gunakan PNG atau JPG asli.",
    );
  }

  return {
    dataUrl: `data:${mimeType};base64,${buffer.toString("base64")}`,
    width: dimensions.width,
    height: dimensions.height,
  };
}

function buildCustomCertificateHtml(input: {
  data: Omit<CertificateData, "fontCss">;
  template: CertificateImageTemplateInput;
  background: LoadedTemplateBackground;
  fontCss?: string;
  fieldTexts?: Partial<Record<CertificateFieldKey, string>>;
}) {
  const layout = parseCertificateLayoutConfig(input.template.layoutConfig);
  const backgroundWidth = input.background.width;
  const backgroundHeight = input.background.height;
  const fontScale = backgroundWidth / input.template.bgWidth;
  const dynamicTexts: Record<CertificateFieldKey, string> = {
    name: normalizeCertificateFieldText(input.data.studentName),
    course: normalizeCertificateFieldText(input.data.courseName),
    code: normalizeCertificateFieldText(input.data.certificateCode),
    date: normalizeCertificateFieldText(input.data.issueDate),
  };

  const fieldsHtml = CERTIFICATE_FIELD_KEYS.map((key) => {
    const field = layout.fields[key];
    if (!field.visible) {
      return "";
    }
    const rawText = input.fieldTexts?.[key] ?? dynamicTexts[key];
    const safeText = escapeHtml(normalizeCertificateFieldText(rawText ?? ""));
    const fontSize = Math.max(8, field.fontSizePx * fontScale);
    return `<div class="cert-field" style="left:${field.xPercent}%;top:${field.yPercent}%;width:${field.maxWidthPercent}%;font-family:${fontFallback(field.fontFamily)};font-size:${fontSize}px;font-weight:${field.fontWeight};color:${field.color};text-align:${field.align};">${safeText}</div>`;
  })
    .filter(Boolean)
    .join("\n");

  const fontStyleBlock = input.fontCss
    ? `<style>${input.fontCss}</style>`
    : "";

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=${backgroundWidth}, initial-scale=1.0" />
  <title>Sertifikat</title>
  ${fontStyleBlock}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${backgroundWidth}px;
      height: ${backgroundHeight}px;
      overflow: hidden;
      background: #FAF9F5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .certificate {
      position: relative;
      width: ${backgroundWidth}px;
      height: ${backgroundHeight}px;
      overflow: hidden;
      background-image: url("${input.background.dataUrl}");
      background-size: ${backgroundWidth}px ${backgroundHeight}px;
      background-position: center;
      background-repeat: no-repeat;
    }
    .cert-field {
      position: absolute;
      line-height: 1.15;
      white-space: normal;
      overflow-wrap: anywhere;
      word-break: break-word;
      padding: 0;
      margin: 0;
    }
  </style>
</head>
<body>
  <div class="certificate">
    ${fieldsHtml}
  </div>
</body>
</html>`;
}

async function renderCertificatePngBufferOnce(
  input: RenderCertificateImageInput,
): Promise<RenderedCertificateImage> {
  const fontCss = loadLocalFontCss();
  let width = DEFAULT_CERTIFICATE_IMAGE_WIDTH;
  let height = DEFAULT_CERTIFICATE_IMAGE_HEIGHT;
  let html: string;
  let usedCustomTemplate = false;

  const background = input.template
    ? await loadTemplateBackground(input.template)
    : null;

  if (input.template && background) {
    width = background.width;
    height = background.height;
    usedCustomTemplate = true;
    html = buildCustomCertificateHtml({
      data: input.data,
      template: input.template,
      background,
      fontCss,
      fieldTexts: input.fieldTexts,
    });
  } else {
    html = buildCertificateHtml({
      ...input.data,
      fontCss,
    });
  }

  const executablePath =
    process.env.CHROMIUM_EXECUTABLE_PATH?.trim() || undefined;
  let browser: Browser | null = null;
  let context: BrowserContext | null = null;
  let page: Page | null = null;
  let blockedExternalRequests = 0;

  try {
    browser = await chromium.launch({
      headless: true,
      executablePath,
      timeout: 15_000,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--font-render-hinting=none",
      ],
    });

    context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
      javaScriptEnabled: false,
    });

    page = await context.newPage();
    page.setDefaultTimeout(15_000);

    await page.route("**/*", (route) => {
      const requestUrl = route.request().url();
      if (
        requestUrl.startsWith("data:") ||
        requestUrl.startsWith("about:")
      ) {
        return route.continue();
      }
      blockedExternalRequests += 1;
      return route.abort();
    });

    await page.setContent(html, {
      waitUntil: "domcontentloaded",
      timeout: 15_000,
    });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    if (blockedExternalRequests > 0) {
      throw new Error(
        "Render sertifikat mencoba mengakses sumber jaringan eksternal yang tidak diizinkan",
      );
    }

    const screenshot = await page.screenshot({
      type: "png",
      fullPage: false,
    });
    const pngBytes = Buffer.from(screenshot);
    if (
      pngBytes.length < 8 ||
      pngBytes[0] !== 0x89 ||
      pngBytes[1] !== 0x50 ||
      pngBytes[2] !== 0x4e ||
      pngBytes[3] !== 0x47
    ) {
      throw new Error("Berkas PNG sertifikat yang dihasilkan tidak valid");
    }

    return {
      pngBytes,
      width,
      height,
      mimeType: "image/png",
      usedCustomTemplate,
    };
  } finally {
    await page?.close().catch(() => undefined);
    await context?.close().catch(() => undefined);
    await browser?.close().catch(() => undefined);
  }
}

export async function renderCertificatePngBuffer(
  input: RenderCertificateImageInput,
): Promise<RenderedCertificateImage> {
  try {
    return await renderCertificatePngBufferOnce(input);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isTransientScreenshotError =
      message.includes("Page.captureScreenshot") ||
      message.includes("Unable to capture screenshot");
    if (!isTransientScreenshotError) {
      throw error;
    }
    console.warn(
      "[certificate-image] Screenshot Chromium gagal sementara, mencoba render ulang sekali.",
    );
    return renderCertificatePngBufferOnce(input);
  }
}
