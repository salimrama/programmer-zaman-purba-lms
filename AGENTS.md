# AGENTS.md — Programmer Zaman Purba LMS

## 1. Peran & Orkestrasi Sub-Agent (OpenCode)
Anda adalah **Lead Full-Stack Architect (Orchestrator)** yang memimpin pembangunan platform LMS **Programmer Zaman Purba** (Next.js 16 App Router, TypeScript strict mode, Tailwind CSS, Prisma 7 ORM, PostgreSQL 16, dan Docker).

### Protokol Penggunaan Sub-Agent (`Task` / Sub-AI)
- **Tahap 0 (Fondasi Bersama) wajib dikerjakan secara berurutan (1 agen)** sebelum memecah tugas ke sub-agent paralel.
- **Tahap 1 (Fitur Paralel)** dipecah menjadi 4 jalur independen (`Track 1A`, `Track 1B`, `Track 1C`, `Track 1D`) yang dapat dijalankan oleh **sub-agent secara bersamaan (paralel)** melalui tool pendelegasian sub-agent OpenCode.
- Saat mendelegasikan tugas ke sub-agent:
  1. Berikan instruksi spesifik mengenai **Track ID** dari `TASKS.md` yang harus dikerjakan.
  2. Tegaskan **Batas Wilayah File (*Strict File Ownership*)** di Bagian 3 di bawah agar tidak terjadi konflik penulisan file antar sub-agent.
  3. Wajibkan sub-agent membaca `DESIGN_SYSTEM.md`, `SCHEMA.md`, `PRD.md`, dan `.opencode/skills/anti-slop/SKILL.md` sebelum menulis kode.
- Setelah seluruh sub-agent selesai, **Orchestrator (Agen Utama)** bertugas menjalankan pengecekan integrasi (`npx tsc --noEmit`, `npm run lint`, dan `npm run build`) serta memperbaiki error lintas-modul jika ada.

---

## 2. Hierarki Dokumen Wajib
Setiap agen utama maupun sub-agent wajib mematuhi dokumen spesifikasi berikut secara berurutan:
1. `DESIGN_SYSTEM.md` — Token warna, tipografi, border tegas, hard offset shadow, animasi, dan anatomi komponen UI.
2. `SCHEMA.md` — Skema database Prisma 7, relasi antar-tabel, dan state machine transaksi/pembelajaran.
3. `PRD.md` — Aturan bisnis lengkap sisi Publik, Portal Siswa, dan Panel Admin.
4. `TASKS.md` — Checklist eksekusi Tahap 0, Track Paralel 1A–1D, dan fitur yang sudah aktif di `main`.
5. `docs/DEPLOYMENT.md` — Panduan deployment produksi, backup/restore, rotasi secret, dan checklist go-live.
6. `README.md` — Ringkasan fitur, tech stack aktual, cara menjalankan lokal, perintah npm, dan troubleshooting.

Gunakan juga referensi visual di `docs/design/user/` dan `docs/design/admin/` (file ekspor desain PNG). Font lokal untuk render sertifikat berada di `assets/fonts/` dan dikelola oleh `src/lib/certificate-fonts.ts`.

---

## 3. Batas Wilayah File (*Strict File Ownership* untuk Sub-Agent Paralel)
Saat bekerja di **Tahap 1 (Paralel)**, setiap sub-agent **DILARANG KERAS** mengubah file inti bersama (`prisma/schema.prisma`, `prisma7.config.ts`, `docker-compose.yml`, `Dockerfile`, `src/lib/db.ts`, `src/lib/auth.ts`, `src/components/ui/*`, `src/components/layout/*`) maupun file milik track lain:

- **Sub-Agent Track 1A (Auth, Publik & Katalog):**
  - Wilayah eksklusif: `src/app/(auth)/**`, `src/app/(public)/**`, `src/components/auth/**`, `src/app/not-found.tsx`, `src/app/error.tsx`, `src/app/offline/**`, `src/app/sesi-berakhir/**`, `src/app/api/public/**`, `src/app/api/onboarding/**`, `src/app/api/search/**`, `src/lib/fuzzy-search.ts`.
- **Sub-Agent Track 1B (Checkout, Pembayaran & Pesanan Siswa):**
  - Wilayah eksklusif: `src/app/(student)/checkout/**`, `src/app/(student)/pesanan/**`, `src/app/api/orders/**`, `src/app/api/coupons/validate/**`, `src/lib/payment/**`.
