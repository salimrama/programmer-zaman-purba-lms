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
1. `DESIGN_SYSTEM.md` — Token warna, tipografi, border tegas, hard offset shadow, dan anatomi komponen UI.
2. `SCHEMA.md` — Skema database Prisma 7, relasi antar-tabel, dan state machine transaksi/pembelajaran.
3. `PRD.md` — Aturan bisnis lengkap sisi Publik, Portal Siswa, dan Panel Admin.
4. `TASKS.md` — Checklist eksekusi Tahap 0 dan Track Paralel 1A–1D.

Gunakan juga referensi visual di `docs/design/` (file ekspor Figcraft) serta template sertifikat PDF di `storage/templates/certificate-base.pdf`.

---

## 3. Batas Wilayah File (*Strict File Ownership* untuk Sub-Agent Paralel)
Saat bekerja di **Tahap 1 (Paralel)**, setiap sub-agent **DILARANG KERAS** mengubah file inti bersama (`prisma/schema.prisma`, `prisma7.config.ts`, `docker-compose.yml`, `Dockerfile`, `src/lib/db.ts`, `src/lib/auth.ts`, `src/components/ui/*`, `src/components/layout/*`) maupun file milik track lain:

- **Sub-Agent Track 1A (Auth, Publik & Katalog):**
  - Wilayah eksklusif: `src/app/(auth)/**`, `src/app/(public)/**`, `src/app/not-found.tsx`, `src/app/error.tsx`, `src/app/offline/**`, `src/app/sesi-berakhir/**`, `src/app/api/public/**`, `src/app/api/onboarding/**`.
- **Sub-Agent Track 1B (Checkout, Pembayaran & Pesanan Siswa):**
  - Wilayah eksklusif: `src/app/(student)/checkout/**`, `src/app/(student)/pesanan/**`, `src/app/api/orders/**`, `src/app/api/coupons/validate/**`, `src/lib/payment/**`.
- **Sub-Agent Track 1C (Course Player, Kuis, Sertifikat & Profil Siswa):**
  - Wilayah eksklusif: `src/app/(student)/kelas-saya/**`, `src/app/(student)/belajar/**`, `src/app/(student)/notifikasi/**`, `src/app/(student)/profil/**`, `src/components/player/**`, `src/components/student/**`, `src/app/api/learning/**`, `src/app/api/forum/**`, `src/app/api/profile/**`, `src/lib/pdf/**`.
- **Sub-Agent Track 1D (Panel Admin & Cron Worker):**
  - Wilayah eksklusif: `src/app/admin/**`, `src/components/admin/**`, `src/app/api/admin/**`, `src/lib/cron/**`, `src/lib/slide-converter/**`.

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

---

## 5. Aturan Skill `anti-slop` & Prioritas Visual
- Terapkan standar kebersihan kode dari `.opencode/skills/anti-slop/SKILL.md`:
  - Dilarang meninggalkan komentar `// TODO`, fungsi kosong/stub, atau simulasi palsu.
  - Dilarang menanamkan data dummy *hardcoded* pada halaman atau API produksi—seluruh data wajib diambil dari PostgreSQL.
  - Dilarang membuat abstraksi berlapis yang tidak perlu (*over-engineering*) atau teks placeholder klise khas AI.
- **PENGECUALIAN VISUAL MUTLAK:** Seluruh aturan gaya visual pada `DESIGN_SYSTEM.md` memiliki prioritas lebih tinggi daripada aturan estetika umum pada `anti-slop`. Wajib mempertahankan latar krem hangat `#F4F2EC`, sidebar & header tabel hijau tua *olive* `#182218`, aksen limau `#B8E356`, coral `#F26444`, ungu pastel `#9E8FB2`, *hard border* `1.5px–2px`, *hard offset shadow* hitam, serta kombinasi font *Serif* untuk judul dan *Sans-Serif* untuk isi.

---

## 6. Tech Stack & Library Terkunci (Dilarang Membuat dari Nol)
- **Framework:** Next.js 16 (App Router) + TypeScript strict mode.
  - *Catatan Next.js 16:* `params` dan `searchParams` pada Page, Layout, dan Route Handler bertipe `Promise<...>` dan **wajib di-`await`** sebelum diakses.
