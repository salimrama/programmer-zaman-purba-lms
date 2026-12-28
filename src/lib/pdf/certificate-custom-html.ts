import { getCertificateFontDefinition } from "@/lib/certificate-fonts";
import {
  CERTIFICATE_FIELD_KEYS,
  normalizeCertificateFieldText,
  parseCertificateLayoutConfig,
  type CertificateFieldKey,
  type CertificateFieldLayout,
} from "@/lib/certificate-template";
import type { CertificateData } from "./certificate-html";

export interface CustomCertificateBackground {
  dataUrl: string;
  width: number;
  height: number;
}

export interface CustomCertificateTemplateLayout {
  bgWidth: number;
  layoutConfig: unknown;
}

export interface BuildCustomCertificateHtmlInput {
  data: Omit<CertificateData, "fontCss">;
  template: CustomCertificateTemplateLayout;
  background: CustomCertificateBackground;
  fontCss?: string;
  fieldTexts?: Partial<Record<CertificateFieldKey, string>>;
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

function formatNumber(value: number): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return String(Number(safeValue.toFixed(3)));
}

function formatPercent(value: number): string {
  return `${formatNumber(value)}%`;
}

function formatPx(value: number): string {
  return `${formatNumber(value)}px`;
}

export function formatCertificateFontFamily(family: string): string {
  const definition = getCertificateFontDefinition(family);
  if (!definition) {
    return "'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif";
  }
  const safeFallback = definition.fallback.replace(/"/g, "'");
  return `'${definition.family}', ${safeFallback}`;
}

function buildFieldCssRule(
  key: CertificateFieldKey,
  layout: CertificateFieldLayout,
  fontScale: number,
) {
  const fontSize = Math.max(8, layout.fontSizePx * fontScale);
  return `    .cert-field-${key} {
      position: absolute;
      box-sizing: border-box;
      left: ${formatPercent(layout.xPercent)};
      top: ${formatPercent(layout.yPercent)};
      width: ${formatPercent(layout.maxWidthPercent)};
      margin: 0;
      padding: 0;
      font-family: ${formatCertificateFontFamily(layout.fontFamily)};
      font-size: ${formatPx(fontSize)};
      font-weight: ${layout.fontWeight};
      color: ${layout.color};
      text-align: ${layout.align};
      line-height: 1.15;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
    }`;
}

export function buildCustomCertificateHtml(
  input: BuildCustomCertificateHtmlInput,
): string {
  const layout = parseCertificateLayoutConfig(input.template.layoutConfig);
  const backgroundWidth = input.background.width;
  const backgroundHeight = input.background.height;
  const templateWidth =
    Number.isFinite(input.template.bgWidth) && input.template.bgWidth > 0
      ? input.template.bgWidth
      : backgroundWidth;
  const fontScale = backgroundWidth / templateWidth;
  const dynamicTexts: Record<CertificateFieldKey, string> = {
    name: normalizeCertificateFieldText(input.data.studentName),
    course: normalizeCertificateFieldText(input.data.courseName),
    code: normalizeCertificateFieldText(input.data.certificateCode),
    date: normalizeCertificateFieldText(input.data.issueDate),
  };

  const fieldStyleRules = CERTIFICATE_FIELD_KEYS.map((key) =>
    buildFieldCssRule(key, layout.fields[key], fontScale),
  ).join("\n");

  const fieldsHtml = CERTIFICATE_FIELD_KEYS.map((key) => {
    const field = layout.fields[key];
    if (!field.visible) {
      return "";
    }
    const rawText = input.fieldTexts?.[key] ?? dynamicTexts[key];
    const safeText = escapeHtml(normalizeCertificateFieldText(rawText ?? ""));
    return `    <div class="cert-field cert-field-${key}">${safeText}</div>`;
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
${fieldStyleRules}
  </style>
</head>
<body>
  <div class="certificate">
${fieldsHtml}
  </div>
</body>
</html>`;
}