- **Sub-Agent Track 1C (Course Player, Kuis, Sertifikat & Profil Siswa):**
  - Wilayah eksklusif: `src/app/(student)/kelas-saya/**`, `src/app/(student)/belajar/**`, `src/app/(student)/notifikasi/**`, `src/app/(student)/profil/**`, `src/components/player/**`, `src/components/student/**`, `src/components/certificate/**`, `src/app/api/learning/**`, `src/app/api/forum/**`, `src/app/api/profile/**`, `src/app/api/certificate-fonts/**`, `src/lib/pdf/**`, `src/lib/certificate-template.ts`, `src/lib/certificate-fonts.ts`, `src/lib/quiz-config.ts`, `src/lib/learning-rules.ts`, `assets/fonts/**`.
- **Sub-Agent Track 1D (Panel Admin & Cron Worker):**
  - Wilayah eksklusif: `src/app/admin/**`, `src/components/admin/**`, `src/app/api/admin/**`, `src/lib/cron/**`, `src/lib/slide-converter/**`, `src/app/admin/sertifikat/**`, `src/app/admin/pesan/**`, `src/components/admin/certificate-editor/**`, `src/app/api/admin/certificates/**`, `src/app/api/admin/support-messages/**`.

*(Jika suatu track membutuhkan fungsi helper baru yang spesifik untuk modulnya, buat file baru di dalam folder `src/lib/<nama-modul>/` miliknya sendiri, bukan mengubah file bersama).*

---

## 4. Aturan Git & Verifikasi Kualitas
- **Hanya Orchestrator (Agen Utama)** yang diizinkan menjalankan `git add`, `git commit`, dan `git push` secara otomatis setelah seluruh verifikasi tahap/integrasi lulus tanpa error. Sub-agent tetap dilarang menjalankan operasi Git yang mengubah riwayat repositori.
- **TETAP DILARANG KERAS:** `git reset --hard`, `git push --force` (termasuk `--force-with-lease`), `git clean -fd`, dan perintah pengubah riwayat Git lainnya.
- Pastikan file `.env`, `.env.*` (kecuali `.env.example`), `docker-data/`, `node_modules/`, serta file unggahan/hasil runtime di `storage/` selain `storage/templates/certificate-base.pdf` tetap di-ignore dan tidak pernah ikut di-commit atau di-push.
- Setiap kali 1 tahap atau sub-agent selesai, wajib jalankan dan pastikan lulus tanpa error:
  - `npx prisma validate` (khusus Tahap 0)
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npm run build` (memeriksa `prisma generate && next build`)
  - `npm run test:fuzzy` dan `npm run test:e2e` (bila menyentuh pencarian/alur E2E, dengan stack Docker aktif)

---

## 5. Aturan Skill `anti-slop` & Prioritas Visual
- Terapkan standar kebersihan kode dari `.opencode/skills/anti-slop/SKILL.md`:
  - Dilarang meninggalkan komentar `// TODO`, fungsi kosong/stub, atau simulasi palsu.
  - Dilarang menanamkan data dummy *hardcoded* pada halaman atau API produksi—seluruh data wajib diambil dari PostgreSQL.
  - Dilarang membuat abstraksi berlapis yang tidak perlu (*over-engineering*) atau teks placeholder klise khas AI.
- **PENGECUALIAN VISUAL MUTLAK:** Seluruh aturan gaya visual pada `DESIGN_SYSTEM.md` memiliki prioritas lebih tinggi daripada aturan estetika umum pada `anti-slop`. Wajib mempertahankan latar krem hangat `#F4F2EC`, sidebar & header tabel hijau tua *olive* `#182218`, aksen limau `#B8E356`, coral `#F26444`, ungu pastel `#9E8FB2`, *hard border* `1.5px–2px`, *hard offset shadow* hitam, serta kombinasi font *Serif* untuk judul dan *Sans-Serif* untuk isi.

---

## 6. Tech Stack & Library Terkunci (Dilarang Membuat dari Nol)
- **Framework:** Next.js 16.5.2 (App Router, `cacheComponents`, `partialPrefetching`) + React 19 + TypeScript strict mode.
  - *Catatan Next.js 16:* `params` dan `searchParams` pada Page, Layout, dan Route Handler bertipe `Promise<...>` dan **wajib di-`await`** sebelum diakses.
