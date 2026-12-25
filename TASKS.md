# TASKS.md — Peta Eksekusi Bertahap & Paralel

Dokumen ini menjadi panduan eksekusi bagi **Lead Architect (Orchestrator)** dan **Sub-Agent OpenCode**. Pastikan setiap item dicentang (`[x]`) setelah diuji dan lulus `npx tsc --noEmit` serta `npm run lint`.

---

## TAHAP 0: Fondasi Bersama (Dikerjakan Berurutan oleh 1 Agen Utama)
> **Wajib selesai 100% sebelum memecah pekerjaan ke Sub-Agent Paralel.**

### 0.1 Infrastruktur Docker & Penyimpanan Lokal
- [x] Buat `Dockerfile` berbasis Node 20 LTS yang menginstal paket sistem `libreoffice-impress` / `libreoffice-writer` (untuk konversi `.ppt`/`.pptx` ke `.pdf` secara *headless*) serta dukungan font standar.
- [x] Buat `docker-compose.yml` dengan layanan:
  - `app` (Next.js port `3000`, *bind mount* `./storage:/app/storage`).
  - `db` (PostgreSQL 16 dengan *bind mount* `./docker-data:/var/lib/postgresql/data` dan *healthcheck*).
  - `mailpit` (SMTP lokal port `1025`, Web UI port `8025`).
- [x] Siapkan utilitas manajemen file lokal di `src/lib/storage.ts` (validasi ekstensi, ukuran maks 2 MB untuk gambar/bukti transfer, pembuatan path aman di `STORAGE_ROOT` untuk `articles/`, `avatars/`, `certificates/`, `proofs/`, `slides/`, `videos/`).
- [x] Buat Route Handler terproteksi `src/app/api/files/[...path]/route.ts` untuk menyajikan file dari `STORAGE_ROOT` (termasuk dukungan *HTTP Range Request `206 Partial Content`* untuk streaming video `.mp4`, serta validasi hak akses sesi/admin/enrollment).

### 0.2 Database Prisma 7 & Seeding Awal
- [x] Implementasikan seluruh enum dan model pada `prisma/schema.prisma` sesuai `SCHEMA.md` (pertahankan `prisma7.config.ts`).
- [x] Konfigurasikan klien database singleton dengan adapter PostgreSQL Prisma 7 (`pg` + `@prisma/adapter-pg`) di `src/lib/db.ts`.
- [x] Buat utilitas generator kode urut berbasis transaksi (`INV-YYMM-XXXX`, `KLS-YYMM-XXXX`, `PKT-YYMM-XXXX`, `KPN-YYMM-XXXX`, `SIS-YYMM-XXXX`, `ADM-YYMM-XXXX`, `PZP-...`) di `src/lib/sequence.ts`.
- [x] Buat script `prisma/seed.ts` (jalankan via `tsx`) yang mengisi:
  - 1 akun `SUPER_ADMIN` default dari variabel `.env` (`ADMIN_DEFAULT_*`).
  - 1 akun `STUDENT` demo (`siswa.demo@example.com` / `SiswaDemo123!`) untuk pengujian.
  - Rekening bank awal (`BCA` aktif, `Mandiri` nonaktif).
  - Contoh kelas awal (`Golang untuk Pemula`, `React Fundamentals`, `Dasar JavaScript`, `HTML & CSS Fundamental`, `Database SQL`) lengkap dengan bab, 4 tipe materi contoh, serta 1 paket *bundling* (`Paket Fullstack`).

### 0.3 Autentikasi, Middleware & Helper Inti
- [x] Konfigurasikan `better-auth` di `src/lib/auth.ts` dan `src/app/api/auth/[...all]/route.ts` lengkap dengan plugin `admin` dan `twoFactor` (TOTP).
- [x] Buat `src/proxy.ts` (konvensi Next.js 16, menggantikan `src/middleware.ts`) untuk:
  - Melindungi seluruh rute `/admin/*` (kecuali `/admin/masuk`) agar hanya bisa diakses oleh `ADMIN` dan `SUPER_ADMIN` berstatus `ACTIVE`.
  - Melindungi rute siswa (`/kelas-saya`, `/belajar`, `/checkout`, `/pesanan`, `/profil`, `/notifikasi`) dan mengarahkan sesi habis ke `/sesi-berakhir`.
