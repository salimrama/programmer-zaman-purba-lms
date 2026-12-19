# Programmer Zaman Purba LMS

Platform *Learning Management System* (LMS) mandiri bertema pemrograman dengan alur belajar berurutan (*sequential learning*), pembelian kelas satuan maupun paket *bundling*, verifikasi pembayaran transfer bank manual, kuis dengan timer server-side, sertifikat kelulusan PNG dengan editor template visual, forum tanya-jawab, serta panel administrasi terpadu.

## Fitur Utama

- **Publik & Katalog:** Beranda, katalog kelas dengan pencarian *fuzzy* toleran salah ketik dan saran langsung (`/kelas` + `GET /api/search`), 10 kategori, katalog paket bundling, halaman legal, dan formulir kontak admin (`/kontak`).
- **Autentikasi:** Better Auth dengan email/kata sandi, 2FA TOTP, registrasi siswa, login admin terpisah (`/admin/masuk`), dan onboarding 4 langkah.
- **Checkout & Pesanan:** Checkout kelas/paket, validasi kupon (`PERCENT`/`NOMINAL`), pembuatan pesanan dengan batas bayar 24 jam, unggah bukti transfer (validasi format, ukuran, dan *magic bytes*), pembatalan pesanan, serta pengajuan refund maksimal 24 jam setelah verifikasi.
- **Pembelajaran:** Course player dengan penguncian materi berurutan, video `@vidstack/react` (streaming lokal HTTP Range 206 atau YouTube), artikel Tiptap, slide PDF `react-pdf` dengan konversi PPT/PPTX via LibreOffice, kuis acak per sesi dengan timer 5 menit per soal, dan diskusi per materi.
- **Sertifikat:** Penerbitan otomatis PNG setelah seluruh materi selesai dan skor terbaik setiap kuis minimal 85%, dirender dengan Chromium/Playwright dari template visual `react-konva`. Tersedia template 1:N kelas, editor visual, pratinjau PNG, regenerasi per sertifikat maupun massal, serta 6 font lokal offline.
- **Portal Admin:** Dashboard, verifikasi pesanan, refund, kelas/bab/materi, paket, siswa, admin, kupon, sertifikat dan template, audit log dengan ekspor CSV, forum, inbox pesan kontak (`/admin/pesan`), pendapatan, rekening, profil, dan pengaturan akun.
- **Latar Belakang:** Cron worker `node-cron` mengubah pesanan kedaluwarsa menjadi `EXPIRED` tiap 5 menit dan menghapus `AuditLog` berusia lebih dari 90 hari setiap pukul 02.00 WIB.

## Teknologi

- **Framework:** Next.js 16.5.2 (App Router, `cacheComponents`) + React 19.3.1 + TypeScript.
- **UI & Gaya:** Tailwind CSS v4 (`@tailwindcss/turbopack`), Radix UI (dialog, accordion, tabs, dropdown menu, switch, select), `lucide-react`, `sonner`, `react-hook-form`, `@hookform/resolvers`, `zod`, `clsx`, `tailwind-merge`.
- **Animasi:** `framer-motion` untuk transisi autentikasi serta `nextjs-toploader` untuk loading bar navigasi.
- **Database & ORM:** PostgreSQL 16 + Prisma 7.10.1 (`@prisma/adapter-pg`, `pg`). Konfigurasi Prisma 7 ada di `prisma7.config.ts`.
- **Autentikasi:** `better-auth` dengan plugin `admin` dan `twoFactor` (TOTP), `qrcode` untuk QR 2FA.
- **Konten & Media:** `@tiptap/react` + `@tiptap/starter-kit` + `@tiptap/pm`, `@vidstack/react`, `react-pdf` + `pdfjs-dist`.
- **Sertifikat & Slide:** `playwright-core` + Chromium untuk render PNG sertifikat dan PDF, `react-konva` + `konva` untuk editor template, `pdf-lib` untuk membaca jumlah halaman PDF slide, serta LibreOffice headless untuk konversi `.ppt`/`.pptx`.
- **Email, CSV & Cron:** `nodemailer`, `node-cron`, `papaparse`.
- **Pengujian:** `@playwright/test`, `tsx`.

## Menjalankan Lokal dengan Docker Compose

Prasyarat: Docker Engine dan Docker Compose v2.

```bash
cp .env.example .env
# Sesuaikan kredensial di .env. Untuk Docker lokal pastikan:
# - DATABASE_URL mengarah ke host db (bukan localhost)
# - BETTER_AUTH_URL=http://localhost:3000
# - ADMIN_DEFAULT_NAME, ADMIN_DEFAULT_EMAIL, ADMIN_DEFAULT_PASSWORD terisi
# - BETTER_AUTH_SECRET minimal 32 karakter acak
docker compose up -d --build
```

