# Dua Versi Distribusi & Impor Materi Bawaan

Proyek ini memiliki dua profil distribusi dari **satu codebase**:

| Profil | Sumber | Isi |
|---|---|---|
| **Lite (tanpa materi bawaan)** | Branch `main` / release `v1.0-lite` | Kode LMS, schema Prisma, seed kosongan (hanya 1 akun `SUPER_ADMIN` awal; 0 kelas, paket, siswa demo, rekening dummy, sertifikat, dan template sertifikat). `storage/` hanya berisi `.gitkeep`. |
| **Complete (dengan materi bawaan)** | Release `v1.0-complete` | Kode yang sama + 10 arsip kelas (`materi-*.zip`) berisi video, slide PDF, dan `kuis.json`. Materi tidak disimpan di history Git. |

> **Versi berisi kelas contoh:** branch `demo/with-sample-courses` menyimpan versi lama yang berisi 5 kelas contoh, 1 paket bundling, siswa demo, rekening dummy, serta aset seed (`prisma/seed-assets/` dan `storage/templates/certificate-base.pdf`). Branch `main` sendiri sengaja 100% kosongan dan tidak membuat data demo saat fresh start.

Materi berukuran total ±4 GB sehingga tidak di-commit ke Git. Materi dibagikan melalui aset GitHub Release, lalu dimasukkan ke database dan `storage/` dengan skrip importer idempoten.

## Isi Release `v1.0-complete`

- `materi-css-dasar.zip`
- `materi-git-dasar.zip`
- `materi-html-dasar.zip`
- `materi-java-dasar.zip`
- `materi-javascript-dasar.zip`
- `materi-laravel-dasar.zip`
- `materi-nodejs-dasar.zip`
- `materi-php-dasar.zip`
- `materi-postgresql-database.zip`
- `materi-python-dasar.zip`

Setiap arsip berisi satu folder kelas (`css dasar/`, `git dasar/`, dst.) dengan struktur `bab 1/`, `bab 2/`, ... berisi file `.mp4`, `slide-bab-XX.pdf`, dan `kuis.json`.

## Memasang Versi Complete

1. Jalankan stack dan pastikan image sudah memuat skrip importer terbaru:

```bash
docker compose up -d --build
```

2. Unduh seluruh arsip materi ke folder sementara di dalam `storage/` agar terlihat oleh container `app`:

```bash
mkdir -p storage/import-materi
gh release download v1.0-complete \
  --repo salimrama/programmer-zaman-purba-lms \
  --pattern "materi-*.zip" \
  --dir storage/import-materi
```

3. Ekstrak arsip di folder tersebut (Linux/macOS/Git Bash):

```bash
cd storage/import-materi
for f in materi-*.zip; do unzip -q "$f"; done
cd ../..
```

Di Windows, ekstrak manual seluruh ZIP ke `storage\import-materi\` sehingga di dalamnya terdapat folder `css dasar`, `git dasar`, ..., `python dasar`.

4. Uji kering tanpa menulis apa pun ke database/storage:

```bash
docker compose exec -T app npm run import:materi -- --source /app/storage/import-materi --dry-run
```

5. Jalankan impor:

```bash
docker compose exec -T app npm run import:materi -- --source /app/storage/import-materi
```

6. Hapus folder sumber sementara setelah selesai:

```bash
rm -rf storage/import-materi
```

Jika menjalankan aplikasi di host (bukan Docker) dan `DATABASE_URL` dapat dijangkau dari host, skrip bisa dijalankan langsung:

```bash
npm run import:materi -- --source "/path/ke/folder/materi" --dry-run
npm run import:materi -- --source "/path/ke/folder/materi"
```

## Perilaku Importer

- Membaca hanya kelas yang foldernya tersedia di folder sumber; folder kelas yang tidak ada dilewati.
- Membuat seluruh kelas dengan status **`DRAFT`**, `hasCertificateTemplate = false`, `certificateTemplateId = null`, dan seluruh materi Bab 1 ditandai **`isFreePreview = true`** (Bab 2+ tetap `false`).
- Menyalin file video ke `storage/videos/<slug>-bab-<XX>-<nama>-<8hex>.mp4` dan slide ke `storage/slides/<slug>-bab-<XX>-slide-<8hex>.pdf`; path di database selalu relatif terhadap `STORAGE_ROOT`.
- Memvalidasi magic bytes video/PDF, menghitung durasi video, menghitung halaman PDF dengan `pdf-lib`, serta memvalidasi struktur `kuis.json`. Kuis kosong/rusak dilewati dengan peringatan dan tidak dibuat sebagai materi `QUIZ` 0 soal. Image Docker runner belum memasang `ffmpeg`/`ffprobe`; skrip mencoba `ffprobe` lebih dulu lalu otomatis memakai parser MP4 `mvhd` bawaan untuk video `.mp4` standar.
- Idempoten: jika `Course.slug` (atau `certPrefix`) sudah ada, kelas dilewati tanpa menimpa data lama.
- Satu transaksi Prisma per kelas. Jika transaksi gagal, file yang sudah disalin untuk kelas tersebut dihapus kembali.
- Mencatat `AuditLog` untuk impor kelas draft dan pengaturan preview gratis Bab 1 menggunakan akun `SUPER_ADMIN`/`ADMIN` aktif yang sudah ada.

## Versi Lite

Clone branch `main` (atau unduh release `v1.0-lite`) lalu jalankan `docker compose up -d --build`. Tidak ada materi 10 kelas yang ditambahkan; `storage/` bersih (hanya `.gitkeep`) dan database hanya berisi 1 akun `SUPER_ADMIN` awal dari `.env` (tanpa kelas, paket, siswa demo, rekening dummy, maupun sertifikat/template bawaan).