- [x] Buat helper pencatat `AuditLog` (`src/lib/audit.ts`), helper notifikasi dalam aplikasi (`src/lib/notify.ts`), dan pengirim email Nodemailer + pencatat `EmailLog` (`src/lib/mailer.ts`).

### 0.4 Design System & Komponen UI Bersama
- [x] Konfigurasikan font *Serif* (`Playfair Display`) dan *Sans-Serif* (`Plus Jakarta Sans`) serta token warna dan *hard offset shadow* pada `src/app/layout.tsx` dan `src/app/globals.css` sesuai `DESIGN_SYSTEM.md`.
- [x] Bangun komponen primitif UI di `src/components/ui/`: `Button`, `Card`, `Badge`, `Input`, `Select`, `Textarea`, `Modal` (Radix Dialog), `Accordion` (Radix Accordion), `Tabs` (Radix Tabs), `Switch` (Radix Switch), `Pagination`, `EmptyState`, dan `ToastProvider` (`sonner`).
- [x] Bangun komponen kerangka layout di `src/components/layout/`:
  - `PublicNavbar.tsx` (Floating pill navbar + dropdown akun siswa).
  - `PublicFooter.tsx` (Footer 3 kolom).
  - `AdminSidebar.tsx` (Sidebar tetap `#182218` lengkap dengan counter badge `Forum` dan tombol `Lihat situs` / `keluar`).
- [x] Verifikasi Tahap 0: jalankan `npx prisma validate`, `npx tsc --noEmit`, dan `npm run lint`.

---

## TAHAP 1: Eksekusi Paralel (4 Sub-Agent Bekerja Bersamaan)
> **Setiap Sub-Agent hanya boleh mengubah file di wilayahnya sesuai `AGENTS.md`.**

### Track 1A — Autentikasi, Onboarding, Publik & Katalog
*Wilayah file: `src/app/(auth)/**`, `src/app/(public)/**`, `src/app/not-found.tsx`, `src/app/error.tsx`, `src/app/offline/**`, `src/app/sesi-berakhir/**`, `src/app/api/public/**`, `src/app/api/onboarding/**`.*

- [x] **Halaman Autentikasi (`src/app/(auth)/`):**
  - `/masuk`: Split-card 2 kolom (form login + kartu limau `01`), dukungan verifikasi kode 2FA TOTP jika aktif.
  - `/daftar`: Split-card 2 kolom (kartu ungu `02` + form registrasi dengan validasi password $\ge 8$ karakter huruf & angka), otomatis arahkan ke `/onboarding`.
  - `/admin/masuk`: Split-card 2 kolom (form login admin + kartu limau berikon gembok), validasi role `ADMIN` / `SUPER_ADMIN`.
- [x] **Onboarding 4 Langkah (`src/app/(auth)/onboarding/page.tsx` & `src/app/api/onboarding/route.ts`):**
  - Stepper 4 langkah dengan progress bar atas dan tombol `Lewati dulu`: (1) Fokus belajar, (2) Tingkat pengalaman, (3) Minat teknologi maks 3 pilihan, (4) Target waktu belajar mingguan -> simpan ke `User.onboardingData`.
- [x] **Halaman Publik & Katalog (`src/app/(public)/`):**
  - `/` (Beranda): Hero section editorial, sorotan paket unggulan, rekomendasi kelas berdasarkan `onboardingData` (atau kelas populer untuk pengunjung), dan CTA daftar.
  - `/kelas`: Header + ilustrasi *stacked cards* `AI Agent`, pencarian real-time, filter kategori pill (`Semua`, `AI Agent`, `Arsitektur`, `Database`, `DevOps`, `Framework`, `Fundamental`, `Mobile`, `Pemrograman`, `Quality Assurance`, `Tools`), grid kartu tema (`Coral`, `Lime`, `Purple`) dengan harga coret diskon, paginasi, dan empty state `Tidak ada kelas yang cocok` + `Reset filter`.
  - `/kelas/[slug]`: Detail kelas, daftar kurikulum BAB & Materi (buka modal/player preview untuk materi `isFreePreview = true`), info sertifikat, dan tombol `Beli kelas` atau `Lanjutkan belajar`.
  - `/paket` & `/paket/[slug]`: Header + ilustrasi *stacked cards* `Paket Fullstack`, kartu hero `PALING LENGKAP` + badge hemat, grid kartu paket lainnya, FAQ accordion 3 item, kartu bantuan `Masih ragu? Tanya admin`, serta halaman detail paket (`Yang akan dipelajari`, `Persyaratan`, `Beli paket`).
