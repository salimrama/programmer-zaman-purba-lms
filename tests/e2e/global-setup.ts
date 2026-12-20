import { execFileSync } from "node:child_process";
import { loadEnvFile } from "./load-env";

/**
 * Rate limit disimpan di memori proses app. Restart container app memberi
 * setiap eksekusi E2E bucket yang bersih tanpa menurunkan proteksi produksi.
 */
export default async function globalSetup() {
  loadEnvFile();
  if (process.env.E2E_SKIP_RESTART === "true") {
    return;
  }

  try {
    execFileSync("docker", ["compose", "restart", "app"], {
      cwd: process.cwd(),
      stdio: "ignore",
    });
  } catch {
    return;
  }

  const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:3000";
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/`);
      if (response.ok) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        return;
      }
    } catch {
      // Container masih mulai.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Aplikasi tidak merespons setelah restart container app.");
}
