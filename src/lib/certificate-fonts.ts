export interface CertificateFontWeightFile {
  weight: number;
  file: string;
}

export interface CertificateFontDefinition {
  family: string;
  category: "serif" | "sans" | "script" | "mono";
  fallback: string;
  weights: readonly CertificateFontWeightFile[];
}

export const CERTIFICATE_FONTS = [
  {
    family: "Playfair Display",
    category: "serif",
    fallback: "Georgia, serif",
    weights: [{ weight: 700, file: "playfair-display-700.woff2" }],
  },
  {
    family: "Plus Jakarta Sans",
    category: "sans",
    fallback: "ui-sans-serif, system-ui, -apple-system, sans-serif",
    weights: [
      { weight: 400, file: "plus-jakarta-sans-400.woff2" },
      { weight: 500, file: "plus-jakarta-sans-500.woff2" },
      { weight: 600, file: "plus-jakarta-sans-600.woff2" },
      { weight: 700, file: "plus-jakarta-sans-700.woff2" },
      { weight: 800, file: "plus-jakarta-sans-800.woff2" },
    ],
  },
  {
    family: "Tinos",
    category: "serif",
    fallback: '"Times New Roman", Times, serif',
    weights: [
      { weight: 400, file: "tinos-400.woff2" },
      { weight: 700, file: "tinos-700.woff2" },
    ],
  },
  {
    family: "Lora",
    category: "serif",
    fallback: 'Georgia, "Times New Roman", serif',
    weights: [
      { weight: 400, file: "lora-400.woff2" },
      { weight: 600, file: "lora-600.woff2" },
      { weight: 700, file: "lora-700.woff2" },
    ],
  },
  {
    family: "Great Vibes",
    category: "script",
    fallback: '"Brush Script MT", cursive',
    weights: [{ weight: 400, file: "great-vibes-400.woff2" }],
  },
  {
    family: "JetBrains Mono",
    category: "mono",
    fallback: "ui-monospace, SFMono-Regular, Menlo, monospace",
    weights: [
      { weight: 400, file: "jetbrains-mono-400.woff2" },
      { weight: 700, file: "jetbrains-mono-700.woff2" },
    ],
  },
] as const satisfies readonly CertificateFontDefinition[];

export type CertificateFontFamily =
  (typeof CERTIFICATE_FONTS)[number]["family"];

export const CERTIFICATE_FONT_FAMILIES = CERTIFICATE_FONTS.map(
  (font) => font.family,
) as readonly CertificateFontFamily[];

export const CERTIFICATE_FONT_WEIGHTS = Object.fromEntries(
  CERTIFICATE_FONTS.map((font) => [
    font.family,
    font.weights.map((item) => item.weight),
  ]),
) as unknown as Record<CertificateFontFamily, readonly number[]>;

export const CERTIFICATE_FONT_FILES = new Set<string>(
  CERTIFICATE_FONTS.flatMap((font) => font.weights.map((item) => item.file)),
);

export function getCertificateFontDefinition(
  family: string,
): CertificateFontDefinition | undefined {
  return CERTIFICATE_FONTS.find((font) => font.family === family);
}

export function isCertificateFontFamily(
  value: string,
): value is CertificateFontFamily {
  return (CERTIFICATE_FONT_FAMILIES as readonly string[]).includes(value);
}