- [x] **Legal, Kontak Admin & Halaman Sistem:**
  - `/syarat`, `/privasi`, `/kebijakan-refund` (layout 2 kolom dengan navigasi daftar isi `Di halaman ini`).
  - `/kontak` + `POST /api/public/contact` (simpan pesan ke `SupportMessage`).
  - `src/app/not-found.tsx` (`404`), `src/app/error.tsx` (`500`), `src/app/sesi-berakhir/page.tsx`, dan `src/app/offline/page.tsx`.

### Track 1B — Checkout, Pembayaran Manual & Manajemen Pesanan Siswa
*Wilayah file: `src/app/(student)/checkout/**`, `src/app/(student)/pesanan/**`, `src/app/api/orders/**`, `src/app/api/coupons/validate/**`, `src/lib/payment/**`.*

- [x] **Arsitektur Payment Adapter (`src/lib/payment/`):**
  - Buat antarmuka `PaymentGateway` (`adapter.ts`) dan implementasi `ManualBankTransferProvider` (`manual-bank.ts`) agar siap ditambah payment gateway otomatis di masa depan.
- [x] **Halaman Checkout (`src/app/(student)/checkout/page.tsx` & `POST /api/coupons/validate` & `POST /api/orders`):**
  - Tampilkan ringkasan kelas/paket yang dibeli (cegah pembelian ganda jika siswa sudah punya `Enrollment` aktif untuk kelas tersebut).
  - Pilihan rekening bank aktif (`BankAccount`) dengan tombol `Salin` nomor rekening.
  - Input kode kupon (`Terapkan`) dengan validasi tanggal berlaku, kuota, minimal belanja, cakupan produk (`ALL` / `SPECIFIC_COURSES` / `SPECIFIC_PACKAGES`), dan perhitungan potongan `%` atau `Rp`.
  - Buat `Order` (`PENDING_PAYMENT`, `expiresAt = now + 24 jam`, catat `timelineLogs` awal) dan antrekan email `order_created`.
- [x] **Unggah Bukti Transfer & Konfirmasi (`src/app/(student)/pesanan/[invoice]/bayar/page.tsx` & `POST /api/orders/[invoice]/proof`):**
  - Kartu `Transfer ke` + tombol `Salin`, kartu `Nota pembayaran`, tombol `Batalkan pesanan` (`POST /api/orders/[invoice]/cancel`).
  - Area unggah bukti transfer (`.jpg`/`.png` maks 2 MB) ke `storage/proofs/`, pratinjau gambar, tombol `Ganti foto` & `Hapus bukti`.
  - Kirim bukti -> ubah status ke `PENDING_VERIFICATION` -> tampilkan layar konfirmasi **`Pembayaran terkirim`** dengan stepper 3 tahap.
- [x] **Riwayat Pesanan & Pengajuan Refund (`src/app/(student)/pesanan/page.tsx`, `[invoice]/page.tsx`, `POST /api/orders/[invoice]/refund`):**
  - Daftar pesanan siswa dengan banner limau pengingat `Unggah bukti` dan tab filter status.
  - Halaman detail pesanan: 3 kartu KPI, kartu `Akses kelas` (`Buka kelas ->`), unduh bukti bayar, `Riwayat status` (*timeline*), serta modal/form **`Ajukan refund`** (hanya aktif jika `status === 'APPROVED'` dan $\le 24$ jam sejak `verifiedAt`).

### Track 1C — Portal Belajar Siswa, Course Player, Kuis, Sertifikat & Profil
*Wilayah file: `src/app/(student)/kelas-saya/**`, `src/app/(student)/belajar/**`, `src/app/(student)/notifikasi/**`, `src/app/(student)/profil/**`, `src/components/player/**`, `src/components/student/**`, `src/app/api/learning/**`, `src/app/api/forum/**`, `src/app/api/profile/**`, `src/lib/pdf/**`.*