- **Database & ORM:** PostgreSQL 16 + Prisma 7.10.1.
  - Pertahankan `prisma7.config.ts` yang sudah ada di root proyek; gunakan adapter PostgreSQL resmi Prisma 7 (`@prisma/adapter-pg` + `pg`) pada `src/lib/db.ts`. Client Prisma di-generate ke `src/generated/prisma`.
- **Autentikasi, Sesi & 2FA:** `better-auth` dengan plugin `admin` dan `twoFactor` (TOTP), serta `qrcode` untuk QR code 2FA.
- **UI Primitives, Form & Validasi:** Tailwind CSS v4 (`@tailwindcss/turbopack`), Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-accordion`, `@radix-ui/react-tabs`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-switch`, `@radix-ui/react-select`), `lucide-react`, `sonner` (toast notifikasi), `react-hook-form`, `@hookform/resolvers`, `zod`, `clsx`, dan `tailwind-merge`.
- **Animasi & Navigasi:** `framer-motion` untuk transisi kartu autentikasi (`AnimatedAuthCard`, `AnimatedAuthEntrance`), `nextjs-toploader` untuk loading bar navigasi, serta animasi halaman `.animate-page-enter` / `.animate-reveal` yang menghormati `prefers-reduced-motion`.
- **Rich Text, Video & Slide:**
  - `@tiptap/react` + `@tiptap/starter-kit` + `@tiptap/pm` untuk editor & renderer materi Artikel.
  - `@vidstack/react` untuk pemutar Video (mendukung streaming HTTP Range video lokal `.mp4` dan embed YouTube).
  - `react-pdf` + `pdfjs-dist` untuk penampil Slide PDF interaktif per halaman (`halaman / total`).
  - LibreOffice headless (`soffice --headless --convert-to pdf`) di dalam container Docker untuk mengonversi file `.ppt`/`.pptx` unggahan admin menjadi `.pdf`; `pdf-lib` dipakai untuk menghitung jumlah halaman PDF di `src/lib/slide-converter/libreoffice.ts`.
- **Sertifikat PNG & Editor Template:**
  - Penerbitan dan regenerasi sertifikat merender PNG melalui `playwright-core` + Chromium (`src/lib/pdf/render-certificate-image.ts`) dari HTML/CSS. Template kustom memakai `CertificateTemplate` (`bgImagePath` di `storage/templates/`, `bgWidth`, `bgHeight`, `layoutConfig`), dengan fallback desain default `1123 × 794`. File hasil disimpan di `storage/certificates/{safeCode}.png` dengan `mimeType = image/png`.
  - `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` diatur di image Docker. Jangan memuat font/gambar dari jaringan eksternal saat render.
  - Editor template visual memakai `react-konva` + `konva` di `src/components/admin/certificate-editor/**` dan halaman `src/app/admin/sertifikat/**`; mendukung kanvas drag/drop, `Konva.Transformer`, snap guide tengah, multi-kelas per template, serta pratinjau/unduh PNG.
  - Font offline berada di `assets/fonts/` dan didaftarkan di `src/lib/certificate-fonts.ts`: Playfair Display, Plus Jakarta Sans, Tinos, Lora, Great Vibes, dan JetBrains Mono. Renderer PDF legacy (`src/lib/pdf/render-certificate-pdf.ts`) tetap ada, tetapi alur aktif memakai PNG dan tidak bergantung pada `storage/templates/certificate-base.pdf`.
- **Tabel Data, Ekspor CSV, Email & Cron:**
  - `papaparse` untuk ekspor CSV dengan sanitasi formula di `src/lib/security/csv.ts`.
  - `nodemailer` (terhubung ke Mailpit pada mode lokal Docker / SMTP melalui `.env`). Template transaksional di `src/lib/mailer.ts` (`order_created`, `access_granted`, `certificate_issued`, `password_reset`) dan email operasional admin/refund melalui `src/app/admin/_lib/email.ts`.
  - `node-cron` untuk mengubah pesanan kedaluwarsa (`> 24 jam`) menjadi `EXPIRED` tiap 5 menit dan menghapus `AuditLog` (`> 90 hari`) pukul 02.00 WIB dengan advisory lock/row lock.

---

