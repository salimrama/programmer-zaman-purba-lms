# Programmer Zaman Purba LMS

Platform *Learning Management System* (LMS) mandiri bertema pemrograman dengan alur belajar berurutan (*sequential learning*), pembelian kelas satuan maupun paket *bundling*, verifikasi pembayaran transfer bank manual, kuis dengan timer server-side, sertifikat kelulusan PNG dengan editor template visual, forum tanya-jawab, serta panel administrasi terpadu.

## Fitur Utama

- **Editor Artikel ala Notion:** kanvas Tiptap terpadu dengan blok **Callout** (`tip`/`info`/`warning`), menu `/` (*slash command*), serta penyisipan **Foto** (maks. 5 MB lewat tombol, paste, atau drag-drop), **Video** (YouTube atau MP4 lokal maks. 100 MB dengan HTTP Range `206` + Vidstack), dan **Slide** (PDF/PPT/PPTX maks. 20 MB dengan konversi LibreOffice headless + `react-pdf`). Media disimpan sebagai referensi path di `ArticleMedia` (tanpa Base64 di JSON) dan media orphan berusia > 24 jam dibersihkan otomatis setiap pukul 02.30 WIB.
- **Pencegahan Pesanan Ganda Lintas Kelas & Paket:** backend (`409 Conflict`) dan UI (`/kelas/[slug]`, `/paket/[slug]`, `/checkout`) memblokir pemesanan yang beririsan dengan `Enrollment` berstatus `ACTIVE` atau order aktif (`PENDING_PAYMENT` yang belum kedaluwarsa / `PENDING_VERIFICATION`), baik untuk kelas satuan maupun paket bundling.
- **Pembayaran Manual & Refund:** transfer bank dengan batas bayar 24 jam, pesanan total Rp0 aktif otomatis tanpa transfer, verifikasi admin, serta refund berbasis progres belajar dengan pencabutan akses dan arsip sertifikat.
- **Sequential Learning, Kuis & Forum:** materi berurutan, kuis dengan timer server-side 5 menit per soal dan batas lulus 85%, reset progres saat re-enroll, serta forum tanya-jawab dengan balasan siswa dan notifikasi.
- **Sertifikat & Panel Admin:** sertifikat PNG dengan editor template visual `react-konva`, snapshot/arsip riwayat regenerasi berversi, katalog kelas/paket, kupon, siswa, laporan pendapatan, audit log, dan inbox pesan kontak.
- **Autentikasi & Verifikasi Email:** Better Auth dengan verifikasi email wajib sebelum masuk, respons pendaftaran generik anti-enumerasi, kirim ulang tautan verifikasi, dan 2FA TOTP.
- **Operasional:** endpoint kesehatan `/api/health`, healthcheck Docker, pipeline backup `.sha256` yang wajib diverifikasi, validasi arsip restore, paginasi server-side listing admin, ekspor CSV streaming, antrean render Chromium, retensi log otomatis, serta `src/proxy.ts` dan `global-error.tsx`.

## Ringkasan Proyek & Tech Stack

- **Framework:** Next.js 16.5.2 (App Router, `cacheComponents`, `partialPrefetching`) + React 19.3.1 + TypeScript.
- **Database & ORM:** PostgreSQL 16 + Prisma 7.10.1 (`prisma7.config.ts`, `@prisma/adapter-pg`, `pg`).
- **Autentikasi:** Better Auth dengan plugin `admin` dan `twoFactor` (TOTP), `qrcode`.
- **UI & Konten:** Tailwind CSS v4 (`@tailwindcss/turbopack`), Radix UI, `lucide-react`, `sonner`, `framer-motion`, `@tiptap/react`, `@vidstack/react`, `react-pdf`, `react-konva`.
- **Sertifikat & Slide:** `playwright-core` + Chromium untuk render PNG sertifikat, LibreOffice headless untuk konversi `.ppt`/`.pptx`, `pdf-lib`.
- **Email, CSV & Cron:** `nodemailer` (Mailpit lokal), `papaparse`, `node-cron`.
- **Pengujian:** `@playwright/test`, `tsx`.

## Prasyarat

