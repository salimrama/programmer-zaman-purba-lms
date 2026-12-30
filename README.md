# Programmer Zaman Purba LMS

Platform *Learning Management System* (LMS) mandiri bertema pemrograman dengan alur belajar berurutan (*sequential learning*), pembelian kelas satuan maupun paket *bundling*, verifikasi pembayaran transfer bank manual, kuis dengan timer server-side, sertifikat kelulusan PNG dengan editor template visual, forum tanya-jawab, serta panel administrasi terpadu.

## Fitur Utama

- **Editor Artikel ala Notion:** kanvas Tiptap terpadu dengan blok **Callout** (`tip`/`info`/`warning`), menu `/` (*slash command*), serta penyisipan **Foto** (maks. 5 MB lewat tombol, paste, atau drag-drop), **Video** (YouTube atau MP4 lokal maks. 100 MB dengan HTTP Range `206` + Vidstack), dan **Slide** (PDF/PPT/PPTX maks. 20 MB dengan konversi LibreOffice headless + `react-pdf`). Media disimpan sebagai referensi path di `ArticleMedia` (tanpa Base64 di JSON) dan media orphan berusia > 24 jam dibersihkan otomatis setiap pukul 02.30 WIB.
- **Pencegahan Pesanan Ganda Lintas Kelas & Paket:** backend (`409 Conflict`) dan UI (`/kelas/[slug]`, `/paket/[slug]`, `/checkout`) memblokir pemesanan yang beririsan dengan `Enrollment` berstatus `ACTIVE` atau order aktif (`PENDING_PAYMENT` yang belum kedaluwarsa / `PENDING_VERIFICATION`), baik untuk kelas satuan maupun paket bundling.
- **Pembayaran Manual & Refund:** transfer bank dengan batas bayar 24 jam, pesanan total Rp0 aktif otomatis tanpa transfer, verifikasi admin, serta refund berbasis progres belajar dengan pencabutan akses dan arsip sertifikat.
- **Sequential Learning, Kuis & Forum:** materi berurutan, kuis dengan timer server-side 5 menit per soal dan batas lulus 85%, reset progres saat re-enroll, serta forum tanya-jawab dengan balasan siswa dan notifikasi.
- **Sertifikat & Panel Admin:** sertifikat PNG dengan editor template visual `react-konva`, snapshot/arsip riwayat regenerasi berversi, katalog kelas/paket, kupon, siswa, laporan pendapatan, audit log, dan inbox pesan kontak.
- **Autentikasi & Verifikasi Email:** Better Auth dengan verifikasi email wajib sebelum masuk berupa kode OTP 6 digit di `/verifikasi-email` (subjek email `Kode verifikasi akun Programmer Zaman Purba`, tombol `Kirim ulang kode OTP` dengan jeda 60 detik dan `Verifikasi dengan kode OTP` di halaman masuk), duplikat email ditolak `409` dengan pesan spesifik, serta 2FA TOTP.
- **Operasional:** endpoint kesehatan `/api/health`, healthcheck Docker, pipeline backup `.sha256` yang wajib diverifikasi, validasi arsip restore, paginasi server-side listing admin, ekspor CSV streaming, antrean render Chromium, retensi log otomatis, serta `src/proxy.ts` dan `global-error.tsx`.

## Ringkasan Proyek & Tech Stack

- **Framework:** Next.js 16.5.2 (App Router, `cacheComponents`, `partialPrefetching`) + React 19.3.1 + TypeScript.
- **Database & ORM:** PostgreSQL 16 + Prisma 7.10.1 (`prisma7.config.ts`, `@prisma/adapter-pg`, `pg`).
- **Autentikasi:** Better Auth dengan plugin `admin` dan `twoFactor` (TOTP), `qrcode`.
- **UI & Konten:** Tailwind CSS v4 (`@tailwindcss/turbopack`), Radix UI, `lucide-react`, `sonner`, `framer-motion`, `@tiptap/react`, `@vidstack/react`, `react-pdf`, `react-konva`.
- **Sertifikat & Slide:** `playwright-core` + Chromium untuk render PNG sertifikat, LibreOffice headless untuk konversi `.ppt`/`.pptx`, `pdf-lib`.
- **Email, CSV & Cron:** `nodemailer` (Mailpit lokal), `papaparse`, `node-cron`.
- **Pengujian:** `@playwright/test`, `tsx`.

## Dua Versi Repo & Profil Rilis