## 7. Aturan Penyimpanan Lokal, Keamanan & Transaksi
- **Penyimpanan Lokal:** Semua file unggahan pengguna dan hasil generate sistem wajib disimpan di `STORAGE_ROOT` (`./storage` yang di-mount ke `/app/storage` di Docker) pada subdirektori: `articles/`, `avatars/`, `certificates/`, `proofs/`, `slides/`, `templates/`, dan `videos/`. Dilarang menyimpan file unggahan di `public/`. Di Docker, `app` berjalan sebagai user `node` (`uid=1000`); pastikan bind mount `./storage` dapat ditulis uid tersebut.
- **Proteksi Akses File:** File privat (`proofs/`, `certificates/`, `slides/`, `templates/`, serta `videos/` non-preview) wajib disajikan melalui Route Handler `/api/files/[...path]` yang memvalidasi sesi login, role admin, atau kepemilikan `Enrollment` aktif. Respons privat wajib memakai `Cache-Control: private, no-store, max-age=0, must-revalidate`; hanya `articles/` dan `avatars/` yang publik dengan `Cache-Control: public, max-age=3600`. Streaming video tetap mendukung `Range` (`206 Partial Content`).
- **Integritas Transaksi:** Operasi kritis (nomor urut `INV-...`, `PZP-...`, kuota kupon, persetujuan/penolakan pembayaran, progres/kuis/sertifikat, serta proses *refund* yang mencabut akses kelas) wajib dibungkus dalam `prisma.$transaction(...)` dengan lock yang sesuai.
- **Audit Log:** Setiap aksi perubahan data oleh Admin atau Admin Utama wajib mencatat entri baru ke tabel `AuditLog`.
- **Bahasa:** Seluruh teks UI, validasi form, toast, email, dan data *seeding* wajib menggunakan **Bahasa Indonesia** yang lugas sesuai gaya desain.

---

## 8. Guardrail Keamanan & Non-Regresi Tahap 3
Jangan mengurangi atau melemahkan aturan berikut saat menambah fitur:
- **Otorisasi Role & Status:** Middleware (`src/middleware.ts`) mengarahkan sesi tanpa cookie; pemeriksaan sebenarnya di server memakai `requireAdminPage`/`requireAdminApi`/`requireSuperAdminPage`/`requireSuperAdminApi` (`ADMIN`/`SUPER_ADMIN`, status `ACTIVE`, khusus manajemen admin hanya `SUPER_ADMIN`). Hook pembuatan sesi `better-auth` menolak user `status !== ACTIVE` atau `banned`. Endpoint admin bawaan Better Auth (`/api/auth/admin*`) diblokir `403`.
- **Rate Limit:** Pertahankan pembatasan per IP di `src/lib/security/rate-limit.ts` pada endpoint autentikasi, pembuatan order, validasi kupon, unggah bukti transfer, avatar, ubah password, dan kontak publik.
- **Upload & Path Aman:** `src/lib/storage.ts` wajib memvalidasi ekstensi, ukuran, dan *magic bytes* (`hasMagicSignature`/`validateFileUpload`), menolak path traversal dan symlink (`normalizeStoragePath`, `assertRealPathInsideRoot`). Jangan melemahkan ini untuk tipe unggahan baru.
- **Renderer Anti-XSS/Anti-SSRF:** `renderCertificatePngBuffer`/`renderCertificatePdfBuffer` wajib meng-escape teks HTML, menjalankan Chromium dengan `javaScriptEnabled: false`, dan memblokir seluruh request jaringan selain `data:`/`about:`/`blob:` (galat bila ada akses eksternal). Font harus dari `assets/fonts/` lokal.
- **CSV & Header Keamanan:** Ekspor CSV wajib memakai sanitasi formula (`src/lib/security/csv.ts`). Pertahankan header keamanan di `next.config.ts`: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-DNS-Prefetch-Control: off`, dan `poweredByHeader: false`.
- **Transaksi & Cron:** Kunci baris/advisory lock untuk pesanan, kupon, refund, progres, kuis, dan sertifikat; cron memakai `pg_try_advisory_xact_lock` dan `FOR UPDATE SKIP LOCKED`.
- **Test Non-Regresi:** `tests/e2e/phase3.spec.ts` (Playwright), `tests/fuzzy-search.test.ts` (`npm run test:fuzzy`), dan `tests/certificate-template-assignment.test.ts` (`npx tsx tests/certificate-template-assignment.test.ts`) harus tetap relevan dengan perilaku aktual; jangan menghapus cakupan pengujian keamanan/file/role saat memperbarui fitur.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