- **Docker Engine** dan **Docker Compose v2** (wajib untuk cara yang direkomendasikan).
- **Git**.
- Port **`3000`** (aplikasi), **`1025`** (SMTP Mailpit), dan **`8025`** (UI Mailpit) bebas.
- **Node.js 20+ dan npm** hanya diperlukan bila menjalankan perintah `npm`/lint/E2E di luar container.

## Menjalankan dengan Docker (Rekomendasi — 2 Langkah, Langsung Jalan)

`.env.example` sudah berisi default khusus pengembangan lokal (akun admin, siswa demo, 5 kelas contoh, Mailpit, dan kredensial dev) sehingga **tidak perlu mengedit apa pun** untuk mencoba di komputer lokal.

### 1. Salin `.env.example` ke `.env`

Linux / macOS / Git Bash:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Windows CMD:

```cmd
copy .env.example .env
```

### 2. Jalankan Docker

```bash
docker compose up -d --build
```

> **Peringatan produksi:** nilai default `.env.example` **khusus pengembangan lokal**. Untuk server/VPS produksi wajib ganti `BETTER_AUTH_SECRET` (gunakan `openssl rand -base64 32`), `ADMIN_DEFAULT_PASSWORD`, `POSTGRES_PASSWORD`, dan set `SEED_DEMO="false"`. Aplikasi dan seed akan menolak (fail-fast) nilai default `.env.example` di produksi bila `ALLOW_INSECURE_DEV_DEFAULTS` tidak aktif.

### Catatan per Sistem Operasi

- **Windows:** gunakan Docker Desktop dengan backend **WSL2**. Disarankan clone repo di dalam filesystem WSL2 (misalnya `~/projects/...`), bukan di `/mnt/c/...`, agar performa dan stabilitas bind mount PostgreSQL `./docker-data` lebih baik. Skrip `./scripts/*.sh` dan perintah shell POSIX lain di README (misalnya `find`, `for`, `USE_DEV_COMPOSE=true ./scripts/...`) membutuhkan Git Bash atau WSL2.
- **Linux:** container `app` berjalan sebagai `uid=1000(node)`. Jika UID user host berbeda dan muncul error izin `storage`, jalankan `sudo chown -R 1000:1000 storage` (lihat bagian Izin Penyimpanan Linux).
- **macOS (MacBook Intel/Apple Silicon):** gunakan Docker Desktop dengan alokasi memori memadai (disarankan minimal 4 GB RAM untuk build + Chromium + LibreOffice). Port bawaan macOS seperti AirPlay Receiver (`5000`/`7000`) tidak bentrok dengan `3000`/`1025`/`8025`. Untuk `scripts/backup.sh`, `sha256sum` GNU diperlukan (misalnya `brew install coreutils`, lalu tambahkan `$(brew --prefix coreutils)/libexec/gnubin` ke `PATH`).

Container `app` otomatis:

1. Menyiapkan subfolder runtime di `/app/storage` dan memastikan dapat ditulis user `node`.
2. Menunggu PostgreSQL siap (retry dengan timeout).
3. Menjalankan `prisma db push` karena `AUTO_DB_PUSH=true` di `docker-compose.yml`.
4. Menjalankan seed data awal dari `prisma/seed-assets/` karena `AUTO_SEED=true`; seed hanya berjalan saat database masih kosong (`AUTO_SEED_IF_EMPTY=true`).
5. Menjalankan server Next.js.

Tunggu hingga ketiga service sehat, lalu buka `http://localhost:3000`. Image dibangun multi-stage: dependency produksi dipisah dari devDependencies, sedangkan `tsx` untuk seed disalin terisolasi agar `docker compose exec app npx tsx prisma/seed.ts` tetap berfungsi. Rotasi log `json-file` (`10m`, 3 file) aktif untuk service Docker pengembangan maupun produksi.

```bash
docker compose ps
# db, mailpit, dan app harus berstatus healthy
```

### Variabel `.env` Penting

Lihat komentar lengkap di `.env.example`. Ringkasannya:

| Variabel | Keterangan |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Kredensial PostgreSQL; harus konsisten dengan `DATABASE_URL`. Default `.env.example` khusus lokal; wajib diganti di produksi. |
| `DATABASE_URL` | Untuk Docker host harus `db` (contoh `@db:5432`), **bukan** `localhost`. Untuk aplikasi di host gunakan `localhost`. |
| `BETTER_AUTH_URL` | `http://localhost:3000` untuk lokal. |
| `BETTER_AUTH_SECRET` | Default dev di `.env.example` siap pakai (panjang >= 32 karakter, ditandai `DEV_ONLY_...`). Produksi wajib ganti dengan `openssl rand -base64 32`; nilai default ditolak fail-fast. |
| `ADMIN_DEFAULT_NAME`, `ADMIN_DEFAULT_EMAIL`, `ADMIN_DEFAULT_PASSWORD` | Akun `SUPER_ADMIN` awal yang dibuat seed. Default dev `.env.example` siap pakai untuk lokal; `ADMIN_DEFAULT_PASSWORD` produksi wajib diganti dengan kata sandi kuat (minimal 12 karakter, huruf dan angka). |
| `ADMIN_DEFAULT_PASSWORD` + `SEED_DEMO` | `.env.example` default `SEED_DEMO="true"` agar fresh clone langsung membuat siswa demo `siswa.demo@example.com` (password lihat `prisma/seed.ts`) beserta 5 kelas contoh dan 1 paket bundling. `SEED_DEMO="true"` **khusus pengembangan lokal**; produksi wajib `"false"` (`docker-compose.prod.yml` memaksa `false`). |
| `CERTIFICATE_RENDER_MAX_CONCURRENCY` | Opsional, default `1`, nilai valid `1`–`4`; membatasi jumlah render Chromium sertifikat bersamaan. |

Variabel yang otomatis di-override oleh `docker-compose.yml` (pengembangan):

- `SMTP_HOST=mailpit` dan `SMTP_PORT=1025`
- `STORAGE_ROOT=/app/storage` (bind mount `./storage`)
- `ALLOW_INSECURE_DEV_DEFAULTS=true` (hanya compose pengembangan; image Docker dan `docker-compose.prod.yml` default `false`)
- `AUTO_DB_PUSH=true`, `AUTO_SEED=true`, `AUTO_SEED_IF_EMPTY=true`

Image Docker memiliki default `AUTO_DB_PUSH=false`, `AUTO_SEED=false`, dan `ALLOW_INSECURE_DEV_DEFAULTS=false`, sehingga `docker-compose.prod.yml` dan deployment produksi tidak pernah otomatis mengubah skema, menjalankan demo seed, atau menerima kredensial default tanpa izin eksplisit.

## Akses Layanan & Akun Seed Lokal

- Aplikasi: `http://localhost:3000`
- Katalog kelas: `http://localhost:3000/kelas`
- Halaman masuk siswa: `http://localhost:3000/masuk`
- Panel admin: `http://localhost:3000/admin/masuk` (gunakan `ADMIN_DEFAULT_EMAIL` / `ADMIN_DEFAULT_PASSWORD` dari `.env`)
- Sesi API: `http://localhost:3000/api/auth/get-session`
- Kesehatan aplikasi & database: `http://localhost:3000/api/health` (`200` saat sehat, `503` bila database tidak tersedia)
- Mailpit (UI email lokal): `http://localhost:8025` (SMTP `127.0.0.1:1025`)

Pada `SEED_DEMO="true"`, seed membuat akun siswa demo `siswa.demo@example.com` serta data contoh kelas dan paket. Seed membaca aset contoh resmi dari `prisma/seed-assets/` (PNG, PPTX, PDF, MP4) lalu menyalinnya ke `STORAGE_ROOT` hanya jika file tujuan belum ada.

## Perintah Harian Docker

```bash
# Lihat status dan kesehatan container
docker compose ps

# Lihat log aplikasi
docker compose logs -f app

# Restart aplikasi (seed dilewati otomatis jika DB sudah berisi data)
docker compose restart app

# Hentikan / hentikan dan hapus container
docker compose stop
docker compose down --remove-orphans

# Rebuild image setelah perubahan kode
docker compose up -d --build

# Inisialisasi skema manual (tanpa --accept-data-loss)
docker compose exec app npx prisma db push

# Jalankan seed manual (aman diulang; data yang sudah ada tidak ditimpa)
docker compose exec app npx tsx prisma/seed.ts

# Seed manual dengan mode lewati jika database sudah berisi data
docker compose exec -e SEED_IF_EMPTY=true app npx tsx prisma/seed.ts
```