| Sumber | Isi |
|---|---|
| Branch `main` (dan `origin/main`) | **Versi kosongan (default).** Fresh start hanya membuat 1 akun `SUPER_ADMIN` awal dari `.env`. Tidak ada kelas, paket, siswa demo, rekening dummy, sertifikat, template sertifikat, maupun aset seed bawaan (`prisma/seed-assets/` dan `storage/templates/certificate-base.pdf` sudah dihapus). `storage/` hanya berisi `.gitkeep`. |
| Branch `demo/with-sample-courses` | **Versi berisi kelas bawaan.** Menyimpan seed demo lama: 5 kelas contoh (Golang, React, JavaScript, HTML/CSS, SQL), 1 paket bundling, siswa demo, rekening dummy, dan aset contoh (`prisma/seed-assets/` + file fisik legacy `storage/templates/certificate-base.pdf`). Tabel database `certificate_template` pada seed demo ini bernilai `0` (kelas demo memakai flag legacy `hasCertificateTemplate=true` dengan `certificateTemplateId=null`). Gunakan branch ini untuk mencoba aplikasi dengan data contoh atau menjalankan `tests/e2e/phase3.spec.ts` apa adanya. |
| Tag/release `v1.0-lite` dan `v1.0-complete` | Distribusi rilis. `v1.0-complete` menyediakan 10 arsip ZIP materi ±4,0 GiB (±4,3 GB desimal) sebagai aset GitHub Release (tidak disimpan di riwayat Git) untuk diimpor dengan `npm run import:materi`; lihat bagian Menambahkan 10 Kelas untuk Bahan Test di bawah dan `docs/MATERI.md`. |

Fitur aplikasi (membuat/mengedit kelas, paket, editor sertifikat, dan impor materi) tetap utuh di `main`; yang dihapus hanya data bawaan serta aset/template seed.

### Langkah Awal Admin di `main` (Setelah Stack Sehat)

1. Salin `.env.example` menjadi `.env` (default pengembangan sudah siap pakai) lalu jalankan `docker compose up -d --build`.
2. Login sebagai `SUPER_ADMIN` di `http://localhost:3000/admin/masuk` memakai `ADMIN_DEFAULT_EMAIL` dan `ADMIN_DEFAULT_PASSWORD`.
3. Buat rekening bank di `/admin/rekening` bila akan berjualan dengan verifikasi transfer manual.
4. Buat template sertifikat di `/admin/sertifikat`, lalu hubungkan ke kelas saat membuat/mengedit kelas.
5. Buat kelas di `/admin/kelas` dan paket di `/admin/paket`, atau impor 10 materi via `npm run import:materi` (lihat bagian Menambahkan 10 Kelas untuk Bahan Test).

## Prasyarat

- **Docker Engine** dan **Docker Compose v2** (wajib untuk cara yang direkomendasikan).
- **Git**.
- Port **`3000`** (aplikasi), **`1025`** (SMTP Mailpit), dan **`8025`** (UI Mailpit) bebas.
- **Node.js 20+ dan npm** hanya diperlukan bila menjalankan perintah `npm`/lint/E2E di luar container.

## Menjalankan dengan Docker (Rekomendasi — 2 Langkah, Langsung Jalan)

`.env.example` sudah berisi default khusus pengembangan lokal (akun admin, Mailpit, dan kredensial dev) sehingga **tidak perlu mengedit apa pun** untuk mencoba di komputer lokal. Fresh start branch `main` hanya membuat 1 akun `SUPER_ADMIN` awal; tidak ada kelas, paket, siswa demo, rekening dummy, sertifikat, atau template bawaan.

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

> **Peringatan produksi:** nilai default `.env.example` **khusus pengembangan lokal**. Untuk server/VPS produksi wajib ganti `BETTER_AUTH_SECRET` (gunakan `openssl rand -base64 32`), `ADMIN_DEFAULT_PASSWORD`, `POSTGRES_PASSWORD`, dan set `SEED_DEMO="false"`. Pada mode produksi (`NODE_ENV=production` dan `ALLOW_INSECURE_DEV_DEFAULTS` tidak aktif), `prisma/seed.ts` keluar non-zero bila `BETTER_AUTH_SECRET`, `ADMIN_DEFAULT_PASSWORD`, atau `POSTGRES_PASSWORD` (jika diset) masih sama dengan nilai default `.env.example`. Server Next.js sendiri tetap dapat menyala dan `/api/health` mengembalikan `200`, tetapi halaman/endpoint auth akan gagal selama `BETTER_AUTH_SECRET` masih default; `POSTGRES_PASSWORD` tidak divalidasi oleh container `db` maupun Docker Compose sehingga wajib diganti sebelum database pertama kali diinisialisasi.

