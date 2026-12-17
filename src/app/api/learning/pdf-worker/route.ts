import { readFile } from "node:fs/promises";
import path from "node:path";

let cachedWorkerSource: string | null = null;

export async function GET() {
  try {
    if (!cachedWorkerSource) {
      const workerPath = path.join(
        process.cwd(),
        "node_modules",
        "pdfjs-dist",
        "build",
        "pdf.worker.min.mjs",
      );
      cachedWorkerSource = await readFile(workerPath, "utf8");
    }

    return new Response(cachedWorkerSource, {
      status: 200,
      headers: {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Worker PDF tidak ditemukan:", error);
    return new Response("// Worker PDF tidak tersedia", {
      status: 404,
      headers: { "Content-Type": "text/javascript; charset=utf-8" },
    });
  }
}
