import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { isStorageFileNotFoundError } from "@/lib/storage";

export interface ConvertOfficeOptions {
  timeoutMs?: number;
}

export async function convertOfficeBufferToPdf(
  input: Buffer,
  extension: string,
  options: ConvertOfficeOptions = {},
): Promise<Buffer> {
  const normalizedExtension = extension.toLowerCase().replace(/^\./, "");
  if (normalizedExtension !== "ppt" && normalizedExtension !== "pptx") {
    throw new Error("Format file harus .ppt atau .pptx");
  }

  const timeoutMs = options.timeoutMs ?? 120_000;
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "pzp-slide-"));
  const outDir = path.join(workDir, "out");
  const profileDir = path.join(workDir, "profile");
  const inputName = `materi.${normalizedExtension}`;
  const inputPath = path.join(workDir, inputName);
  const expectedPdfPath = path.join(outDir, "materi.pdf");

  try {
    await fs.mkdir(outDir, { recursive: true });
    await fs.mkdir(profileDir, { recursive: true });
    await fs.writeFile(inputPath, input);

    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        "soffice",
        [
          "--headless",
          "--norestore",
          "--nolockcheck",
          `-env:UserInstallation=file://${profileDir}`,
          "--convert-to",
          "pdf",
          "--outdir",
          outDir,
          inputPath,
        ],
        {
          stdio: ["ignore", "pipe", "pipe"],
          detached: true,
        },
      );

      let stderr = "";
      let stdout = "";
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            if (child.pid) {
              process.kill(-child.pid, "SIGKILL");
            }
          } catch {
            child.kill("SIGKILL");
          }
          reject(
            new Error(
              "Konversi slide melebihi batas waktu. Coba file yang lebih kecil.",
            ),
          );
        }
      }, timeoutMs);

      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      child.on("error", (error: NodeJS.ErrnoException) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        if (error.code === "ENOENT") {
          reject(
            new Error(
              "LibreOffice (soffice) tidak tersedia di server. Pastikan paket LibreOffice sudah terpasang.",
            ),
          );
          return;
        }
        reject(new Error(`Gagal menjalankan konversi slide: ${error.message}`));
      });

      child.on("close", (code) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        if (code !== 0) {
          const detail = stderr.trim() || stdout.trim();
          reject(
            new Error(
              detail
                ? `Konversi slide gagal: ${detail}`
                : "Konversi slide gagal. Pastikan file .ppt atau .pptx dapat dibuka.",
            ),
          );
          return;
        }
        resolve();
      });
    });

    let pdfBuffer: Buffer;
    try {
      pdfBuffer = await fs.readFile(expectedPdfPath);
    } catch (error) {
      if (!isStorageFileNotFoundError(error)) {
        console.error(
          "[slide-converter] Gagal membaca PDF hasil konversi:",
          error,
        );
      }
      throw new Error(
        "File PDF hasil konversi tidak ditemukan. Periksa kembali berkas presentasi.",
      );
    }

    if (pdfBuffer.byteLength === 0) {
      throw new Error("File PDF hasil konversi kosong.");
    }

    return pdfBuffer;
  } finally {
    try {
      await fs.rm(workDir, { recursive: true, force: true });
    } catch (error) {
      console.error(
        "[slide-converter] Gagal membersihkan direktori sementara:",
        error,
      );
    }
  }
}

export async function countPdfPages(pdfBuffer: Buffer): Promise<number> {
  try {
    const document = await PDFDocument.load(pdfBuffer, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    return document.getPageCount();
  } catch {
    throw new Error("File PDF tidak dapat dibaca. Pastikan berkas PDF valid.");
  }
}