### Catatan per Sistem Operasi

- **Windows:** gunakan Docker Desktop dengan backend **WSL2**. Disarankan clone repo di dalam filesystem WSL2 (misalnya `~/projects/...`), bukan di `/mnt/c/...`, agar performa dan stabilitas bind mount PostgreSQL `./docker-data` lebih baik. Skrip `./scripts/*.sh` dan perintah shell POSIX lain di README (misalnya `find`, `for`, `USE_DEV_COMPOSE=true ./scripts/...`) membutuhkan Git Bash atau WSL2.
- **Linux:** container `app` berjalan sebagai `uid=1000(node)`. Jika UID user host berbeda dan muncul error izin `storage`, jalankan `sudo chown -R 1000:1000 storage` (lihat bagian Izin Penyimpanan Linux).
- **macOS (MacBook Intel/Apple Silicon):** gunakan Docker Desktop dengan alokasi memori memadai (disarankan minimal 4 GB RAM untuk build + Chromium + LibreOffice). Port bawaan macOS seperti AirPlay Receiver (`5000`/`7000`) tidak bentrok dengan `3000`/`1025`/`8025`. Untuk `scripts/backup.sh`, `sha256sum` GNU diperlukan (misalnya `brew install coreutils`, lalu tambahkan `$(brew --prefix coreutils)/libexec/gnubin` ke `PATH`).

Container `app` otomatis:

1. Menyiapkan subfolder runtime di `/app/storage` dan memastikan dapat ditulis user `node`.
2. Menunggu PostgreSQL siap (retry dengan timeout).
3. Menjalankan `prisma db push` karena `AUTO_DB_PUSH=true` di `docker-compose.yml`.
4. Menjalankan seed akun admin awal (mode kosongan; tanpa kelas/aset demo) karena `AUTO_SEED=true`; seed hanya berjalan saat database masih kosong (`AUTO_SEED_IF_EMPTY=true`).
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
| `BETTER_AUTH_SECRET` | Default dev di `.env.example` siap pakai (panjang >= 32 karakter, ditandai `DEV_ONLY_...`). Produksi wajib ganti dengan `openssl rand -base64 32`; nilai default ditolak saat runtime auth (server dapat menyala dan `/api/health` 200, tetapi halaman/endpoint auth gagal) dan seed produksi keluar non-zero. |
| `ADMIN_DEFAULT_NAME`, `ADMIN_DEFAULT_EMAIL`, `ADMIN_DEFAULT_PASSWORD` | Akun `SUPER_ADMIN` awal yang dibuat seed. Default dev `.env.example` siap pakai untuk lokal; `ADMIN_DEFAULT_PASSWORD` produksi wajib diganti dengan kata sandi kuat (minimal 12 karakter, huruf dan angka) dan ditolak seed jika masih default/placeholder. |
| `ADMIN_DEFAULT_PASSWORD` + `SEED_DEMO` | `.env.example` default `SEED_DEMO="false"`: branch `main` adalah versi kosongan yang hanya membuat 1 akun `SUPER_ADMIN` awal. Data contoh 5 kelas, paket, siswa demo, rekening dummy, dan sertifikat bawaan hanya ada di branch `demo/with-sample-courses`. Produksi wajib `SEED_DEMO="false"` (`docker-compose.prod.yml` memaksa `false`). |
| `CERTIFICATE_RENDER_MAX_CONCURRENCY` | Opsional, default `1`, nilai valid `1`–`4`; membatasi jumlah render Chromium sertifikat bersamaan. |

Variabel yang otomatis di-override oleh `docker-compose.yml` (pengembangan):

- `SMTP_HOST=mailpit` dan `SMTP_PORT=1025`
- `STORAGE_ROOT=/app/storage` (bind mount `./storage`)
- `ALLOW_INSECURE_DEV_DEFAULTS=true` (hanya compose pengembangan; image Docker dan `docker-compose.prod.yml` default `false`)
- `AUTO_DB_PUSH=true`, `AUTO_SEED=true`, `AUTO_SEED_IF_EMPTY=true`

