import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { buildCertificateHtml, type CertificateData } from "./certificate-html";

interface LocalFontSpec {
    family: string;
    weight: number;
    file: string;
}

const LOCAL_FONTS: LocalFontSpec[] = [
    { family: "Playfair Display", weight: 700, file: "playfair-display-700.woff2" },
    { family: "Plus Jakarta Sans", weight: 400, file: "plus-jakarta-sans-400.woff2" },
    { family: "Plus Jakarta Sans", weight: 500, file: "plus-jakarta-sans-500.woff2" },
    { family: "Plus Jakarta Sans", weight: 600, file: "plus-jakarta-sans-600.woff2" },
    { family: "Plus Jakarta Sans", weight: 700, file: "plus-jakarta-sans-700.woff2" },
    { family: "Plus Jakarta Sans", weight: 800, file: "plus-jakarta-sans-800.woff2" },
];

const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024;
const DATA_IMAGE_PATTERN = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i;

let cachedFontCss: string | null = null;
let warnedMissingFonts = false;

export function loadLocalFontCss(): string | undefined {
    if (cachedFontCss !== null) {
        return cachedFontCss || undefined;
    }

    const fontDir = path.join(
        /*turbopackIgnore: true*/ process.cwd(),
        "assets",
        "fonts"
    );
    const blocks: string[] = [];

    for (const spec of LOCAL_FONTS) {
        const filePath = path.join(/*turbopackIgnore: true*/ fontDir, spec.file);
        if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
            if (!warnedMissingFonts) {
                console.warn(
                    `[certificate-pdf] Font lokal tidak ditemukan: ${filePath}. Fallback ke font sistem.`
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
      }`
        );
    }

    cachedFontCss = blocks.join("\n");
    return cachedFontCss || undefined;
}

function detectImageMime(data: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
    if (
        data.length >= 8 &&
        data[0] === 0x89 &&
        data[1] === 0x50 &&
        data[2] === 0x4e &&
        data[3] === 0x47 &&
        data[4] === 0x0d &&
        data[5] === 0x0a &&
        data[6] === 0x1a &&
        data[7] === 0x0a
    ) {
        return "image/png";
    }

    if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
        return "image/jpeg";
    }

    if (
        data.length >= 12 &&
        data.subarray(0, 4).toString("ascii") === "RIFF" &&
        data.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return "image/webp";
    }

    return null;
}

function isInsideAllowedRoot(targetPath: string, root: string) {
    const relative = path.relative(root, targetPath);
    return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function resolveLocalSignaturePath(rawPath: string): string | null {
    if (rawPath.includes("\0") || /^[a-z][a-z0-9+.-]*:/i.test(rawPath) || rawPath.startsWith("//")) {
        return null;
    }

    const projectRoot = path.resolve(/*turbopackIgnore: true*/ process.cwd());
    const candidates = path.isAbsolute(rawPath)
        ? [path.resolve(/*turbopackIgnore: true*/ rawPath)]
        : [
              path.resolve(/*turbopackIgnore: true*/ projectRoot, rawPath),
              path.resolve(
                  /*turbopackIgnore: true*/ projectRoot,
                  rawPath.replace(/^\/+/, "")
              ),
          ];

    for (const resolved of candidates) {
        if (!isInsideAllowedRoot(resolved, projectRoot)) {
            continue;
        }

        try {
            const realRoot = fs.realpathSync(/*turbopackIgnore: true*/ projectRoot);
            const realTarget = fs.realpathSync(/*turbopackIgnore: true*/ resolved);
            if (!isInsideAllowedRoot(realTarget, realRoot)) {
                continue;
            }
            const stats = fs.statSync(/*turbopackIgnore: true*/ realTarget);
            if (!stats.isFile() || stats.size <= 0 || stats.size > MAX_SIGNATURE_BYTES) {
                continue;
            }
            return realTarget;
        } catch {
            continue;
        }
    }

    return null;
}

export function resolveSignatureDataUrl(rawValue?: string): string | undefined {
    const raw = rawValue?.trim();
    if (!raw) {
        return undefined;
    }

    const dataMatch = raw.match(DATA_IMAGE_PATTERN);
    if (dataMatch) {
        const base64 = dataMatch[2].replace(/\s+/g, "");
        if (!base64 || base64.length > Math.ceil((MAX_SIGNATURE_BYTES * 4) / 3) + 4) {
            return undefined;
        }
        const decoded = Buffer.from(base64, "base64");
        if (decoded.length <= 0 || decoded.length > MAX_SIGNATURE_BYTES) {
            return undefined;
        }
        const mime = detectImageMime(decoded);
        if (!mime) {
            return undefined;
        }
        return `data:${mime};base64,${decoded.toString("base64")}`;
    }

    const localPath = resolveLocalSignaturePath(raw);
    if (!localPath) {
        return undefined;
    }

    try {
        const data = fs.readFileSync(/*turbopackIgnore: true*/ localPath);
        if (data.length <= 0 || data.length > MAX_SIGNATURE_BYTES) {
            return undefined;
        }
        const mime = detectImageMime(data);
        if (!mime) {
            return undefined;
        }
        return `data:${mime};base64,${data.toString("base64")}`;
    } catch {
        return undefined;
    }
}

export async function renderCertificatePdfBuffer(
    data: Omit<CertificateData, "fontCss">
): Promise<Buffer> {
    const fontCss = loadLocalFontCss();
    const signerName =
        data.signerName?.trim() || process.env.CERT_SIGNER_NAME?.trim() || "Salim Ramadhan";
    const signerTitle =
        data.signerTitle?.trim() ||
        process.env.CERT_SIGNER_TITLE?.trim() ||
        "Founder, Programmer Zaman Purba";
    const signatureSource =
        data.signatureUrl?.trim() || process.env.CERT_SIGNER_SIGNATURE_PATH?.trim();
    const signatureUrl = resolveSignatureDataUrl(signatureSource);

    if (signatureSource && !signatureUrl) {
        console.warn(
            "[certificate-pdf] Tanda tangan lokal diabaikan karena path atau isi berkas tidak valid."
        );
    }

    const html = buildCertificateHtml({
        ...data,
        signerName,
        signerTitle,
        signatureUrl,
        fontCss,
    });

    const executablePath = process.env.CHROMIUM_EXECUTABLE_PATH?.trim() || undefined;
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
            viewport: { width: 1123, height: 794 },
            deviceScaleFactor: 1,
            javaScriptEnabled: false,
        });

        page = await context.newPage();
        page.setDefaultTimeout(15_000);

        // Blokir seluruh request keluar (anti-SSRF); font, SVG, dan gambar memakai inline/data URI.
        await page.route("**/*", (route) => {
            const reqUrl = route.request().url();
            if (
                reqUrl.startsWith("data:") ||
                reqUrl.startsWith("about:") ||
                reqUrl.startsWith("blob:")
            ) {
                return route.continue();
            }
            blockedExternalRequests += 1;
            return route.abort();
        });

        await page.setContent(html, { waitUntil: "domcontentloaded", timeout: 15_000 });
        await page.evaluate(async () => {
            await document.fonts.ready;
        });

        if (blockedExternalRequests > 0) {
            throw new Error(
                "Render sertifikat mencoba mengakses sumber jaringan eksternal yang tidak diizinkan"
            );
        }

        const pdfBytes = await page.pdf({
            format: "A4",
            landscape: true,
            printBackground: true,
            preferCSSPageSize: true,
            margin: { top: "0", right: "0", bottom: "0", left: "0" },
        });

        return Buffer.from(pdfBytes);
    } finally {
        await page?.close().catch(() => { });
        await context?.close().catch(() => { });
        await browser?.close().catch(() => { });
    }
}