> **Update dari versi sebelum fitur Editor Artikel ala Notion:** setelah `docker compose up -d --build`, jalankan `docker compose exec app npx prisma db push` agar tabel `ArticleMedia` dan enum `ArticleMediaKind` ikut dibuat. Instalasi fresh dari nol tetap otomatis menjalankan `prisma db push` lewat `AUTO_DB_PUSH=true`.

### Otomasi Latar Belakang (`node-cron`)

- Setiap 5 menit: mengubah pesanan `PENDING_PAYMENT` yang melewati `expiresAt` (24 jam) menjadi `EXPIRED`.
- Pukul 02.00 WIB: menghapus `AuditLog` berusia lebih dari 90 hari dalam batch aman dengan advisory lock.
- Pukul 02.15 WIB: menghapus `EmailLog` berusia lebih dari 90 hari dalam batch aman dengan advisory lock.
- Pukul 02.30 WIB: membersihkan `ArticleMedia` orphan (`materialId = null`) berusia lebih dari 24 jam beserta file storage yang tidak lagi direferensikan.
- Kegagalan job dicatat tanpa menghentikan server; registrasi scheduler divalidasi dan di-rollback bila gagal.

## Reset Total ke Kondisi 0 (Fresh Reset)

PostgreSQL pengembangan memakai **bind mount `./docker-data/`**, bukan named volume. Karena itu `docker compose down -v` **tidak** menghapus data database. Untuk reset total:

```bash
docker compose down --remove-orphans

# Kosongkan data PostgreSQL (kecuali .gitkeep bila ada)
find docker-data -mindepth 1 -depth ! -name .gitkeep -delete

# Kosongkan file runtime storage (kecuali .gitkeep dan template dasar)
for d in articles avatars certificates proofs slides videos; do
  find "storage/$d" -mindepth 1 -depth ! -name .gitkeep -delete
done

docker compose up -d --build
```

`storage/templates/certificate-base.pdf` tetap dipertahankan. Setelah container sehat, seed akan berjalan ulang dari `prisma/seed-assets/` dan membuat ulang data awal.

### Reset Cepat untuk Demo (Satu Perintah)

Khusus lingkungan pengembangan lokal (`docker-compose.yml`), gunakan script berikut untuk memulai ulang proyek dari kondisi 0:

```bash
# Reset cepat dari 0 memakai image Docker yang sudah di-cache
./scripts/demo-reset.sh

# Reset dari 0 sekaligus rebuild image Docker
./scripts/demo-reset.sh --rebuild

# Lewati konfirmasi interaktif
./scripts/demo-reset.sh --yes

# Hapus container & reset data tanpa menyalakan ulang
./scripts/demo-reset.sh --clean-only

# Hapus container, image lokal, & reset data sampai bersih total
./scripts/demo-reset.sh --clean-only --rmi
```

Script akan menghentikan stack dev, mengosongkan `docker-data/` dan subfolder runtime `storage/` (kecuali semua `.gitkeep` dan `storage/templates/certificate-base.pdf`), membuat `.env` dari `.env.example` hanya bila `.env` belum ada, lalu menyalakan ulang `db`, `mailpit`, dan `app` hingga semuanya `healthy`. Setelah sehat, data awal (admin, siswa demo, 5 kelas, 1 paket bundling, dan aset media) dibuat otomatis saat startup. Opsi `--clean-only` berhenti setelah pembersihan tanpa menyalakan ulang container, dan `--rmi` ikut menghapus image Docker lokal proyek ini.

## Backup & Deployment

- **Backup pengembangan lokal** (memakai `docker-compose.yml`):
  ```bash
  USE_DEV_COMPOSE=true ./scripts/backup.sh backup
  ```
- **Restore:**
  ```bash
  USE_DEV_COMPOSE=true ./scripts/backup.sh restore <timestamp> --yes
  ```