Image Docker memiliki default `AUTO_DB_PUSH=false`, `AUTO_SEED=false`, dan `ALLOW_INSECURE_DEV_DEFAULTS=false`, sehingga `docker-compose.prod.yml` dan deployment produksi tidak pernah otomatis mengubah skema atau menjalankan seed data demo. Kredensial default `.env.example` tetap wajib diganti: seed produksi menolak `BETTER_AUTH_SECRET`, `ADMIN_DEFAULT_PASSWORD`, dan `POSTGRES_PASSWORD` (jika diset) yang masih default; server Next.js tetap dapat menyala dengan `/api/health` 200, tetapi halaman dan endpoint auth gagal selama `BETTER_AUTH_SECRET` masih default. `POSTGRES_PASSWORD` tidak divalidasi oleh container `db` maupun Docker Compose sehingga wajib diganti sebelum database pertama kali diinisialisasi.

## Akses Layanan & Akun Admin Awal

- Aplikasi: `http://localhost:3000`
- Katalog kelas: `http://localhost:3000/kelas`
- Halaman masuk siswa: `http://localhost:3000/masuk`
- Panel admin: `http://localhost:3000/admin/masuk` (gunakan `ADMIN_DEFAULT_EMAIL` / `ADMIN_DEFAULT_PASSWORD` dari `.env`)
- Sesi API: `http://localhost:3000/api/auth/get-session`
- Kesehatan aplikasi & database: `http://localhost:3000/api/health` (`200` saat sehat, `503` bila database tidak tersedia)
- Mailpit (UI email lokal): `http://localhost:8025` (SMTP `127.0.0.1:1025`)

Pada branch `main`, seed hanya membuat akun `SUPER_ADMIN` dari `ADMIN_DEFAULT_NAME`, `ADMIN_DEFAULT_EMAIL`, dan `ADMIN_DEFAULT_PASSWORD`; tidak ada siswa demo, kelas, paket, rekening dummy, sertifikat, maupun template sertifikat bawaan. Versi dengan data contoh (siswa demo `siswa.demo@example.com`, 5 kelas contoh, 1 paket bundling, dan aset `prisma/seed-assets/`) tersimpan di branch `demo/with-sample-courses`.

## Menambahkan 10 Kelas untuk Bahan Test

Branch `main` adalah **versi kosongan**: fresh clone dengan `cp .env.example .env` lalu `docker compose up -d --build` langsung jalan tanpa mengedit `.env`, dan hanya membuat 1 akun `SUPER_ADMIN`. Pada kondisi awal ini jumlah kelas, paket, sertifikat, template sertifikat, rekening dummy, dan siswa demo semuanya `0`.

Untuk mencoba aplikasi dengan data uji, tersedia dua opsi:

- **Opsi A (Direkomendasikan, 10 kelas lengkap ±4,0 GiB (±4,3 GB desimal) via Release Complete):** impor 380 video `.mp4`, 92 `slide-bab-XX.pdf`, dan 92 `kuis.json` (460 soal) ke database lokal memakai `scripts/import-materi.ts`.
- **Opsi B (Ringan, 5 kelas demo bawaan tanpa unduh ±4,0 GiB (±4,3 GB desimal)):** gunakan branch `demo/with-sample-courses` yang menyimpan seed demo lama. Branch `main` tetap kosongan dan tidak membuat data demo.

### Profil Rilis: Lite vs Complete

Materi bawaan 10 kelas tidak disimpan di riwayat Git karena ukurannya ±4,0 GiB (±4,3 GB desimal), melebihi batas single push Git 2 GiB, sehingga dibagikan sebagai aset GitHub Release.