- [x] **Dashboard Kelas Saya (`src/app/(student)/kelas-saya/page.tsx`):**
  - Kartu sorotan limau `Terakhir dipelajari` dengan progress bar, filter tab (`Semua`, `Sedang dipelajari`, `Selesai`), dan grid kartu kelas siswa.
- [x] **Engine Sequential Learning & Course Player (`src/app/(student)/belajar/[slug]/page.tsx` & `src/components/player/*`):**
  - Verifikasi `Enrollment.status === 'ACTIVE'`.
  - Terapkan penguncian berurutan (*sequential learning*): materi ke-$n$ terkunci hingga materi ke-$(n-1)$ selesai (`MaterialProgress.isCompleted = true`).
  - **VideoPlayer:** Pemutar `@vidstack/react` untuk video lokal `.mp4` (`/api/files/videos/...`) & YouTube + tombol `Tandai selesai`.
  - **ArticleViewer:** Renderer JSON Tiptap + gambar artikel + tag + tombol `Tandai selesai`.
  - **SlideViewer:** Penampil PDF interaktif `react-pdf` dengan navigasi halaman (`4 / 24`) + tombol `Unduh PDF` & `Unduh PPTX`.
  - **QuizPlayer (`src/app/api/learning/quiz/[materialId]/route.ts`):** Acak urutan soal dan urutan 4 opsi jawaban tiap kali kuis dimuat/diulang; hitung skor di server; lulus jika `scorePercent >= 85` (tampilkan review jawaban & **Pembahasan**). Setiap pengiriman jawaban tetap menandai `isCompleted = true` dan membuka materi berikutnya meskipun skor `< 85%`; siswa dapat mengulang kuis acak untuk memperbaiki nilai.
- [x] **Diskusi Materi & Soal (`src/components/player/MaterialDiscussion.tsx` & `src/app/api/forum/*`):**
  - Form kirim pertanyaan baru per materi, tombol `Suka` (*toggle like*), tampilan balasan berbingkai tegas dengan badge hitam `Admin`.
- [x] **Generator Sertifikat PNG & Halaman Kelulusan (`src/lib/pdf/certificate.ts` & `src/app/(student)/belajar/[slug]/selesai/page.tsx`):**
  - Saat progres kelas mencapai `100%` dan syarat nilai kuis terpenuhi, generate nomor urut `{certPrefix}-XXXX`, render PNG memakai `CertificateTemplate` kustom berbasis Playwright/Chromium (fallback desain default `1123 × 794`), simpan ke `storage/certificates/`, buat record `Certificate`, kirim notifikasi, dan antrekan email `certificate_issued`.
  - Tampilkan halaman kelulusan (`Selamat, kelas selesai!`, kartu pratinjau sertifikat, tombol `Unduh sertifikat` & `Lihat sertifikat`, ringkasan belajar, dan 2 rekomendasi kelas berikutnya).
- [x] **Notifikasi & Profil Siswa (`src/app/(student)/notifikasi/page.tsx`, `profil/page.tsx` & `src/app/api/profile/*`):**
  - Daftar notifikasi + tandai sudah dibaca.
  - Halaman Profil: unggah avatar (`storage/avatars/`), modal `Ubah data pribadi`, modal `Ubah kata sandi`, aktivasi `Verifikasi dua langkah` (TOTP QR & verifikasi kode), serta *switch* `Preferensi email`.

### Track 1D — Seluruh Panel Admin & Background Cron Worker
*Wilayah file: `src/app/admin/**`, `src/components/admin/**`, `src/app/api/admin/**`, `src/lib/cron/**`, `src/lib/slide-converter/**`.*

- [x] **Dashboard Admin (`src/app/admin/page.tsx`):**
  - 4 KPI cards (`Total siswa`, `Pesanan baru`, `Pendapatan 30 hari`, `Antrean email`), widget `Antrean email` (Menunggu, Terkirim, Gagal + tabel log), tabel `Pesanan terbaru`, daftar `Aktivitas terbaru` (AuditLog), dan kartu hijau `Ringkasan`.