- **Database & ORM:** PostgreSQL 16 + Prisma 7.
  - Pertahankan `prisma7.config.ts` yang sudah ada di root proyek; gunakan adapter PostgreSQL resmi Prisma 7 (`@prisma/adapter-pg` + `pg`) pada `src/lib/db.ts`.
- **Autentikasi, Sesi & 2FA:** `better-auth` dengan plugin `admin` dan `twoFactor` (TOTP).
- **UI Primitives, Form & Validasi:** Tailwind CSS, Radix UI (`@radix-ui/react-dialog`, `@radix-ui/react-accordion`, `@radix-ui/react-tabs`, `@radix-ui/react-dropdown-menu`, `@radix-ui/react-switch`, `@radix-ui/react-select`), `lucide-react`, `sonner` (toast notifikasi), `react-hook-form`, `@hookform/resolvers`, dan `zod`.
- **Rich Text, Video & Slide:**
  - `@tiptap/react` + `@tiptap/starter-kit` + `@tiptap/pm` untuk editor & renderer materi Artikel.
  - `@vidstack/react` untuk pemutar Video (mendukung streaming HTTP Range video lokal `.mp4` dan embed YouTube).
  - `react-pdf` + `pdfjs-dist` untuk penampil Slide PDF interaktif per halaman (`halaman / total`).
- **Sertifikat PDF & Konversi PPTX:**
  - `pdf-lib` untuk menempelkan data dinamis ke template `storage/templates/certificate-base.pdf`. Template PDF tersebut memuat teks placeholder `Tanggal`, `Kode_Sertifikat`, `Nama_Siswa`, dan `Nama_Kelas`. Saat generate sertifikat:
    1. Periksa apakah keempat nama tersebut merupakan *PDF Form Fields* (AcroForm); jika ya, isi langsung nilainya lewat `form.getTextField(...)`.
    2. Jika berupa teks statis biasa, **gambar kotak persegi panjang penutup sewarna latar sertifikat (`#FAF9F5`)** tepat di atas area tulisan placeholder tersebut (berdasarkan koordinat & ukuran kotak penutup `bgWidth`/`bgHeight` pada `certCoordConfig`) lebih dulu sebelum menuliskan teks asli siswa di atasnya agar tulisan tidak saling bertumpuk.
  - LibreOffice headless (`soffice --headless --convert-to pdf`) di dalam container Docker untuk mengonversi file `.ppt`/`.pptx` unggahan admin menjadi `.pdf`.
- **Tabel Data, Ekspor CSV, Email & Cron:**
  - `@tanstack/react-table` dan `papaparse` untuk tabel admin & ekspor CSV.
  - `nodemailer` (terhubung ke Mailpit pada mode lokal Docker / SMTP melalui `.env`).
  - `node-cron` untuk mengubah pesanan kedaluwarsa (`> 24 jam`) menjadi `EXPIRED` dan menghapus `AuditLog` (`> 90 hari`).

---

## 7. Aturan Penyimpanan Lokal, Keamanan & Transaksi
- **Penyimpanan Lokal:** Semua file unggahan pengguna dan hasil generate sistem wajib disimpan di `STORAGE_ROOT` (`./storage` yang di-mount ke `/app/storage` di Docker) pada subdirektori: `articles/`, `avatars/`, `certificates/`, `proofs/`, `slides/`, `templates/`, dan `videos/`. Dilarang menyimpan file unggahan di `public/`.
- **Proteksi Akses File:** File privat (`proofs/`, `certificates/`, `slides/`, serta `videos/` non-preview) wajib disajikan melalui Route Handler `/api/files/[...path]` yang memvalidasi sesi login, role admin, atau kepemilikan `Enrollment` aktif.
- **Integritas Transaksi:** Operasi kritis (nomor urut `INV-...`, `PZP-...`, kuota kupon, persetujuan/penolakan pembayaran, serta proses *refund* yang mencabut akses kelas) wajib dibungkus dalam `prisma.$transaction(...)`.
- **Audit Log:** Setiap aksi perubahan data oleh Admin atau Admin Utama wajib mencatat entri baru ke tabel `AuditLog`.
- **Bahasa:** Seluruh teks UI, validasi form, toast, email, dan data *seeding* wajib menggunakan **Bahasa Indonesia** yang lugas sesuai gaya desain.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
