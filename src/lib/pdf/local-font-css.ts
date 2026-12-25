import fs from "node:fs";
import path from "node:path";
import { CERTIFICATE_FONTS } from "@/lib/certificate-fonts";

interface LocalFontSpec {
  family: string;
  weight: number;
  file: string;
}

const LOCAL_FONTS: LocalFontSpec[] = CERTIFICATE_FONTS.flatMap((font) =>
  font.weights.map((weightFile) => ({
    family: font.family,
    weight: weightFile.weight,
    file: weightFile.file,
  })),
);

let cachedFontCss: string | null = null;
let warnedMissingFonts = false;

export function loadLocalFontCss(): string | undefined {
  if (cachedFontCss !== null) {
    return cachedFontCss || undefined;
  }

  const fontDir = path.join(
    /*turbopackIgnore: true*/ process.cwd(),
    "assets",
    "fonts",
  );
  const blocks: string[] = [];

  for (const spec of LOCAL_FONTS) {
    const filePath = path.join(/*turbopackIgnore: true*/ fontDir, spec.file);
    if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      if (!warnedMissingFonts) {
        console.warn(
          `[certificate-render] Font lokal tidak ditemukan: ${filePath}. Fallback ke font sistem.`,
        );
        warnedMissingFonts = true;
      }
      continue;
    }

    const base64 = fs
      .readFileSync(/*turbopackIgnore: true*/ filePath)
      .toString("base64");
    blocks.push(
      `@font-face {
        font-family: "${spec.family}";
        font-style: normal;
        font-weight: ${spec.weight};
        font-display: block;
        src: url("data:font/woff2;base64,${base64}") format("woff2");
      }`,
    );
  }

  cachedFontCss = blocks.join("\n");
  return cachedFontCss || undefined;
}