- [x] **Manajemen Pesanan, Verifikasi & Refund (`src/app/admin/pesanan/**` & `src/app/api/admin/orders/**`):**
  - Sub-tab `Semua pesanan`, `Verifikasi pembayaran`, dan `Refund` (dengan counter jumlah menunggu).
  - Halaman detail pesanan: pratinjau bukti transfer, aksi `Setujui pembayaran` (aktifkan `Enrollment`, increment `Coupon.usedCount`, email `access_granted`, tulis `AuditLog`) dan `Tolak pembayaran` (dengan alasan).
  - Halaman detail refund: tampilkan **progres belajar siswa** dan **rekomendasi persentase otomatis** (`0%` -> `100%`, `1–20%` -> `50%`, `>20%` -> `0%`), input persentase/nominal akhir admin, serta proses status hingga `COMPLETED` (otomatis ubah `Enrollment.status = REVOKED` & `Order.status = REFUNDED`).
- [x] **Manajemen Kelas, BAB, Materi & Konversi Slide (`src/app/admin/kelas/**`, `src/lib/slide-converter/libreoffice.ts`):**
  - Daftar kelas, Tambah kelas (`KLS-YYMM-XXXX`), Edit kelas dengan 4 metode diskon (`Tanpa diskon`, `Potongan nominal (Rp)`, `Potongan persen (%)`, `Harga langsung (Rp)`) + pratinjau harga akhir/badge `Gratis (Rp0)`, pilihan template sertifikat (satu kelas maksimal satu template, status `Terbit` terkunci jika belum terhubung), tautan `Edit desain`/`+ Buat baru` ke editor visual, pratinjau thumbnail template, dan zona hapus kelas.
  - Kelola BAB (tambah, hapus, sembunyikan/tampilkan) & halaman `Tambah/Edit materi` untuk 4 tipe: `Video` (upload `.mp4` ke `storage/videos/` atau YouTube URL + toggle `Jadikan preview gratis`), `Artikel` (upload gambar `1200x630` + editor rich-text Tiptap), `Kuis` (tambah soal dinamis + 4 pilihan + kunci jawaban + pembahasan), dan `Slide` (upload `.pdf` atau `.ppt/.pptx`; konversi otomatis PPT/PPTX ke PDF via LibreOffice headless & hitung jumlah halaman).
- [x] **Manajemen Paket, Siswa, Admin, Kupon & Sertifikat:**
  - `/admin/paket` (`/tambah`, `/[id]/edit`): kelola paket (`PKT-YYMM-XXXX`), pilih kelas anggota paket, penanda `Paling lengkap`, dan 3 mode harga.
  - `/admin/siswa` (`/[id]`, `/[id]/kelas`): KPI siswa, tambah siswa manual, aktif/nonaktifkan siswa, rincian kelas & progres belajar siswa.
  - `/admin/admin` (`/tambah`, `/[id]/edit`): khusus `SUPER_ADMIN` untuk menambah/edit/nonaktifkan/hapus admin.
  - `/admin/kupon` (`/tambah`, `/[id]/edit`): kelola kupon (`KPN-YYMM-XXXX`), potongan `Persen`/`Nominal`, cakupan produk, masa berlaku, kuota, dan zona hapus.
  - `/admin/sertifikat`: sub-tab `Sertifikat Terbit` (unduh/regenerate PNG, fallback PDF lama) dan `Template Sertifikat` (editor visual react-konva, unggah background PNG/JPG, tambah/edit/hapus aman).
- [x] **Audit Log, Forum Q&A, Pendapatan, Rekening & Akun Admin:**
  - `/admin/audit-log`: tabel rekaman aksi + filter + `Ekspor CSV` + info retensi 90 hari.
  - `/admin/forum` & `/admin/forum/[courseId]`: daftar kelas dengan counter pertanyaan menunggu, rincian per bab & materi, dan form balas pertanyaan sebagai `Admin` (mengirim notifikasi ke siswa).
  - `/admin/pendapatan`: KPI pendapatan, tabel riwayat transaksi terverifikasi, dan `Ekspor CSV`.
  - `/admin/rekening` (`/tambah`, `/[id]/edit`): kelola rekening bank tujuan transfer dengan kartu `Pratinjau` langsung dan tabel `Riwayat rekening`.
  - `/admin/profil` & `/admin/pengaturan`: ubah profil (dengan konfirmasi password saat ini), ganti password, dan *checkbox* notifikasi email admin.