- Skrip backup default memakai `docker-compose.prod.yml` bila file tersebut ada. Log skrip akan menampilkan file compose yang dipakai dan mengingatkan `USE_DEV_COMPOSE=true` untuk lokal. Script mewajibkan `sha256sum` untuk membuat file checksum `backup-<timestamp>.sha256` dan memverifikasinya sebelum restore, memvalidasi timestamp serta isi arsip `storage/` (menolak path absolut, `..`, symlink/hardlink, dan tipe khusus), serta mem-parse `.env` tanpa `source`/evaluasi shell.
- **Deployment produksi:** lihat `docs/DEPLOYMENT.md` dan `docker-compose.prod.yml`. Di produksi wajib ganti `BETTER_AUTH_SECRET`, `ADMIN_DEFAULT_PASSWORD`, dan `POSTGRES_PASSWORD`, set `SEED_DEMO=false`, serta pastikan `ALLOW_INSECURE_DEV_DEFAULTS=false`. Nilai default `.env.example` ditolak fail-fast di produksi. `prisma db push` dan seed produksi dijalankan manual setelah backup.

## Izin Penyimpanan Linux

Container `app` berjalan sebagai user non-root `node` dengan `uid=1000`. Semua subfolder runtime di `./storage` harus dapat ditulis uid tersebut. Jika UID user host Anda berbeda, jalankan:

```bash
sudo chown -R 1000:1000 storage
```

## Pengembangan Tanpa Docker (Opsional)

Membutuhkan **Node.js 20+**, npm, dan **PostgreSQL lokal** (atau tunnel ke database) karena service `db` di Docker Compose tidak membuka port `5432` ke host.

```bash
# 1. Install dependency sesuai lockfile
npm ci

# 2. Bebaskan port 3000 dari container app (service db/mailpit boleh tetap jalan)
docker compose stop app

# 3. Sesuaikan .env untuk host:
#    - DATABASE_URL: ganti host "db" menjadi "localhost" (mis. @localhost:5432)
#    - SMTP_HOST/SMTP_PORT: arahkan ke SMTP lokal atau 127.0.0.1:1025
#    - STORAGE_ROOT: ./storage
#    - Pastikan database lokal sudah dibuat dan kredensial sesuai

# 4. Generate Prisma Client dan siapkan skema lokal
npx prisma generate
npx prisma db push
npx tsx prisma/seed.ts   # opsional, buat data awal

# 5. Perintah harian
npm run dev
npm run build
npm run start
npm run lint
npx prisma validate
npx tsc --noEmit
npm run test:unit
npm run test:fuzzy
npm run test:certificate-template
npx tsx tests/certificate-template-assignment.test.ts
```

Catatan: `npm run build` sudah menjalankan `prisma generate && next build`. `npm run dev`/`npm run start` memakai port `3000`; pastikan container `app` sudah dihentikan agar tidak terjadi `EADDRINUSE`.

### Pengujian Unit & Integration

```bash
npm run test:unit                     # fuzzy + certificate-template + audit-core
npm run test:fuzzy                    # mesin pencarian fuzzy
npm run test:certificate-template     # aturan penugasan template sertifikat
npm run test:security-core            # rate limit, origin/body guard, storage realpath
npm run test:order-rules              # kupon, paket, snapshot order, konflik, status
npm run test:quiz-certificate-core    # snapshot/versi kuis, helper sertifikat, antrean render
npm run test:audit-core               # security-core + order-rules + quiz-certificate-core
```

Seluruh test unit berjalan tanpa Docker/DB jaringan; test storage memakai direktori sementara dan test kupon/konflik memakai mock Prisma client.

## Pengujian E2E Playwright

Prasyarat:

```bash
npm ci
npx playwright install chromium
```

Pastikan stack Docker aktif dan sehat (`docker compose ps` → `db`, `mailpit`, `app` healthy). `playwright.config.ts` otomatis memuat `.env` (tanpa menimpa env yang sudah di-export) sehingga kredensial admin dibaca dari `ADMIN_DEFAULT_EMAIL` / `ADMIN_DEFAULT_PASSWORD`:

```bash
npm run test:e2e
```

Catatan:

- Global setup E2E me-restart container `app` agar rate-limit bucket bersih; lewati dengan `E2E_SKIP_RESTART=true` bila perlu.
- Test membuat data uji sendiri lalu membersihkannya (termasuk file storage, email log, notifikasi, audit log, dan sesi admin yang dibuat test) sehingga data seed tetap bersih.
- Aset slide uji E2E diambil dari `prisma/seed-assets/slides/contoh_slide.pptx`.
- `E2E_BASE_URL` dapat diubah bila aplikasi berjalan di URL lain.

## Troubleshooting

- **`ENOENT ... storage/slides/contoh_slide.pptx` atau aset seed tidak ditemukan**
  Pastikan `prisma/seed-assets/` ada di image/repo. Seed menyalin aset dari folder tersebut ke `STORAGE_ROOT` bila belum ada. Jika database setengah jadi akibat seed lama, lakukan Fresh Reset lalu `docker compose up -d --build`.

- **`P1001 Can't reach database server at db`**
  Perintah npm dijalankan di host memakai `.env` versi Docker (`db` tidak dapat di-resolve dari host). Untuk pengembangan tanpa Docker ganti `DATABASE_URL` ke `localhost:5432` dan sediakan PostgreSQL lokal; atau jalankan perintah di dalam container (`docker compose exec app ...`).

- **`EADDRINUSE: address already in use :::3000`**
  Port 3000 sedang dipakai. Hentikan container `app` (`docker compose stop app`) bila ingin menjalankan `npm run dev`/`npm run start`, atau hentikan proses lain di port 3000.

- **`Module not found: react-konva` atau `TS2307: Cannot find module 'konva'`**
  `node_modules` lokal belum lengkap/kedaluwarsa. Jalankan `npm ci` dari lockfile, lalu ulangi `npx tsc --noEmit`/`npm run build`.

- **E2E `401 Invalid email or password`**
  `ADMIN_DEFAULT_EMAIL`/`ADMIN_DEFAULT_PASSWORD` di `.env` tidak sama dengan akun yang di-seed, atau `.env` belum ada. Pastikan seed sudah berjalan dengan `.env` yang sama (Fresh Reset bila kredensial berubah setelah seed pertama).

- **Permission denied pada `storage`**
  Container berjalan sebagai `uid=1000(node)`. Jalankan `sudo chown -R 1000:1000 storage` di host Linux, lalu restart stack.

- **HTTP 500 sebelum skema siap**
  Pada Docker Compose pengembangan, entrypoint menunggu DB lalu menjalankan `prisma db push` + seed otomatis. Cek `docker compose ps`, `docker compose logs app`, dan endpoint `/api/health`. Untuk inisialisasi manual gunakan `docker compose exec app npx prisma db push`.

- **Akun baru belum bisa masuk (`Email belum diverifikasi`)**
  Buka tautan verifikasi yang dikirim ke email terdaftar (Mailpit di lokal: `http://localhost:8025`). Bila email tidak diterima, gunakan tombol `Kirim ulang email verifikasi` di halaman masuk; pastikan `SMTP_HOST`/`SMTP_PORT` dan kredensial SMTP benar. Akun yang dibuat manual oleh admin atau seed sudah berstatus terverifikasi.

- **Data upload/sertifikat tidak dapat ditulis**
  Pastikan `./storage` dan subfoldernya writable oleh uid `1000`, font offline tersedia di `assets/fonts/`, dan Chromium/LibreOffice terpasang di image runner.

## Daftar Dokumentasi Lain

- `PRD.md` — aturan bisnis Publik, Portal Siswa, dan Panel Admin.
- `SCHEMA.md` — model Prisma 7, relasi, enum, dan state machine.
- `DESIGN_SYSTEM.md` — token warna, tipografi, komponen, dan standar animasi.
- `AGENTS.md` — panduan orkestrasi agen, pembagian wilayah file, stack, dan guardrail keamanan.
- `TASKS.md` — peta eksekusi dan status fitur.
- `docs/DEPLOYMENT.md` — panduan deployment produksi, reverse proxy, backup/restore, rotasi secret, dan checklist go-live.
- `docs/MATERI.md` — dua profil distribusi (Lite dan Complete), aset GitHub Release, dan cara impor materi bawaan dengan `npm run import:materi`.
- `docs/design/user/` dan `docs/design/admin/` — referensi visual desain (file ekspor PNG).