| Versi | Sumber | Isi |
|---|---|---|
| `v1.0-lite` | Branch `main` / release [`v1.0-lite`](https://github.com/salimrama/programmer-zaman-purba-lms/releases/tag/v1.0-lite) | Source LMS bersih tanpa materi bawaan, cocok untuk mulai dari 0 atau kustom. |
| `v1.0-complete` | Release [`v1.0-complete`](https://github.com/salimrama/programmer-zaman-purba-lms/releases/tag/v1.0-complete) | Source LMS + 10 arsip ZIP materi `materi-*.zip` — total ±4,0 GiB (±4,3 GB desimal) — sebagai aset GitHub Release. |

Isi 10 arsip materi:

| Folder kelas | Arsip ZIP |
|---|---|
| `css dasar` | `materi-css-dasar.zip` |
| `git dasar` | `materi-git-dasar.zip` |
| `html dasar` | `materi-html-dasar.zip` |
| `java dasar` | `materi-java-dasar.zip` |
| `javascript dasar` | `materi-javascript-dasar.zip` |
| `laravel dasar` | `materi-laravel-dasar.zip` |
| `nodejs dasar` | `materi-nodejs-dasar.zip` |
| `php dasar` | `materi-php-dasar.zip` |
| `postgresql database` | `materi-postgresql-database.zip` |
| `python dasar` | `materi-python-dasar.zip` |

Total isi seluruh arsip: **380 video `.mp4`**, **92 `slide-bab-XX.pdf`**, dan **92 `kuis.json` (460 soal)** — total ±4,0 GiB (±4,3 GB desimal). Setiap folder kelas berisi subfolder `bab 1/`, `bab 2/`, dan seterusnya.

### Opsi A: Menambahkan 10 Kelas Lengkap — ±4,0 GiB (±4,3 GB desimal) — via Release `v1.0-complete`

#### Langkah 1: Pastikan Docker berjalan dan image up-to-date

Pastikan ketiga service berstatus `healthy`:

```bash
docker compose ps
# db, mailpit, dan app harus berstatus healthy
```

Jika container `app` sebelumnya dibangun dari commit lama sebelum skrip `scripts/import-materi.ts` tersedia, rebuild image terlebih dahulu:

```bash
docker compose up -d --build
```

#### Langkah 2: Unduh 10 arsip `materi-*.zip` dari Release `v1.0-complete`

Buka halaman release [v1.0-complete](https://github.com/salimrama/programmer-zaman-purba-lms/releases/tag/v1.0-complete), lalu unduh kesepuluh file `materi-*.zip` ke folder `storage/import-materi/`. Alternatif lewat GitHub CLI:

```bash
mkdir -p storage/import-materi
gh release download v1.0-complete \
  --repo salimrama/programmer-zaman-purba-lms \
  --pattern "materi-*.zip" \
  --dir storage/import-materi
```

#### Langkah 3: Ekstrak langsung ke `storage/import-materi/`

Linux / macOS / Git Bash:

```bash
mkdir -p storage/import-materi
for f in storage/import-materi/materi-*.zip; do
  unzip -q "$f" -d storage/import-materi
done
```

Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force -Path storage\import-materi | Out-Null
Get-ChildItem storage\import-materi\materi-*.zip | ForEach-Object {
  Expand-Archive -Path $_.FullName -DestinationPath storage\import-materi -Force
}
```

Struktur folder yang benar (10 folder kelas langsung di dalam `storage/import-materi/`, bukan bersarang ganda):

```text
storage/import-materi/
├── css dasar/
│   ├── bab 1/
│   │   ├── 01-....mp4
│   │   ├── slide-bab-01.pdf
│   │   └── kuis.json
│   ├── bab 2/
│   └── ...
├── git dasar/
├── html dasar/
├── java dasar/
├── javascript dasar/
├── laravel dasar/
├── nodejs dasar/
├── php dasar/
├── postgresql database/
└── python dasar/
```

Jika UID user host Linux berbeda dari `1000` (container berjalan sebagai `uid=1000(node)`) dan muncul error izin, jalankan:

```bash
sudo chown -R 1000:1000 storage/import-materi
```

#### Langkah 4: Uji coba aman (`--dry-run`)

```bash
docker compose exec app npm run import:materi -- --dry-run
```

Tanpa opsi `--source`, importer membaca folder default `<STORAGE_ROOT>/import-materi` (di container: `/app/storage/import-materi`). Untuk folder sumber lain:

```bash
docker compose exec app npm run import:materi -- --source /app/storage/<folder-materi> --dry-run
```

Mode `--dry-run` memvalidasi struktur folder, file video dan slide, durasi, jumlah halaman PDF, dan `kuis.json` tanpa menulis apa pun ke database atau `storage/`.

#### Langkah 5: Jalankan impor sebenarnya

```bash
docker compose exec app npm run import:materi
```

Opsi folder kustom juga berlaku tanpa `--dry-run`:

```bash
docker compose exec app npm run import:materi -- --source /app/storage/<folder-materi>
```

Proses ini **idempoten**: kelas dengan `Course.slug` atau `certPrefix` yang sudah ada akan dilewati tanpa menimpa data lama. Setiap kelas dibuat dalam satu transaksi Prisma (kelas, bab, materi, dan kuis); jika transaksi gagal, file yang sudah disalin untuk kelas tersebut otomatis di-rollback atau dihapus. Kelas hasil impor dibuat dengan status **Draft** (`DRAFT`), harga awal `Rp139.000`, level `PEMULA`, `hasCertificateTemplate = false`, `certificateTemplateId = null`, serta seluruh materi pada Bab 1 (video, slide, dan kuis) ditandai `isFreePreview = true`; Bab 2 dan seterusnya `isFreePreview = false`.

#### Langkah 6: Siapkan bahan test penuh di Panel Admin

1. Masuk ke panel admin di `http://localhost:3000/admin/masuk` memakai `ADMIN_DEFAULT_EMAIL` dan `ADMIN_DEFAULT_PASSWORD` dari `.env`.
2. Buka menu Kelas (`http://localhost:3000/admin/kelas`) lalu filter status **Draft** untuk melihat kesepuluh kelas hasil impor.
3. Jika ingin mengetes katalog publik dan alur siswa:
   - Tinjau harga, deskripsi, bab, materi, kuis, dan cakupan *free preview* Bab 1 (semua materi Bab 1 gratis dipreview, Bab 2+ terkunci), lalu sesuaikan bila diperlukan.
   - Buat **template sertifikat** di `/admin/sertifikat`, lalu pasangkan template ke kelas yang akan diterbitkan. Status **Terbit** (`PUBLISHED`) terkunci sampai kelas terhubung ke template; satu template dapat dipakai banyak kelas.
   - Tambahkan **rekening bank aktif** di `/admin/rekening` jika ingin mengetes checkout dan verifikasi pembayaran transfer manual.
   - Ubah status kelas yang sudah terhubung template menjadi **Terbit** (`PUBLISHED`) di `/admin/kelas`, lalu simpan. Kelas tampil di katalog publik `/kelas`.
   - Buat akun siswa uji lewat `/daftar`, lalu buka Mailpit lokal `http://localhost:8025` untuk melihat email verifikasi/notifikasi. Verifikasi email sebelum login sebagai siswa.

Setelah impor selesai dan diverifikasi, folder sumber sementara boleh dihapus untuk membebaskan ruang ±4,0 GiB (±4,3 GB desimal):

```bash
rm -rf storage/import-materi
```

Di Windows PowerShell:

```powershell
Remove-Item -Recurse -Force storage\import-materi
```

### Opsi B: 5 Kelas Demo Bawaan — Tanpa Unduh ±4,0 GiB (±4,3 GB desimal)

Jika tidak ingin mengunduh ±4,0 GiB (±4,3 GB desimal), gunakan branch `demo/with-sample-courses`:

```bash
git switch demo/with-sample-courses
cp .env.example .env
docker compose up -d --build
```

Branch tersebut menjalankan seed demo lama yang membuat 5 kelas contoh (Golang, React, JavaScript, HTML/CSS, SQL), 1 paket bundling, siswa demo, rekening dummy, dan aset contoh `prisma/seed-assets/` beserta file fisik legacy `storage/templates/certificate-base.pdf`. Tabel `certificate_template` di seed demo bernilai `0` (kelas demo memakai flag legacy `hasCertificateTemplate=true` dengan `certificateTemplateId=null`). Branch `main` tetap kosongan; untuk kembali ke versi kosongan jalankan `git switch main`. Catatan: `tests/e2e/phase3.spec.ts` bergantung pada data/aset demo branch ini.

### Catatan Tooling & Troubleshooting Singkat

- Image Docker runner belum memasang `ffmpeg`/`ffprobe` (lihat `Dockerfile`). `scripts/import-materi.ts` mencoba `ffprobe` lebih dulu lalu otomatis memakai parser durasi MP4 `mvhd` bawaan untuk video `.mp4` standar, sehingga impor tetap dapat berjalan tanpa `ffmpeg`; pasang `ffmpeg`/`ffprobe` di container/host hanya bila membutuhkan probing tambahan.
- Jika muncul `Folder sumber tidak ditemukan: /app/storage/import-materi`, pastikan 10 folder kelas berada langsung di `storage/import-materi/` (tidak bersarang ganda), atau jalankan importer dengan `--source /app/storage/<folder-materi>`.
- Jika terjadi error izin file di Linux, jalankan `sudo chown -R 1000:1000 storage/import-materi`, lalu ulangi uji `--dry-run`.
- Detail perilaku importer dan cara menjalankan importer dari host tersedia di [docs/MATERI.md](docs/MATERI.md).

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

# Kosongkan file runtime storage (kecuali .gitkeep)
for d in articles avatars certificates proofs slides templates videos; do
  find "storage/$d" -mindepth 1 -depth ! -name .gitkeep -delete
done

# Hapus folder sumber impor sementara bila ada
rm -rf storage/import-materi

docker compose up -d --build
```

Semua isi runtime `storage/` (termasuk `storage/templates/`) dikosongkan kecuali `.gitkeep`; folder sementara `storage/import-materi` ikut dihapus bila ada, dan tidak ada lagi `certificate-base.pdf`. Setelah container sehat, seed berjalan ulang dan hanya membuat akun `SUPER_ADMIN` awal (mode kosongan; tidak ada kelas/aset demo yang dibuat ulang).

### Reset Cepat ke Kondisi 0 (Satu Perintah)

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

Script akan menghentikan stack dev, mengosongkan `docker-data/` dan seluruh subfolder runtime `storage/` (termasuk `storage/templates/`, kecuali semua `.gitkeep`), menghapus folder sementara `storage/import-materi` bila ada, membuat `.env` dari `.env.example` hanya bila `.env` belum ada, lalu menyalakan ulang `db`, `mailpit`, dan `app` hingga semuanya `healthy`. Setelah sehat, seed hanya membuat 1 akun admin awal (mode kosongan; tanpa kelas, siswa demo, paket, atau aset media). Opsi `--clean-only` berhenti setelah pembersihan tanpa menyalakan ulang container, dan `--rmi` ikut menghapus image Docker lokal proyek ini.

## Backup & Deployment

- **Backup pengembangan lokal** (memakai `docker-compose.yml`):
  ```bash
  USE_DEV_COMPOSE=true ./scripts/backup.sh backup
  ```
- **Restore:**
  ```bash
  USE_DEV_COMPOSE=true ./scripts/backup.sh restore <timestamp> --yes
  ```
  Jika container `app` sedang berjalan saat restore, script otomatis me-restart `app` setelah database dan `storage/` dipulihkan, lalu menunggu hingga `app` kembali `healthy` agar bind mount `./storage` membaca inode direktori baru. Jika `app` tidak sedang berjalan, script mencetak pengingat untuk menyalakannya (`docker compose up -d`). Sebagai langkah jaga-jaga manual, jalankan `docker compose restart app` (atau `docker compose up -d --no-build --force-recreate app`) lalu cek `/api/health`.
- Skrip backup default memakai `docker-compose.prod.yml` bila file tersebut ada. Log skrip akan menampilkan file compose yang dipakai dan mengingatkan `USE_DEV_COMPOSE=true` untuk lokal. Script mewajibkan `sha256sum` untuk membuat file checksum `backup-<timestamp>.sha256` dan memverifikasinya sebelum restore, memvalidasi timestamp serta isi arsip `storage/` (menolak path absolut, `..`, symlink/hardlink, dan tipe khusus), serta mem-parse `.env` tanpa `source`/evaluasi shell.
- **Deployment produksi:** lihat `docs/DEPLOYMENT.md` dan `docker-compose.prod.yml`. Di produksi wajib ganti `BETTER_AUTH_SECRET`, `ADMIN_DEFAULT_PASSWORD`, dan `POSTGRES_PASSWORD`, set `SEED_DEMO=false`, serta pastikan `ALLOW_INSECURE_DEV_DEFAULTS=false`. Seed produksi (`prisma/seed.ts`) keluar non-zero bila `BETTER_AUTH_SECRET`, `ADMIN_DEFAULT_PASSWORD`, atau `POSTGRES_PASSWORD` (jika diset) masih memakai nilai default `.env.example`. Server Next.js tetap dapat menyala dengan `/api/health` mengembalikan `200`, tetapi halaman dan endpoint auth gagal selama `BETTER_AUTH_SECRET` masih default; `POSTGRES_PASSWORD` tidak divalidasi oleh container `db` maupun Docker Compose sehingga wajib diganti sebelum database pertama kali diinisialisasi. `prisma db push` dan seed produksi dijalankan manual setelah backup.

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

Catatan: `npm run build` sudah menjalankan `prisma generate && next build`. `npm run dev`/`npm run start` memakai port `3000`; pastikan container `app` sudah dihentikan agar tidak terjadi `EADDRINUSE`. `npx tsc --noEmit` juga memerlukan Prisma Client hasil `npx prisma generate` terlebih dahulu bila dijalankan terpisah dari `npm run build`.

Catatan `npm run start`: `next start` berjalan dengan `NODE_ENV=production`, sehingga `BETTER_AUTH_SECRET` default `DEV_ONLY_...` dari `.env.example` ditolak oleh `src/lib/auth.ts`; `/api/health` tetap dapat mengembalikan `200`, tetapi halaman dan endpoint auth gagal. Untuk uji cepat lokal, jalankan `ALLOW_INSECURE_DEV_DEFAULTS=true npm run start` (PowerShell: `$env:ALLOW_INSECURE_DEV_DEFAULTS="true"; npm run start`), atau isi `BETTER_AUTH_SECRET` acak dengan `openssl rand -base64 32` di `.env` sebelum `npm run start`. `npm run dev` berjalan dalam mode pengembangan sehingga tidak memerlukan langkah ini.

### Pengujian Unit & Integration

```bash
npm run test:unit                     # fuzzy + certificate-template + audit-core + contact-email
npm run test:fuzzy                    # mesin pencarian fuzzy
npm run test:certificate-template     # aturan penugasan template sertifikat
npm run test:security-core            # rate limit, origin/body guard, storage realpath
npm run test:order-rules              # kupon, paket, snapshot order, konflik, status
npm run test:quiz-certificate-core    # snapshot/versi kuis, helper sertifikat, antrean render
npm run test:audit-core               # security-core + order-rules + quiz-certificate-core
npm run test:contact-email            # email notifikasi kontak admin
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
- **Kompatibilitas `tests/e2e/phase3.spec.ts`:** file ini berisi dua test (`alur E2E kritis fase 3` dan `cron worker mengubah pesanan kedaluwarsa dan membersihkan audit log lama`) dan keduanya bergantung pada data/aset demo (`golang-untuk-pemula`, `siswa.demo@example.com`, rekening aktif, `prisma/seed-assets/slides/contoh_slide.pptx`, dan `prisma/seed-assets/videos/contoh_video.mp4`) yang sudah dihapus dari `main`. Pada `main` fresh, test pertama gagal (`ENOENT` aset demo) dan test kedua tidak dijalankan karena mode serial; tidak ada test E2E di `main` yang lulus tanpa menyediakan data/aset ekuivalen. Jalankan suite E2E penuh di branch `demo/with-sample-courses`, atau sediakan data/aset ekuivalen terlebih dahulu di `main`.
- `E2E_BASE_URL` dapat diubah bila aplikasi berjalan di URL lain.

## Troubleshooting

- **`Folder sumber tidak ditemukan: /app/storage/import-materi` saat `npm run import:materi`**
  Branch `main` tidak menyertakan materi/aset bawaan. Unduh dan ekstrak 10 arsip materi Release `v1.0-complete` ke `storage/import-materi/`, atau jalankan importer dengan `--source <folder>` (lihat bagian Menambahkan 10 Kelas untuk Bahan Test dan `docs/MATERI.md`). Aset demo 5 kelas hanya tersedia di branch `demo/with-sample-courses`.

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
  Buka `/verifikasi-email` (halaman tujuan setelah pendaftaran), lalu masukkan kode OTP 6 digit dari email terdaftar; Mailpit lokal ada di `http://localhost:8025` dengan subjek `Kode verifikasi akun Programmer Zaman Purba`. Kode berlaku 10 menit; gunakan tombol `Kirim ulang kode OTP` di halaman verifikasi (jeda 60 detik) atau tombol `Verifikasi dengan kode OTP` di halaman masuk untuk meminta kode baru. Pastikan `SMTP_HOST`/`SMTP_PORT` dan kredensial SMTP benar. Akun yang dibuat manual oleh admin atau seed sudah berstatus terverifikasi.

- **Data upload/sertifikat tidak dapat ditulis**
  Pastikan `./storage` dan subfoldernya writable oleh uid `1000`, font offline tersedia di `assets/fonts/`, dan Chromium/LibreOffice terpasang di image runner.

## Daftar Dokumentasi Lain

- `docs/DEPLOYMENT.md` — panduan deployment produksi, reverse proxy, backup/restore, rotasi secret, dan checklist go-live.
- `docs/MATERI.md` — dua profil distribusi (Lite dan Complete), aset GitHub Release, dan cara impor materi bawaan dengan `npm run import:materi`.
- `docs/design/user/` dan `docs/design/admin/` — referensi visual desain (file ekspor PNG).
