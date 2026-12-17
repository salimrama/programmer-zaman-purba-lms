export interface CertificateData {
    studentName: string;
    courseName: string;
    issueDate: string; // contoh: "17 Desember 2026"
    certificateCode: string; // contoh: "PZP-GO-2026-0001"
    signerName?: string; // default: "Salim Ramadhan"
    signerTitle?: string; // default: "Founder, Programmer Zaman Purba"
    signatureUrl?: string; // opsional: data URI PNG/JPG/WEBP base64 atau path relatif aman
    fontCss?: string; // opsional: @font-face lokal base64 untuk render offline di Docker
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

function sanitizeImageUrl(url?: string): string | null {
    if (!url) return null;
    const trimmed = url.trim();
    if (!trimmed) return null;

    const isSafeDataImage =
        /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
    const isSafeHttpUrl = /^https?:\/\/[^\s"'<>]+$/i.test(trimmed);
    const isSafeRelativePath = /^\/(?!\/)[^\s"'<>]*$/.test(trimmed);

    if (isSafeDataImage || isSafeHttpUrl || isSafeRelativePath) {
        return escapeHtml(trimmed);
    }
    return null;
}

export function getStudentNameFontSize(name: string): number {
    const len = name.trim().length;
    if (len <= 22) return 64;
    if (len <= 30) return 52;
    if (len <= 40) return 42;
    return 34;
}

export function getCourseNameFontSize(title: string): number {
    const len = title.trim().length;
    if (len <= 30) return 38;
    if (len <= 44) return 32;
    if (len <= 60) return 27;
    return 23;
}

function generateScallopedSealPath(
    cx = 50,
    cy = 50,
    points = 32,
    outerR = 46,
    innerR = 41
): string {
    const total = points * 2;
    const coords: string[] = [];
    for (let i = 0; i < total; i++) {
        const angle = (Math.PI * i) / points - Math.PI / 2;
        const radius = i % 2 === 0 ? outerR : innerR;
        const x = (cx + radius * Math.cos(angle)).toFixed(2);
        const y = (cy + radius * Math.sin(angle)).toFixed(2);
        coords.push(`${x},${y}`);
    }
    return coords.join(" ");
}

function generateWavePaths(
    startY: number,
    count: number,
    gap: number,
    amplitude: number,
    phaseShift: number
): string {
    const paths: string[] = [];
    for (let i = 0; i < count; i++) {
        const y = startY + i * gap;
        const offset = i * phaseShift;
        const d = `M -20 ${y} C 220 ${y - amplitude + offset}, 420 ${y + amplitude * 1.15}, 640 ${y + offset * 0.6} C 860 ${y - amplitude * 1.1}, 1020 ${y + amplitude * 0.9}, 1150 ${y - amplitude * 0.45}`;
        paths.push(
            `<path d="${d}" fill="none" stroke="#C6D1C9" stroke-width="1" opacity="0.62" />`
        );
    }
    return paths.join("\n");
}

export function buildCertificateHtml(data: CertificateData): string {
    const studentName = escapeHtml(data.studentName.trim());
    const courseName = escapeHtml(data.courseName.trim());
    const issueDate = escapeHtml(data.issueDate.trim());
    const certificateCode = escapeHtml(data.certificateCode.trim());
    const signerName = escapeHtml((data.signerName ?? "Salim Ramadhan").trim());
    const signerTitle = escapeHtml(
        (data.signerTitle ?? "Founder, Programmer Zaman Purba").trim()
    );
    const safeSignatureUrl = sanitizeImageUrl(data.signatureUrl);

    const nameFontSize = getStudentNameFontSize(data.studentName);
    const courseFontSize = getCourseNameFontSize(data.courseName);
    const sealPoints = generateScallopedSealPath(50, 50, 32, 46, 41);
    const topWaves = generateWavePaths(30, 10, 8.5, 34, 2.2);
    const bottomWaves = generateWavePaths(668, 12, 8.5, 28, -2.0);

    const fontStyleBlock = data.fontCss ? `<style>${data.fontCss}</style>` : "";

    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sertifikat - ${studentName}</title>
  ${fontStyleBlock}
  <style>
    @page {
      size: A4 landscape;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html,
    body {
      width: 297mm;
      height: 210mm;
      overflow: hidden;
      background: #FAF9F5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
    }

    .certificate {
      position: relative;
      width: 297mm;
      height: 210mm;
      background-color: #FAF9F5;
      overflow: hidden;
    }

    .bg-layer {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    .content {
      position: relative;
      z-index: 2;
      width: 100%;
      height: 100%;
      padding: 17mm 24mm 15mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
    }

    .header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 7mm;
      margin-top: 2mm;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
    }

    .brand-icon {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      background: #182218;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .brand-icon-inner {
      width: 14px;
      height: 14px;
      border-radius: 3px;
      background: #B8E356;
    }

    .brand-name {
      font-size: 20px;
      font-weight: 800;
      color: #182218;
      letter-spacing: -0.015em;
    }

    .title {
      font-family: "Playfair Display", Georgia, serif;
      font-size: 48px;
      font-weight: 700;
      color: #0F4A33;
      letter-spacing: 0.03em;
      line-height: 1.1;
      text-transform: uppercase;
    }

    .body {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-top: 1mm;
    }

    .label-given {
      font-size: 12px;
      font-weight: 700;
      color: #182218;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      margin-bottom: 5mm;
    }

    .student-name {
      font-family: "Playfair Display", Georgia, serif;
      font-size: ${nameFontSize}px;
      font-weight: 700;
      color: #182218;
      line-height: 1.12;
      max-width: 225mm;
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    .name-divider-wrap {
      position: relative;
      width: 148mm;
      height: 1px;
      background: #B6BFB8;
      margin: 5.5mm auto 7mm;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .name-divider-accent {
      position: absolute;
      width: 14mm;
      height: 5px;
      background: #A9DF43;
      border-radius: 2px;
    }

    .statement {
      font-size: 17px;
      font-weight: 400;
      color: #48514A;
      line-height: 1.4;
      margin-bottom: 4.5mm;
    }

    .course-name {
      font-family: "Playfair Display", Georgia, serif;
      font-size: ${courseFontSize}px;
      font-weight: 700;
      color: #182218;
      line-height: 1.2;
      max-width: 215mm;
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    .footer-area {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      margin-bottom: 1mm;
    }

    .footer-divider {
      width: 100%;
      height: 1px;
      background: #B6BFB8;
      margin-bottom: 7mm;
    }

    .footer-row {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      padding: 0 3mm;
    }

    .meta-left {
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 4mm;
    }

    .meta-item {
      display: flex;
      flex-direction: column;
      gap: 1.2mm;
    }

    .meta-label {
      font-size: 10.5px;
      font-weight: 700;
      color: #182218;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .meta-value-date {
      font-size: 18px;
      font-weight: 600;
      color: #182218;
      line-height: 1.2;
    }

    .meta-value-code {
      font-size: 15px;
      font-weight: 500;
      color: #182218;
      letter-spacing: 0.02em;
      line-height: 1.2;
      font-variant-numeric: tabular-nums;
    }

    .sign-right {
      display: flex;
      align-items: flex-end;
      gap: 7mm;
      padding-right: 12mm;
    }

    .signatory {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      text-align: left;
      min-width: 56mm;
    }

    .signature-slot {
      height: 12mm;
      display: flex;
      align-items: flex-end;
      margin-bottom: 1.5mm;
    }

    .signature-img {
      max-height: 12mm;
      max-width: 48mm;
      object-fit: contain;
    }

    .signature-line {
      width: 56mm;
      height: 1px;
      background: #182218;
      margin-bottom: 2.2mm;
    }

    .signer-name {
      font-size: 16.5px;
      font-weight: 700;
      color: #182218;
      line-height: 1.2;
    }

    .signer-title {
      font-size: 12.5px;
      font-weight: 400;
      color: #555E57;
      line-height: 1.3;
      margin-top: 0.8mm;
    }

    .seal {
      width: 23mm;
      height: 23mm;
      flex-shrink: 0;
      margin-bottom: -1mm;
    }
  </style>
</head>
<body>
  <div class="certificate">
    <svg class="bg-layer" viewBox="0 0 1123 794" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <g>${topWaves}</g>
      <g>${bottomWaves}</g>

      <rect x="28" y="26" width="1067" height="742" fill="none" stroke="#124D33" stroke-width="2" />

      <g>
        <polygon points="0,0 226,0 148,96 0,218" fill="#0B3324" />
        <polygon points="0,0 92,0 64,76 0,132" fill="#12422F" />
        <polygon points="92,0 162,0 114,76 64,76" fill="#236E47" />
        <polygon points="162,0 226,0 148,96 114,76" fill="#5D9E4E" />
        <polygon points="0,0 64,76 0,132" fill="#1E6844" />
        <polygon points="114,76 162,0 148,96" fill="#2C794B" />
        <polygon points="0,132 64,76 114,76 148,96 0,218" fill="#0D3A29" />
      </g>

      <g>
        <polygon points="1123,794 824,794 990,655 1123,554" fill="#0C3224" />
        <polygon points="824,794 934,794 990,655" fill="#77B64A" />
        <polygon points="934,794 1020,794 990,655" fill="#1E6B44" />
        <polygon points="1123,554 990,655 1042,724 1123,662" fill="#144E36" />
        <polygon points="1123,554 990,655 1068,618" fill="#2D7B4E" opacity="0.72" />
        <polygon points="1020,794 1123,794 1042,724 990,655" fill="#0D3928" />
        <polygon points="1042,724 1123,794 1123,662" fill="#08241A" />
      </g>
    </svg>

    <div class="content">
      <div class="header">
        <div class="brand">
          <div class="brand-icon"><div class="brand-icon-inner"></div></div>
          <span class="brand-name">Programmer Zaman Purba</span>
        </div>
        <h1 class="title">Sertifikat Kelulusan</h1>
      </div>

      <div class="body">
        <div class="label-given">Diberikan kepada</div>
        <div class="student-name">${studentName}</div>
        <div class="name-divider-wrap">
          <span class="name-divider-accent"></span>
        </div>
        <p class="statement">telah berhasil menyelesaikan seluruh materi dan evaluasi pada kelas</p>
        <div class="course-name">${courseName}</div>
      </div>

      <div class="footer-area">
        <div class="footer-divider"></div>
        <div class="footer-row">
          <div class="meta-left">
            <div class="meta-item">
              <span class="meta-label">Tanggal terbit</span>
              <span class="meta-value-date">${issueDate}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">Kode sertifikat</span>
              <span class="meta-value-code">${certificateCode}</span>
            </div>
          </div>

          <div class="sign-right">
            <div class="signatory">
              <div class="signature-slot">
                ${safeSignatureUrl ? `<img class="signature-img" src="${safeSignatureUrl}" alt="Tanda tangan ${signerName}" />` : ""}
              </div>
              <div class="signature-line"></div>
              <div class="signer-name">${signerName}</div>
              <div class="signer-title">${signerTitle}</div>
            </div>

            <svg class="seal" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-label="Terverifikasi">
              <defs>
                <linearGradient id="sealGold" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#F5DF77" />
                  <stop offset="55%" stop-color="#D7B442" />
                  <stop offset="100%" stop-color="#B9932B" />
                </linearGradient>
              </defs>
              <polygon points="${sealPoints}" fill="url(#sealGold)" stroke="#7E661C" stroke-width="1.3" stroke-linejoin="round" />
              <circle cx="50" cy="50" r="35" fill="none" stroke="#8C7220" stroke-width="1" />
              <circle cx="50" cy="50" r="24" fill="#BFE65A" stroke="#182218" stroke-width="1.6" />
              <path d="M39.5 50.5 L46.5 57.5 L61 42.5" fill="none" stroke="#182218" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}