Pada fresh clone, volume `./docker-data` masih kosong sehingga skema belum tersedia. Inisialisasi skema dan data awal sebelum membuka aplikasi:

```bash
docker compose exec app npx prisma db push
docker compose exec app npx tsx prisma/seed.ts
```

`docker-compose.yml` untuk pengembangan sudah mengatur `DATABASE_URL` ke service `db`, `SMTP_HOST=mailpit`, `SMTP_PORT=1025`, `STORAGE_ROOT=/app/storage`, dan `SEED_DEMO=true`. Nilai `SMTP_HOST`/`STORAGE_ROOT` di `.env` lokal tidak dipakai untuk override tersebut. Jika Anda menarik perubahan skema baru dari Git, jalankan kembali `docker compose exec app npx prisma db push` setelah backup.

Akses layanan:

- Aplikasi: `http://localhost:3000`
- Panel admin: `http://localhost:3000/admin/masuk` (gunakan `ADMIN_DEFAULT_EMAIL` / `ADMIN_DEFAULT_PASSWORD` dari `.env`)
- UI Mailpit (email lokal): `http://localhost:8025` (SMTP `127.0.0.1:1025`)
- Pada `SEED_DEMO=true`, seed membuat akun siswa demo `siswa.demo@example.com` (kata sandi lihat `prisma/seed.ts`) serta data contoh kelas dan paket.

### Penyimpanan & Font

- Semua unggahan dan hasil generate disimpan di `STORAGE_ROOT` (`./storage` yang di-mount ke `/app/storage`) pada subfolder `articles/`, `avatars/`, `certificates/`, `proofs/`, `slides/`, `templates/`, dan `videos/`. Jangan menyimpan unggahan di `public/`.
- User container `app` berjalan sebagai `node` dengan `uid=1000`; pastikan `./storage` dan subfoldernya dapat ditulis oleh uid tersebut (misalnya `sudo chown -R 1000:1000 storage` di host Linux). Image Docker membuat dan mengatur kepemilikan folder `/app/storage`.
- Font offline sertifikat tersedia di `assets/fonts/` (Playfair Display, Plus Jakarta Sans, Tinos, Lora, Great Vibes, JetBrains Mono) dan disalin ke image Docker. Chromium/Playwright dan LibreOffice sudah terpasang di image `runner`; `CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium` tersedia secara default.

### Troubleshooting Error 500 Fresh Clone

- Pastikan `.env` sudah dibuat dari `.env.example`; tanpa `.env`, `docker compose` gagal karena `env_file`.
- Jika halaman utama mengembalikan HTTP 500, kemungkinan `prisma db push` belum dijalankan atau service `db` belum sehat. Cek `docker compose ps` dan `docker compose logs app`.
- Pastikan `DATABASE_URL` di `.env` memakai host `db` saat dijalankan di dalam Docker Compose, dan `BETTER_AUTH_URL=http://localhost:3000`.
- Untuk masalah unggah berkas atau sertifikat, periksa izin tulis `./storage` untuk `uid=1000(node)` dan ketersediaan `assets/fonts/`/Chromium di container.
- Jika port bentrok, hentikan proses lain di port `3000`/`8025` sebelum menjalankan stack.

## Perintah npm & Skrip

```bash
npm run dev          # next dev
npm run build        # prisma generate && next build
npm run start        # next start
npm run lint         # eslint
npm run test:fuzzy   # tsx tests/fuzzy-search.test.ts
npm run test:e2e     # playwright test (membutuhkan stack Docker berjalan di localhost:3000)
```

Perintah tambahan yang berguna:

```bash
npx prisma validate
npx tsc --noEmit
npx tsx tests/certificate-template-assignment.test.ts
./scripts/backup.sh backup
```

Test E2E utama ada di `tests/e2e/phase3.spec.ts` (global setup me-restart container `app` melalui Docker Compose; dapat dilewati dengan `E2E_SKIP_RESTART=true`). Test unit logika pencarian dan penugasan template sertifikat ada di `tests/`.

## Dokumentasi

- `PRD.md` - aturan bisnis Publik, Portal Siswa, dan Panel Admin.
- `SCHEMA.md` - model Prisma 7, relasi, enum, dan state machine.
- `DESIGN_SYSTEM.md` - token warna, tipografi, komponen, dan standar animasi.
- `AGENTS.md` - panduan orkestrasi agen, pembagian wilayah file, stack, dan guardrail keamanan.
- `TASKS.md` - peta eksekusi dan status fitur.
- `docs/DEPLOYMENT.md` - panduan deployment produksi, reverse proxy, backup/restore, rotasi secret, dan checklist go-live.
- `docs/design/user/` dan `docs/design/admin/` - referensi visual desain (file ekspor PNG).