- [x] **Cron Worker (`src/lib/cron/scheduler.ts`):**
  - Jalankan via Next.js `instrumentation.ts`: (1) setiap 5 menit ubah pesanan `PENDING_PAYMENT` dengan `expiresAt < now` menjadi `EXPIRED`; (2) setiap hari pukul 02.00 hapus `AuditLog` berusia `> 90 hari` dalam batch aman; (3) pukul 02.15 hapus `EmailLog` berusia `> 90 hari`; (4) pukul 02.30 bersihkan `ArticleMedia` orphan > 24 jam.

---

## TAHAP 2: Integrasi Akhir & Uji Alur Penuh (Orchestrator)
- [x] Jalankan pengecekan global: `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, dan `npm run build`.
- [x] Bangun dan jalankan seluruh layanan di Docker: `docker compose up -d --build`.
- [x] Jalankan `docker compose exec app npx prisma db push` dan `docker compose exec app npx tsx prisma/seed.ts`.
- [x] Verifikasi alur *end-to-end* menggunakan aset uji di `docs/test-assets/`:
  1. Login `SUPER_ADMIN`, tambah rekening/kelas/materi (video, artikel, kuis, slide PPTX terkonversi PDF), dan kalibrasi sertifikat.
  2. Daftar akun siswa baru, selesaikan onboarding 4 langkah, checkout dengan kupon, unggah bukti transfer.
  3. Setujui pembayaran di panel admin, uji penguncian materi berurutan, gagal kuis `< 85%` tetap bisa lanjut materi, klaim sertifikat ditolak hingga skor terbaik setiap kuis $\ge 85\%$, lalu ulangi kuis, buat template sertifikat visual, terbitkan & unduh sertifikat PNG, serta uji alur pengajuan *refund* dan pencabutan akses.
---

## TAHAP 3: QA Visual, Pengujian E2E, Hardening Keamanan & Kesiapan Produksi
- [x] Audit visual Portal Siswa & Panel Admin (mobile/desktop) serta perbaikan temuan:
  - Navigasi mobile admin (drawer, fokus, Escape), target sentuh, `cn()` dengan `tailwind-merge`, tipografi input iOS, error form kredensial, QR TOTP 2FA, skeleton loading/error konsisten, empty state terfilter dengan tombol `Reset filter`, dan validasi inline field-level pada form admin utama.
- [x] Hardening keamanan & integritas data:
  - Otorisasi role/status akun aktif, blokir endpoint admin Better Auth, rate limit per IP (auth, order, kupon, bukti transfer, avatar, password, kontak), validasi magic bytes & anti-symlink penyimpanan, proteksi file privat berbasis enrollment aktif, sanitasi CSV & URL eksternal, transaksi terkunci untuk progres/sertifikat/kupon/approval/refund, state machine refund, dan cron dengan advisory/row lock.
  - Header keamanan respons (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader: false`).
- [x] Kesiapan produksi:
  - `docker-compose.prod.yml` (tanpa port publik DB, secret wajib, healthcheck, logging rotation), Dockerfile non-root tanpa secret build, guard seed produksi (`SEED_DEMO` & validasi password admin), `scripts/backup.sh` dengan checksum & `umask 077`, serta panduan `docs/DEPLOYMENT.md` (VPS, reverse proxy + header, backup/restore, rotasi secret, checklist).
  - Index database tambahan untuk katalog dan pendapatan; paginasi server-side pada katalog, pesanan siswa, dan pendapatan admin.
- [x] Suite E2E Playwright (`tests/e2e/phase3.spec.ts`, `playwright.config.ts`) mencakup:
  - Registrasi, validasi password, onboarding 4 langkah, proteksi rute, login/logout.
  - Katalog 10 kategori, pencarian, empty state + reset, preview gratis YouTube.
  - Checkout kupon nominal & persen, batas 24 jam, email Mailpit `order_created`.
  - Validasi unggah bukti transfer (format, ukuran, magic bytes), approval admin, `Coupon.usedCount`, `Enrollment` aktif, email `access_granted`.
  - Sequential learning, video Range `206`, artikel, slide PPTX terkonversi PDF + viewer, kuis acak gagal→lulus dengan `PEMBAHASAN` dan tombol ulangi.
  - Forum Q&A, badge `Admin`, notifikasi siswa; sertifikat PNG dengan 4 data dinamis dari template visual dan unduhan terproteksi.
  - Refund otomatis (`0→100`, `1–20→50`, `>20→0`), transisi proses→selesai, `Order.REFUNDED`, `Enrollment.REVOKED`, penolakan akses progres & file privat.
  - Cron mengubah pesanan kedaluwarsa menjadi `EXPIRED` dan menghapus `AuditLog` > 90 hari; pembersihan record/file uji dan Mailpit.
