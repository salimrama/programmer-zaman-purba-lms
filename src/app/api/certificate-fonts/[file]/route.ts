import { readFile } from "node:fs/promises";
import path from "node:path";

const ALLOWED_FONTS = new Set([
  "playfair-display-700.woff2",
  "plus-jakarta-sans-400.woff2",
  "plus-jakarta-sans-500.woff2",
  "plus-jakarta-sans-600.woff2",
  "plus-jakarta-sans-700.woff2",
  "plus-jakarta-sans-800.woff2",
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> },
) {
  const { file } = await context.params;
  if (!ALLOWED_FONTS.has(file)) {
    return new Response("Font tidak ditemukan", { status: 404 });
  }
  try {
    const fontPath = path.join(
      process.cwd(),
      "assets",
      "fonts",
      file,
    );
    const buffer = await readFile(fontPath);
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "font/woff2",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Font tidak ditemukan", { status: 404 });
  }
}