- [x] Verifikasi akhir lulus: `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, `npm run build`, rebuild Docker, `prisma db push`, seed, smoke test header/health, dan `npm run test:e2e`.

### Fitur Tambahan yang Sudah Aktif di `main` (Sinkronisasi Dokumentasi)
- [x] **Editor Template Sertifikat Visual (`react-konva` + `konva`):** template sertifikat multi-kelas (1 template : N kelas) dengan pembatasan perpindahan/pelepasan kelas `PUBLISHED` (`409 Conflict`), modal konfirmasi perpindahan kelas `DRAFT`, kanvas drag/drop, `Transformer` lebar, snap guide tengah, pratinjau nama kelas terpanjang, pratinjau/unduh PNG, font offline `assets/fonts/` (Playfair Display, Plus Jakarta Sans, Tinos, Lora, Great Vibes, JetBrains Mono), serta audit log. Logika penugasan diuji di `tests/certificate-template-assignment.test.ts`.
- [x] **Regenerasi Sertifikat PNG:** endpoint `POST /api/admin/certificates/regenerate` untuk per sertifikat dan massal, mengubah record menjadi PNG mengikuti template terbaru kelas tanpa menimpa sertifikat secara otomatis saat template berubah.
- [x] **Kuis Berbasis Sesi + Timer Server (`QuizSession`):** tombol `Mulai kuis`, batas waktu 5 menit/soal (`QUIZ_SECONDS_PER_QUESTION=300`), toleransi kirim 10 detik, timer tetap berjalan saat reload, auto-submit saat habis, pengacakan soal/opsi per sesi yang disimpan di `QuizSession.questionOrder`, endpoint `POST /api/learning/quiz/[materialId]/start`, dan penyimpanan `QuizAttempt` termasuk sesi kedaluwarsa.
- [x] **Inbox Pesan Kontak Admin (`/admin/pesan`):** KPI total/belum selesai/sudah selesai, pencarian, filter kategori/status, paginasi, modal detail (salin email, `Balas via email`, tautan profil siswa), `Tandai selesai`/`Buka kembali`, hapus khusus `SUPER_ADMIN`, counter di sidebar, serta API `GET /api/admin/support-messages` dan `PATCH`/`DELETE /api/admin/support-messages/[id]`.
- [x] **Metode Diskon Kelas:** empat mode diskon di `CourseForm` (`Tanpa diskon`, `Potongan nominal`, `Potongan persen`, `Harga langsung`) dengan validasi `discountPrice` 0 sampai < harga normal dan pratinjau `Gratis (Rp0)`; kolom `Course.discountPrice` dipakai di katalog, checkout, dan paket.
- [x] **Pencarian Fuzzy & Saran Langsung:** `src/lib/fuzzy-search.ts` dengan alias teknologi, toleransi salah ketik (Damerau-Levenshtein), skor prioritas field, endpoint publik `GET /api/search`, dropdown saran di `/kelas`, dan test `tests/fuzzy-search.test.ts` (`npm run test:fuzzy`).
- [x] **Animasi & Navigasi:** `AnimatedAuthCard`/`AnimatedAuthEntrance` dengan `framer-motion` di `/masuk`, `/daftar`, dan `/admin/masuk`; `NextTopLoader` di root layout; transisi halaman `.animate-page-enter` via `template.tsx` pada `(public)`, `(student)`, dan `admin` dengan dukungan `prefers-reduced-motion`.
- [x] **Header Keamanan & Sanitasi CSV:** header keamanan tambahan `X-DNS-Prefetch-Control: off` di `next.config.ts`, sanitasi formula CSV di `src/lib/security/csv.ts`, rate limit auth/order/kupon/bukti/avatar/password/kontak, dan guardrail `private, no-store` pada file privat.
- [x] **Hardening Audit Batch 2 (Sesi, Pesanan, Sertifikat, Media & Forum):**
  - Verifikasi email Better Auth (`requireEmailVerification`, email `email_verification`) dengan respons pendaftaran generik anti-enumerasi dan tombol kirim ulang; guard layout siswa/role API, penanganan error sesi/IO yang terbedakan, endpoint `/api/health` + healthcheck Docker, parser `.env` aman, verifikasi checksum wajib, dan validasi arsip di `scripts/backup.sh`, serta limit unggah avatar Nginx.
  - Order Rp0 otomatis `APPROVED` tanpa transfer beserta `OrderCourse`, enrollment aktif, kupon, notifikasi, dan email; re-enroll `REVOKED` mereset progres/`MaterialProgress`/sertifikat aktif dengan `Enrollment.resetAt`; paket `PUBLISHED` wajib seluruh kelas `PUBLISHED` dan tidak dapat dihapus bila punya riwayat order; kupon unik case-insensitive dan `minPurchase` dihitung dari harga setelah diskon; refund `REJECTED` membersihkan nominal/persetujuan; filter kepemilikan invoice sebelum lock.
  - `Certificate` menyimpan snapshot template/metadata dan riwayat arsip regenerasi berversi, penghapusan template mempertimbangkan sertifikat historis, pratinjau PDF legacy asli, rekalkulasi progres saat bab/materi berubah, kuis 0 soal dikecualikan dari syarat, normalisasi whitespace Konva/Chromium, serta ringkasan skor terbaik/eligibilitas di halaman belajar/admin.
  - Forum: balasan siswa mengembalikan status `isAnsweredByAdmin` dan mengirim notifikasi ke pemilik thread; undo/redo media artikel tidak langsung menghapus file; cleanup media artikel batch dengan advisory lock; storage memvalidasi realpath per subdirektori; URL media eksternal ditolak kecuali YouTube resmi; audit pembersihan media dan pencabutan sesi admin saat ganti password.
- [x] **Hardening Audit Batch 3 (Performa, Rate Limit, Scheduler, Kontainer & Test):**
  - Paginasi server-side untuk 8 listing admin (pesanan, siswa, sertifikat, kelas, kupon, paket, rekening, forum) dengan filter/query dipertahankan; KPI memakai `count`/agregat/`groupBy`; ekspor CSV Audit Log dan Pendapatan memakai cursor batch 500 + `ReadableStream`; payload `/belajar/[slug]` dan `/kelas/[slug]` dipisah metadata vs detail aktif/preview; `/api/files/[...path]` memakai query kandidat terparameter + indeks path.
  - Indeks aditif DB untuk `User(role,status,createdAt)`, path `Material`/`Order`/`Certificate`, `Order(couponId, createdAt, status+createdAt)`, `AuditLog(action, createdAt)`, `EmailLog(createdAt)`; SQL manual `pg_trgm`/GIN opsional didokumentasikan di `docs/DEPLOYMENT.md`.
  - Rate limit lengkap pada admin profile, preview/regenerate sertifikat, learning, forum, dan artikel media; antrean global Chromium `withCertificateRenderSlot` (default 1, maks 4, antrean 12, timeout 60 detik, `503` + `Retry-After`).
  - Retensi `AuditLog` dan `EmailLog` 90 hari dalam batch + advisory lock (`728392`/`728394`), jadwal EmailLog 02.15 WIB, callback cron dibungkus try/catch, validasi ekspresi + rollback registrasi scheduler.
  - Dockerfile multi-stage ramping (dependency produksi + seed-tools `tsx` terisolasi, source `src` untuk seed/runtime/E2E, tanpa cache build), rotasi log `json-file` di compose, `.dockerignore` diperluas, `global-error.tsx`, fallback font/metadata viewport, AdminSidebar logout `replace` + focus trap, statistik kelas beranda akurat, dan migrasi `src/middleware.ts` -> `src/proxy.ts`.
  - Renderer PDF legacy (`render-certificate-pdf.ts`, `generateCertificatePdf`, `saveCertificatePdf`, `renderCertificatePdfBuffer`) dihapus; `loadLocalFontCss` dipindah ke `src/lib/pdf/local-font-css.ts`; test unit baru (`security-core`, `order-rules`, `quiz-certificate-core`) dan script npm `test:unit`/`test:certificate-template`/`test:audit-core` ditambahkan.
