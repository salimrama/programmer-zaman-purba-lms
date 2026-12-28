# PRD.md — Programmer Zaman Purba LMS

## 1. Ringkasan & Tujuan Produk
**Programmer Zaman Purba** adalah platform *Learning Management System* (LMS) mandiri bertema pemrograman dengan alur belajar berurutan (*sequential learning*), pembelian kelas satuan maupun paket *bundling*, verifikasi pembayaran transfer bank manual (dengan arsitektur *Payment Adapter* yang siap ditambah *payment gateway* otomatis di masa depan), kuis evaluasi acak, sertifikat kelulusan PNG otomatis dengan editor template visual, serta panel administrasi terpadu.

---

## 2. Peran Pengguna & Matriks Hak Akses
1. **Pengunjung Publik (Belum Login):**
   - Mengakses Beranda, Katalog Kelas, Detail Kelas, materi bertanda `Free Preview`, Katalog Paket, Detail Paket, halaman Legal (`Syarat`, `Privasi`, `Kebijakan refund`), dan form `Kontak admin`.
2. **Siswa (`STUDENT`):**
   - Registrasi & Login (mendukung 2FA TOTP), Onboarding 4 langkah, Checkout kelas/paket, unggah bukti transfer, mengajukan *refund*, belajar materi berurutan, mengerjakan kuis acak, berdiskusi di forum materi, mengunduh sertifikat PNG, serta mengelola profil & notifikasi.
3. **Admin (`ADMIN`):**
   - Mengelola seluruh operasional panel admin: verifikasi pembayaran pesanan, memproses pengajuan *refund*, mengelola kelas/bab/materi/kuis/sertifikat, paket *bundling*, kupon diskon, data siswa, forum tanya-jawab, inbox pesan kontak (`/admin/pesan`), serta laporan pendapatan & rekening.
4. **Admin Utama (`SUPER_ADMIN`):**
   - Memiliki seluruh hak akses `ADMIN` ditambah manajemen akun Admin (menambah admin baru, mengubah peran `Admin`/`Admin utama`, menonaktifkan, atau menghapus akun admin).
   - Akun `SUPER_ADMIN` pertama otomatis dibuat saat inisialisasi database (*seeding*) menggunakan variabel `ADMIN_DEFAULT_*` di `.env`.

---

## 3. Spesifikasi Sisi Publik & Autentikasi

### 3.1 Autentikasi, Sesi & Halaman Sistem
- **Masuk (`/masuk`) & Daftar (`/daftar`):**
  - Menggunakan tata letak *split-card* 2 kolom (`01` kartu limau untuk Masuk; `02` kartu ungu untuk Daftar).
  - Validasi kata sandi wajib minimal 8 karakter dengan kombinasi huruf dan angka.
  - Pendaftaran mengirim kode OTP 6 digit (`email_verification_otp`) dengan subjek `Kode verifikasi akun Programmer Zaman Purba`; kode berlaku 10 menit dengan maksimal 5 percobaan dan akun baru dapat masuk setelah verifikasi OTP berhasil. Email yang sudah terdaftar ditolak dengan status `409` dan pesan `Alamat email sudah digunakan. Silakan masuk atau gunakan email lain.` beserta tautan masuk. Setelah pendaftaran berhasil, pengguna diarahkan ke `/verifikasi-email?email=...`.
  - Halaman `/verifikasi-email` menampilkan 6 kotak input kode OTP numerik (mendukung tempel dan fokus otomatis), tombol `Verifikasi akun` yang masuk otomatis lalu mengarah ke `/onboarding` (atau `/kelas-saya` bila onboarding sudah selesai), tombol `Kirim ulang kode OTP` dengan jeda 60 detik, serta pesan galat yang jelas untuk kode salah, kode kedaluwarsa, dan percobaan yang habis. Halaman masuk menampilkan tombol `Verifikasi dengan kode OTP` yang meminta kode OTP baru dan membuka halaman verifikasi bila akun belum terverifikasi.
  - Jika siswa mengaktifkan **Verifikasi dua langkah (2FA)**, sistem menampilkan langkah verifikasi kode OTP 6 digit setelah email & kata sandi valid. Pengguna juga dapat memakai kode cadangan melalui opsi "Gunakan kode cadangan" bila perangkat TOTP tidak tersedia.
  - Halaman `/lupa-sandi` mengirim tautan reset ke email terdaftar (pesan respons generik anti-enumerasi), dan `/reset-password` memungkinkan pembuatan kata sandi baru minimal 8 karakter huruf dan angka; semua sesi lama diakhiri setelah reset.
- **Onboarding 4 Langkah (`/onboarding`):**
  - Ditampilkan setelah verifikasi email berhasil dan pengguna masuk (verifikasi OTP mengarah ke `/onboarding`), dilengkapi tombol `Lewati dulu` di pojok kanan atas:
    1. **Fokus / Tujuan Belajar:** Pilih 1 fokus (`Dasar Pemrograman`, `Backend Development`, `Frontend Development`, `Fullstack Web Development`, `DevOps & Cloud`).
    2. **Tingkat Pengalaman:** Pilih tingkat pengalaman coding saat ini.
    3. **Minat Teknologi:** Pilih maksimal 3 bahasa/teknologi yang diminati.
    4. **Target Waktu Belajar:** Pilih ritme mingguan (`Santai 1–3 jam`, `Rutin 4–7 jam`, `Intensif 8+ jam`).
  - Hasil onboarding disimpan di `User.onboardingData` untuk menampilkan rekomendasi kelas di Beranda dan halaman kelulusan.
- **Halaman Sistem & Error:**
  - Halaman 404 (`not-found.tsx` dengan `404 Halaman tidak ditemukan` dan tombol `Kembali ke beranda` dan `Jelajahi kelas`).
  - Halaman error (`error.tsx` dengan `500 Ada gangguan sistem` dan tombol `Coba lagi` dan `Hubungi admin`) serta `global-error.tsx` untuk fallback error level root layout yang merender `<html lang="id">`/`<body>` mandiri dengan tombol `Coba lagi`, `Kembali ke beranda`, dan `Hubungi admin`.
  - `/sesi-berakhir` (`Sesi kamu berakhir` dengan tombol `Masuk` dan `Kembali ke beranda`).
  - Halaman fallback offline (`/offline`, `Koneksi terputus`).

### 3.2 Katalog Kelas & Paket Bundling
- **Beranda (`/`):** Menampilkan *hero section* editorial, sorotan kategori populer, paket unggulan, daftar kelas pilihan/rekomendasi, serta ajakan mendaftar.
- **Semua Kelas (`/kelas`):**
  - Pencarian *fuzzy* toleran salah ketik dan singkatan/alias teknologi (contoh: `databs` → `Database SQL`, `dtbs`/`db`/`sql` → kategori `Database`, `js` → `JavaScript`, `golng` → `Golang`, `pyton` → `Python`) dengan urutan prioritas judul, kategori, kode kelas, deskripsi, lalu judul bab/materi. Kata kunci multi-kata dicocokkan per kata dan pencarian tetap dibatasi pada data `PUBLISHED`.
  - Filter kategori berbentuk *pill* (`Semua`, `AI Agent`, `Arsitektur`, `Database`, `DevOps`, `Framework`, `Fundamental`, `Mobile`, `Pemrograman`, `Quality Assurance`, `Tools`). Perubahan kata kunci maupun filter selalu mengembalikan ke halaman pertama.
  - Kotak `Cari kelas...` menampilkan *dropdown* saran langsung (*debounce* ±220ms, pembatalan permintaan lama) berisi chip kategori terkait (`Database →`), maksimal 6 kelas (judul, kategori, harga, dan alasan kecocokan bila bukan kecocokan judul), maksimal 3 paket terkait, serta tautan `Lihat semua hasil untuk "{kata kunci}" →`. Mendukung navigasi keyboard (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`), tombol hapus `X`, dan menutup saat klik di luar.
  - Jika hasil teratas cocok karena salah ketik/alias, tampil baris info `Menampilkan hasil yang mirip dengan "{kata kunci}"` beserta chip kategori terkait dan tombol `Reset filter`. Paket yang memuat kelas terkait ditampilkan di bagian `Paket yang juga memuat materi terkait` di bawah grid kelas meskipun hasil kelas kosong.
  - Endpoint publik `GET /api/search?q=...&category=...` memakai mesin pencarian yang sama dengan SSR `/kelas` dan mengembalikan `query`, `isFuzzyMatch`, `categories` (maks. 3), `courses` (maks. 6), `packages` (maks. 3), dan `totalCourses` tanpa field internal/rahasia.
  - Grid kartu kelas berwarna tema (`Coral`, `Lime`, `Purple`) menampilkan kategori, level, judul, label `Akses selamanya · Sertifikat`, harga (menampilkan harga coret jika ada diskon), dan tombol `Lihat kelas`.
  - Dilengkapi paginasi dan tampilan kosong (`Tidak ada kelas yang cocok`) beserta tombol `Reset filter` serta saran kategori/paket terkait bila ada.
- **Detail Kelas (`/kelas/[slug]`):**
  - Menampilkan deskripsi lengkap, daftar kurikulum BAB & Materi (materi bertanda `Free Preview` dapat langsung diputar/dibaca oleh pengunjung), pratinjau info sertifikat, harga, dan tombol `Beli kelas` (atau `Lanjutkan belajar` jika siswa sudah memiliki akses aktif).
- **Paket Kelas (`/paket`) & Detail Paket (`/paket/[slug]`):**
  - Menampilkan kartu *hero* paket unggulan berlabel `PALING LENGKAP` dengan harga coret dan badge nominal hemat (contoh: `Hemat Rp150.000`), diikuti grid kartu paket lainnya dan bagian FAQ *accordion* 3 pertanyaan umum + kartu bantuan `Masih ragu? Tanya admin`.
  - Halaman detail paket menampilkan daftar kelas yang termasuk di dalam paket (`Yang akan dipelajari`), daftar `Persyaratan`, dan tombol `Beli paket`.

### 3.3 Legal & Kontak Admin
- Halaman informasi 2 kolom (konten pasal bernomor di kiri, navigasi daftar isi `Di halaman ini` di kanan) untuk rute `/syarat`, `/privasi`, dan `/kebijakan-refund`.
- Halaman `/kontak` berisi formulir `Kontak admin` (Nama, Email, Kategori kendala: `Pembayaran`, `Akses kelas`, `Login`, `Refund`, `Teknis`, `Lainnya`, dan Pesan) yang tersimpan ke tabel `SupportMessage`.

---

## 4. Alur Checkout, Pembayaran & Refund

### 4.1 Checkout & Payment Adapter
- Arsitektur pembayaran dibungkus dalam antarmuka `PaymentGateway` (`src/lib/payment/adapter.ts`) dengan implementasi aktif `ManualBankTransferProvider`, sehingga integrasi *payment gateway* otomatis (Midtrans/Xendit) dapat ditambahkan di kemudian hari tanpa mengubah struktur tabel `Order`.
- **Halaman Checkout (`/checkout`):**
  1. Menampilkan ringkasan produk (kelas satuan atau paket *bundling*).
  2. Memilih salah satu rekening bank aktif (`BankAccount`) beserta tombol `Salin` nomor rekening.
  3. Kolom kode kupon (`Terapkan`) dengan validasi server: kupon aktif, berada di rentang `validFrom`–`validUntil`, `usedCount < maxUsage`, memenuhi `minPurchase` (dihitung dari harga setelah diskon produk/paket), dan cocok dengan cakupan produk (`ALL` / `SPECIFIC_COURSES` / `SPECIFIC_PACKAGES`). Mendukung potongan `PERCENT` maupun `NOMINAL`; kode promo unik tanpa membedakan huruf besar/kecil.
  4. Klik `Lanjutkan ke pembayaran` membuat record `Order` baru dengan `invoiceNumber` unik (`INV-YYMM-XXXX`) dan **`expiresAt = createdAt + 24 jam`**. Bila total setelah kupon `Rp0`, pesanan langsung dibuat `APPROVED` (`verifiedAt` terisi, tanpa instruksi transfer), snapshot `OrderCourse` dan `Coupon.usedCount` dicatat, seluruh `Enrollment` target langsung `ACTIVE`, notifikasi + email `access_granted` dikirim, dan UI mengarahkan ke detail pesanan; selain itu status `PENDING_PAYMENT`.
  5. Sebelum `Order` dibuat, server menjalankan pengecekan konflik lintas kelas/paket dan menolak dengan **`409 Conflict`** bila target beririsan dengan akses atau pesanan aktif (rincian di 4.4).

### 4.2 Unggah Bukti Transfer & Verifikasi
- **Selesaikan Pembayaran (`/pesanan/[invoice]/bayar`):**
  - Menampilkan kartu `Transfer ke` (bank, nomor rekening + tombol `Salin`, atas nama), kartu `Nota pembayaran` (rincian subtotal, diskon produk, potongan kupon, total bayar), tombol `Batalkan pesanan`, dan area `Upload bukti transaksi` (format `.jpg`/`.png`, maksimal `2 MB`).
  - Sebelum dikirim, siswa dapat melihat pratinjau gambar bukti, menekan `Ganti foto`, atau `Hapus bukti`.
  - Setelah dikirim, status pesanan berubah menjadi `PENDING_VERIFICATION` dan tampil halaman konfirmasi **`Pembayaran terkirim`** berisi *stepper* 3 langkah (`Pembayaran dikirim` -> `Verifikasi admin` -> `Akses kelas aktif`).
  - Jika admin menolak pembayaran (`REJECTED`), status bersifat final: siswa tidak dapat mengunggah ulang bukti, tidak melihat tombol unggah ulang, dan diarahkan membuat pesanan baru.
  - Saat admin menyetujui pembayaran, enrollment `REVOKED` pada pembelian ulang direset (`progressPercent = 0`, `completedAt = null`, `resetAt = now`), `MaterialProgress` lama dihapus, dan sertifikat aktif lama ditandai `revokedAt`/`activeKey = null` agar sertifikat baru dapat diterbitkan; enrollment `ACTIVE` dengan order lama tetap dipertahankan.

### 4.3 Pesanan Saya & Pengajuan Refund
- **Pesanan Saya (`/pesanan`):**
  - Banner hijau limau di bagian atas jika ada pesanan yang menunggu unggah bukti (`Unggah bukti`).
  - Filter tab (`Semua`, `Menunggu verifikasi`, `Terverifikasi`, `Ditolak / Kedaluwarsa / Refund`).
- **Detail Pesanan (`/pesanan/[invoice]`):**
  - Menampilkan 3 kartu KPI (`Total dibayar`, `Metode`, `Status`), rincian pesanan, kartu hijau tua `Akses kelas` (`Buka kelas ->`) jika sudah `APPROVED`, pratinjau + tombol `Unduh bukti`, `Riwayat status` (*timeline*), dan kartu **`Refund`**.
  - **Aturan Tombol `Ajukan refund`:**
    - Hanya aktif jika `Order.status === 'APPROVED'`, waktu saat ini $\le 24$ jam sejak `Order.verifiedAt`, dan belum pernah mengajukan *refund* untuk pesanan tersebut.
    - Siswa mengisi alasan pengajuan dan informasi rekening bank tujuan pengembalian dana -> status pesanan berubah menjadi `REFUND_REQUESTED`.

### 4.4 Pencegahan Pesanan Ganda Lintas Kelas & Paket
- **Sumber aturan:** `findOrderConflict` (`src/lib/order-conflicts.ts`) dipanggil di server pada `/kelas/[slug]`, `/paket/[slug]`, `/checkout`, dan di dalam transaksi `POST /api/orders` (baris `User` dikunci `FOR UPDATE` sebelum pengecekan).
- **Cakupan irisan:** kelas satuan dibandingkan dengan `Enrollment.courseId` serta `Order.courseId`/`Order.package.packageCourses`; paket *bundling* dibandingkan dengan seluruh `PackageCourse.courseId` milik paket.
- **Kondisi yang memblokir:**
  1. `Enrollment` berstatus `ACTIVE` pada salah satu kelas target (produk sudah dimiliki aktif).
  2. `Order` berstatus `PENDING_PAYMENT` yang belum kedaluwarsa (`expiresAt > now`) atau `PENDING_VERIFICATION` yang memuat minimal satu kelas beririsan dengan target.
- **Respons backend:** `POST /api/orders` mengembalikan HTTP `409 Conflict` dengan kode `PRODUCT_ALREADY_OWNED`, `PENDING_ORDER_EXISTS`, `ORDER_CONFLICT`, atau `PRODUCT_OWNED_CONFLICT`, pesan Bahasa Indonesia, serta `redirectUrl`/`continueHref` ke `/belajar/[slug]`, `/kelas-saya`, `/pesanan/[invoice]/bayar`, atau `/pesanan/[invoice]`.
- **Perilaku UI:** `/kelas/[slug]`, `/paket/[slug]`, dan `/checkout` menampilkan status konflik beserta CTA (`Buka kelas`, `Buka kelas saya`, `Lihat pesanan`, atau lanjut pembayaran) dan tidak menampilkan tombol beli normal; `CheckoutClient` menangkap respons `409` dengan `continueHref`/`redirectUrl`, menampilkan toast informasi, lalu mengalihkan pengguna ke tautan tersebut.
- **Status yang tidak memblokir:** `CANCELLED`, `REJECTED`, `EXPIRED`, dan `REFUNDED`; status pesanan lain di luar `PENDING_PAYMENT` aktif dan `PENDING_VERIFICATION` juga tidak memblokir. Akses dari pesanan `APPROVED` tetap dicek melalui `Enrollment.ACTIVE`. `REJECTED` final tidak dapat diunggah ulang dan siswa membuat pesanan baru.

---

## 5. Portal Belajar Siswa & Course Player

### 5.1 Kelas Saya (`/kelas-saya`)
- Menampilkan kartu sorotan limau `Terakhir dipelajari` dengan progress bar dan tombol `Lanjutkan belajar ->`.
- Filter tab (`Semua`, `Sedang dipelajari`, `Selesai`) di atas grid kartu kelas milik siswa.

### 5.2 Course Player (`/belajar/[slug]`)
- Memverifikasi bahwa pengguna memiliki `Enrollment` dengan `status = ACTIVE` untuk kelas tersebut (kecuali materi bertanda `isFreePreview = true`).
- **Aturan Sequential Learning (Wajib):**
  - Seluruh materi diurutkan berjenjang berdasarkan urutan BAB (`Chapter.order`) dan urutan Materi (`Material.order`).
  - Materi ke-$n$ berstatus **terkunci** (ikon gembok pada sidebar `BAB & Materi`, tidak bisa dibuka) hingga materi ke-$(n-1)$ memiliki `MaterialProgress.isCompleted = true`.
- **Versi & Snapshot Kuis:** Edit bank soal admin dilakukan dengan upsert/diff berdasarkan ID, menaikkan `Material.quizVersion`, dan mengakhiri sesi aktif lama. Setiap `QuizSession` menyimpan snapshot soal+opsi+kunci+pembahasan; evaluasi dan `QuizAttempt.quizVersion` memakai snapshot/versi tersebut. Satu user hanya dapat memiliki satu sesi `IN_PROGRESS` per materi melalui `activeKey` unik.
- **4 Tipe Materi:**
  1. **Video:** Pemutar `@vidstack/react` yang mendukung streaming video lokal `.mp4` melalui `/api/files/videos/...` (dengan dukungan *HTTP Range Request `206 Partial Content`*) maupun embed YouTube, disertai tombol `Tandai selesai`.
  2. **Artikel (Editor Kanvas ala Notion):** dirender dari dokumen JSON Tiptap dengan blok **Callout** (`tip`/`info`/`warning`), gambar sampul, tag kategori, blok kode sintaks, serta media tertanam:
     - **Editor admin:** kanvas Tiptap terpadu (`ArticleCanvasEditor`) dengan menu `/` (*slash command*) serta tombol `Sisipkan` untuk **Callout**, **Foto** (maks. 5 MB; unggah via tombol, paste clipboard, atau drag-drop), **Video** (URL YouTube tervalidasi atau MP4 lokal maks. 100 MB), dan **Slide** (PDF/PPT/PPTX maks. 20 MB; `.ppt`/`.pptx` dikonversi ke PDF via LibreOffice headless). Media disimpan sebagai referensi path di tabel `ArticleMedia`, bukan Base64 di JSON.
     - **Pemutaran siswa:** foto dan video tampil langsung di artikel; video lokal diputar `@vidstack/react` dengan dukungan HTTP Range `206 Partial Content`, sedangkan slide dirender per halaman memakai `react-pdf` (`halaman / total`).
     - **Otorisasi media tertanam:** seluruh foto, video, dan slide artikel disajikan melalui Route Handler `/api/files/[...path]` yang mengizinkan admin aktif, materi `Free Preview` pada kelas `PUBLISHED`, atau siswa dengan `Enrollment` berstatus `ACTIVE`; file privat memakai `Cache-Control: private, no-store, max-age=0, must-revalidate`.
     - **Pembersihan media sementara:** admin dapat memanggil `DELETE /api/admin/article-media` untuk membersihkan daftar path media sementara yang belum terikat materi; cron `node-cron` setiap pukul **02.30 WIB** menghapus `ArticleMedia` orphan (`materialId = null`) berusia > 24 jam beserta file storage yang tidak lagi direferensikan.
     - Tombol `Tandai selesai` tetap tersedia untuk menandai materi artikel selesai.
  3. **Slide:** Penampil dokumen PDF interaktif menggunakan `react-pdf` dengan navigasi halaman (`4 / 24`), tombol `Unduh PDF`, dan tombol `Unduh PPTX` (jika admin mengunggah `.ppt`/`.pptx`, backend otomatis mengonversinya menjadi `.pdf` via LibreOffice headless).
  4. **Kuis (berbasis sesi server dengan timer):**
     - Menampilkan halaman pembuka kuis dengan tombol `Mulai kuis`; setelah dimulai, soal pilihan ganda tampil satu per satu lengkap dengan progress bar soal dan timer `Sisa waktu`.
     - **Batas Waktu:** Setiap soal memiliki waktu **5 menit** (total durasi = jumlah soal × 5 menit). Timer dihitung otoritatif di server melalui `QuizSession` (`startedAt`, `expiresAt`, `status`), tetap berjalan meskipun halaman dimuat ulang. Saat waktu habis, jawaban dikirim otomatis. Tersedia toleransi pengiriman 10 detik setelah `expiresAt`; setelah melewati toleransi tersebut jawaban dianggap tidak dijawab.
     - **Passing Grade:** Kuis dinyatakan lulus apabila **skor jawaban benar >= 85%**.
     - Setiap jawaban yang dikirim siswa selalu menyimpan percobaan (`QuizAttempt`), skor, status lulus, dan jawaban (termasuk sesi yang kedaluwarsa dengan status `EXPIRED`), lalu menandai materi kuis selesai (`MaterialProgress.isCompleted = true`) serta membuka materi berikutnya meskipun skor di bawah 85% (*Navigasi Kuis Bebas Lanjut*).
     - Jika lulus (`>= 85%`), sistem menampilkan mode tinjauan (*review*) berisi status benar/salah tiap soal beserta **Pembahasan** dari admin.
     - Jika belum mencapai 85%, siswa tetap dapat lanjut ke materi berikutnya, melihat ajakan **`Ulangi kuis`**, dan tidak menerima kunci jawaban maupun pembahasan.
     - Urutan soal dan urutan opsi jawaban (A/B/C/D) diacak oleh server saat sesi baru dibuat melalui `POST /api/learning/quiz/[materialId]/start` dan disimpan pada `QuizSession.questionOrder` agar konsisten selama sesi aktif. Memuat ulang halaman memakai sesi aktif yang sama; memulai percobaan baru (setelah submit/kedaluwarsa) mengacak ulang urutan soal dan opsi. `GET /api/learning/quiz/[materialId]` tidak mengembalikan `correctIndex` maupun `explanation`.
- **Diskusi Materi & Soal:**
  - Tersedia di bawah setiap materi. Siswa dapat mengirim pertanyaan baru dan menekan tombol `Suka` pada pertanyaan lain. Balasan dari admin ditampilkan dalam kotak berbingkai tegas dengan badge hitam `Admin`.

### 5.3 Kelulusan & Sertifikat PNG (`/belajar/[slug]/selesai`)
- **Syarat Klaim Sertifikat:** Seluruh materi wajib selesai (`progressPercent === 100`) **dan** skor terbaik (*best attempt*) setiap kuis minimal **85%**. Kelas tanpa kuis tetap dapat menerbitkan sertifikat setelah seluruh materi selesai. Materi `QUIZ` lama tanpa soal dikecualikan dari materi wajib, syarat skor, dan rantai penguncian serta ditampilkan dengan pesan bahwa kuis belum memiliki soal. Setelah re-enroll (`Enrollment.resetAt`), hanya `QuizAttempt` pasca-reset yang dihitung untuk eligibility sertifikat baru.
- Validasi syarat 85% ditegakkan di server (bukan hanya UI). Endpoint klaim `POST /api/learning/certificate` dan proses penerbitan menolak permintaan dengan status `400` bila materi belum 100% atau `403` bila skor kuis belum memenuhi 85%, disertai pesan Bahasa Indonesia yang jelas.
- Jika seluruh syarat terpenuhi, sistem menjalankan penerbitan dalam dua transaksi pendek dengan render PNG di luar transaksi lock enrollment:
  1. Menghasilkan kode unik `{certPrefix}-XXXX` (contoh: `PZP-GO-2026-0001`).
  2. Merender gambar PNG menggunakan Playwright/Chromium dengan viewport tepat sebesar `bgWidth × bgHeight` dari template kustom kelas (background di `storage/templates/` dan 4 field teks pada `layoutConfig`), atau memakai fallback desain default Programmer Zaman Purba `1123 × 794` bila kelas belum memiliki `CertificateTemplate` kustom, lalu menyimpannya ke `storage/certificates/{safeCode}.png`.
  3. Membuat record `Certificate` (`imagePath`, `mimeType = image/png`, `pdfPath` diisi path PNG yang sama, `certificateTemplateId`, `templateSnapshot`, `metadataSnapshot`, `archiveHistory` awal), mengirim notifikasi dalam aplikasi, dan mengantrekan email `certificate_issued`. Record lama dengan `pdfPath` PDF tetap dapat diunduh dan ditampilkan sebagai pratinjau PDF asli di halaman kelulusan.
- Perubahan template atau penugasan template kelas hanya berlaku untuk sertifikat lulusan baru; sertifikat yang sudah terbit tidak otomatis ditimpa. Rendering ulang hanya terjadi jika admin menjalankan aksi `Regenerate` (per sertifikat atau massal) yang mengubah record menjadi PNG dengan template terbaru kelas, menulis file berversi baru (`certificates/{safeCode}-v{n}.png`), dan mengarsipkan metadata/template/path lama ke `archiveHistory` tanpa menghapus file arsip lama.
- Halaman kelulusan menampilkan banner limau `Selamat, kelas selesai!`. Bila syarat kuis belum terpenuhi, halaman menampilkan status **`Sertifikat belum bisa diklaim`** beserta skor terbaik saat ini, target minimal 85%, daftar kuis yang belum memenuhi target, dan tombol cepat `Ulangi kuis`. Bila sudah memenuhi, halaman menampilkan pratinjau gambar PNG langsung (atau fallback pratinjau/link PDF untuk record lama) dengan tombol `Unduh sertifikat` & `Lihat sertifikat`, ringkasan jumlah materi/bab/kuis, serta 2 kartu rekomendasi kelas berikutnya.

### 5.4 Notifikasi & Profil Siswa
- **Notifikasi (`/notifikasi`):** Menampilkan daftar pemberitahuan transaksi, aktivasi kelas, balasan admin di forum, dan terbitnya sertifikat beserta tombol tandai sudah dibaca.
- **Profil (`/profil`):** Kartu ringkasan akun + `Ubah foto` (maks 2 MB), modal `Ubah data pribadi` (nama, WhatsApp, kota), modal `Ubah kata sandi` (dengan indikator kekuatan password), aktivasi `Verifikasi dua langkah` (QR code TOTP + kode verifikasi + kode cadangan, dan penonaktifan memerlukan verifikasi TOTP/kode cadangan), serta dua *switch* `Preferensi email` (`Ringkasan kelas mingguan` dan `Promo dan penawaran`).

---

## 6. Spesifikasi Panel Admin (`/admin/*`)
Seluruh rute di bawah `/admin` (kecuali `/admin/masuk`) dilindungi proxy sesi (`src/proxy.ts`) dan pemeriksaan server `requireAdminPage`/`requireAdminApi` yang mewajibkan peran `ADMIN` atau `SUPER_ADMIN` dengan status `ACTIVE` (aksi khusus manajemen admin memakai `requireSuperAdminPage`/`requireSuperAdminApi`). Setiap aksi perubahan data wajib menulis entri ke `AuditLog`.

Seluruh listing admin (`pesanan`, `siswa`, `sertifikat`, `kelas`, `kupon`, `paket`, `rekening`, `forum`) memakai paginasi server-side berbasis query `page` (khusus rekening tabel rekening memakai `accountPage`, riwayat transaksi memakai `page`) dengan ukuran 10 sampai 20 baris per halaman. Filter, tab, pencarian, dan rentang tanggal dipertahankan pada tautan pagination; KPI dan total data dihitung dengan `count`/agregat/`groupBy`, bukan memuat seluruh tabel. Ekspor CSV Audit Log dan Pendapatan memakai cursor batch 500 baris + `ReadableStream` dengan sanitasi formula dan kolom yang sama.

1. **Dashboard (`/admin`):**
   - Menampilkan 4 KPI utama (`Total siswa`, `Pesanan baru` 7 hari, `Pendapatan 30 hari`, `Antrean email`), widget `Antrean email` (angka `Menunggu`, `Terkirim`, `Gagal` dan tabel 6 log email terbaru), tabel `Pesanan terbaru` (5 pesanan), daftar `Aktivitas terbaru` (5 `AuditLog`), dan kartu hijau limau `Ringkasan` (`Kelas aktif`, `Siswa baru (7 hari)`, `Sertifikat diterbitkan`).
2. **Pesanan & Verifikasi (`/admin/pesanan` & `/admin/pesanan/[invoice]`):**
   - Sub-tab navigasi: `Semua pesanan`, `Verifikasi pembayaran`, dan `Refund` (disertai counter jumlah permintaan menunggu). Tab refund memiliki KPI `Perlu diproses`, `Diproses`, `Selesai`, dan `Ditolak`.
   - KPI cards (`Menunggu verifikasi`, `Disetujui`, `Ditolak`, `Kedaluwarsa`), pencarian invoice/email, filter status, dan filter rentang tanggal.
   - Halaman detail pesanan: melihat bukti transfer ukuran penuh, menekan **`Setujui pembayaran`** (mengaktifkan `Enrollment` kelas/paket, menambah `usedCount` kupon, mengirim email `access_granted`) atau **`Tolak pembayaran`** (mengisi alasan penolakan).
3. **Manajemen Refund (`/admin/pesanan?tab=refund` & detail refund):**
   - Menampilkan **persentase progres belajar siswa** saat *refund* diajukan dan **rekomendasi persentase pengembalian dana otomatis**:
     - Progres `0%` $\rightarrow$ Rekomendasi **`100%`**
     - Progres `1% – 20%` $\rightarrow$ Rekomendasi **`50%`**
     - Progres `> 20%` $\rightarrow$ Rekomendasi **`0%`**
   - Admin dapat menerima angka rekomendasi atau memasukkan persentase/nominal akhir sesuai kebijakan, lalu memproses status (`Diproses` $\rightarrow$ `Selesai` atau `Ditolak`). Saat status menjadi `Selesai` (`REFUNDED`), sistem otomatis mencabut akses belajar siswa (`EnrollmentStatus.REVOKED`), menandai sertifikat terkait `revokedAt`/`activeKey = null` tanpa menghapus riwayat, dan mengembalikan kuota kupon terpakai secara atomik. Saat refund ditolak (`REJECTED`), `approvedPercent` dan `refundedAmount` dikosongkan kembali dan UI menampilkan status penolakan tanpa nominal pengembalian.
4. **Manajemen Kelas & Materi (`/admin/kelas`, `/tambah`, `/[id]/edit`):**
   - Form metadata kelas (`ID kelas` terkunci otomatis `KLS-YYMM-XXXX`, nama kelas, kategori, level, harga normal, tema kartu, status `Draft`/`Terbit`, deskripsi singkat).
   - **Metode Diskon Kelas:** Pilihan `Tanpa diskon`, `Potongan nominal (Rp)`, `Potongan persen (%)`, atau `Harga langsung (Rp)` dengan pratinjau harga akhir dan badge `Gratis (Rp0)` bila harga akhir 0. Validasi server menyimpan `price` (>= 0) dan `discountPrice` opsional (0 sampai lebih kecil dari harga normal).
   - **Sertifikat Kelas:** Relasi 1 template : N kelas dan 1 kelas : maks 1 template melalui `Course.certificateTemplateId` nullable; `hasCertificateTemplate` selalu disinkronkan dalam transaksi yang sama. Status `Terbit` hanya bisa dipilih jika `certificateTemplateId !== null`. Bagian Sertifikat kelas memakai dropdown `Template sertifikat` (1 pilihan), tombol `Edit desain` dan `+ Buat baru` ke editor visual dengan `?courseId=...`, pratinjau thumbnail template terpilih di bawah form, serta keterangan bahwa perubahan template hanya berlaku untuk lulusan baru.
   - **BAB & Materi:** Tambah/hapus/urutkan BAB (dengan tombol `Sembunyikan`/`Tampilkan` isi bab), tambah/edit 4 tipe materi (`Video` lokal/YouTube + toggle `Free preview`, `Artikel` editor kanvas ala Notion dengan menu `/`, Callout tip/info/warning, Foto maks. 5 MB, Video YouTube/MP4 maks. 100 MB, Slide PDF/PPT/PPTX maks. 20 MB, dan gambar sampul, `Kuis` bank soal + 4 pilihan + kunci + pembahasan, `Slide` unggah PDF/PPTX + konversi otomatis ke PDF). Setiap perubahan materi atau bab menghitung ulang progres enrollment secara idempoten; media artikel hanya boleh memakai path storage relatif `/api/files/...` (URL YouTube resmi tetap didukung untuk video), dan perubahan bank soal menaikkan `quizVersion`.
5. **Manajemen Paket (`/admin/paket`, `/tambah`, `/[id]/edit`):**
   - Kelola paket *bundling* (`PKT-YYMM-XXXX`), pilih kelas-kelas di dalam paket, aktifkan penanda `Paling lengkap`, dan pilih 3 metode harga (`Potongan nominal`, `Diskon persen`, atau `Harga tetap`). Paket hanya dapat berstatus `PUBLISHED` bila seluruh kelasnya `PUBLISHED`; paket yang memiliki riwayat pesanan tidak dapat dihapus permanen (`409`), dan perubahan komposisi paket tidak mengubah snapshot `OrderCourse` pesanan lama.
6. **Manajemen Siswa (`/admin/siswa`, `/[id]`, `/[id]/kelas`):**
   - KPI (`Total siswa`, `Siswa aktif`, `Siswa baru 7 hari`), pencarian, filter status & kelas, tambah siswa manual, aktif/nonaktifkan akun siswa, serta halaman rincian kelas dan progres belajar per siswa.
7. **Manajemen Admin (`/admin/admin`, `/tambah`, `/[id]/edit`) — Khusus `SUPER_ADMIN`:**
   - Menambah admin baru, mengubah data dan peran (`Admin` / `Admin utama`), opsi kirim email pemberitahuan perubahan, serta menonaktifkan atau menghapus akun admin.
8. **Manajemen Kupon (`/admin/kupon`, `/tambah`, `/[id]/edit`):**
   - ID kupon terkunci (`KPN-YYMM-XXXX`), kode promo, jenis potongan (`Persen` atau `Nominal`), nilai potongan, cakupan (`Semua produk`, `Kelas tertentu`, `Paket tertentu`), minimal belanja, tanggal berlaku dari–sampai, maksimal pemakaian, status `Aktif`/`Nonaktif`, dan zona berbahaya `Hapus kupon`.
9. **Sertifikat (`/admin/sertifikat`):**
   - Dua sub-tab: **`Sertifikat Terbit`** (tabel siswa, kelas, nomor, jenis berkas PNG/PDF, tanggal terbit, pratinjau/unduh, serta `Regenerate` per sertifikat dan massal yang tercatat di `AuditLog`) dan **`Template Sertifikat`** (grid kartu thumbnail, nama, dimensi `W × H px`, chip kelas pemakai dengan badge `Draft`/`Terbit`, `Edit`, `Hapus` aman yang menolak jika masih dipakai kelas `PUBLISHED` atau sertifikat terbit, dan tombol utama `+ Tambah sertifikat`).
   - Editor visual `react-konva` di `/admin/sertifikat/template/baru` dan `/admin/sertifikat/template/[id]`: panel kiri untuk nama template, multi-select kelas dengan pencarian/filter ringkas, status kesiapan perpindahan kelas, `certPrefix` (saat tepat satu kelas dipilih), modal konfirmasi perpindahan kelas `DRAFT`, unggah background PNG/JPG (maks 5 MB, 4096 × 4096 px), 4 elemen teks (`Nama Siswa`, `Nama Kelas`, `Kode Sertifikat`, `Tanggal Terbit`) dengan properti posisi/lebar persentase, ukuran font relatif terhadap `bgWidth`, font offline Playfair Display, Plus Jakarta Sans, Tinos, Lora, Great Vibes, dan JetBrains Mono, ketebalan, warna, perataan; kanvas kanan mendukung drag-and-drop, `Konva.Transformer` untuk lebar, snap guide tengah, pratinjau nama kelas terpanjang, dan unduh pratinjau PNG.
   - Validasi server (`POST`/`PATCH` template) mengunci baris `Course` dengan `FOR UPDATE`, menolak `409 Conflict` jika kelas `PUBLISHED` milik template lain dipindahkan atau kelas `PUBLISHED` dilepas menjadi tanpa template, serta mencatat `AuditLog` untuk penambahan, perpindahan, dan pelepasan kelas `DRAFT`.
10. **Audit Log (`/admin/audit-log`):**
    - Tabel rekaman aksi admin (`Waktu`, `Admin`, `Aksi`, `Target`, `Detail`), filter berdasarkan admin dan jenis aksi, tombol `Ekspor CSV`, serta catatan retensi otomatis 90 hari.
11. **Forum Tanya-Jawab (`/admin/forum`):**
    - Daftar pertanyaan siswa dari seluruh materi dengan badge counter di sidebar untuk pertanyaan yang belum dijawab, filter status jawaban, dan form balas langsung sebagai `Admin` (mengirim notifikasi ke siswa penanya).
12. **Laporan Pendapatan & Rekening (`/admin/pendapatan`, `/admin/rekening`, `/tambah`):**
    - **Pendapatan:** KPI (`Total pendapatan`, `Bulan ini`, `Menunggu verifikasi`), tabel riwayat transaksi terverifikasi, dan tombol `Ekspor CSV`.
    - **Rekening:** Tabel rekening bank tujuan transfer (`Bank`, `Nomor rekening`, `Atas nama`, `Status`, `Edit`), form tambah/edit rekening dengan kartu `Pratinjau` langsung, kartu ringkasan total transaksi per rekening, dan tabel `Riwayat rekening`.
13. **Profil & Pengaturan Akun Admin (`/admin/profil`, `/admin/pengaturan`):**
    - Halaman profil admin dengan modal `Ubah profil` (memerlukan konfirmasi kata sandi saat ini untuk menyimpan perubahan) dan modal `Ganti password`.
    - Halaman pengaturan akun untuk mengubah kata sandi dan mengatur *checkbox* notifikasi email admin (`Email pesanan baru`, `Email pembayaran masuk`, `Ringkasan harian`).
14. **Inbox Pesan Kontak Admin (`/admin/pesan`):**
    - Menampilkan 3 KPI (`Total pesan`, `Belum selesai`, `Sudah selesai`), filter pencarian (nama/email/isi pesan), filter kategori (`Pembayaran`, `Akses kelas`, `Login`, `Refund`, `Teknis`, `Lainnya`), dan filter status (`Belum selesai`/`Sudah selesai`) dengan paginasi server-side (default 10, maksimal 50 per halaman).
    - Tabel pesan menampilkan waktu, pengirim dengan badge `Siswa`/`Tamu`, kategori, cuplikan isi, status, dan tombol `Lihat detail` yang membuka modal detail: salin email, tautan `Balas via email`, tautan profil siswa (jika akun terdaftar), isi pesan penuh, tombol `Tandai selesai`/`Buka kembali`, dan tombol `Hapus pesan` yang hanya tersedia untuk `SUPER_ADMIN` dengan konfirmasi. Perubahan status dan penghapusan tercatat di `AuditLog`.
    - Menu `Pesan` di sidebar admin menampilkan counter limau untuk pesan yang belum selesai; item menu `Admin` hanya tampil untuk `SUPER_ADMIN`.

---

## 7. Otomasi Latar Belakang & Notifikasi Email
- **Scheduler (`node-cron`):**
  - Setiap 5 menit: mengecek pesanan `PENDING_PAYMENT` yang telah melewati `expiresAt` (24 jam) dan mengubah statusnya menjadi `EXPIRED`.
  - Setiap hari pukul 02.00 WIB: menghapus `AuditLog` yang berusia lebih dari 90 hari dalam batch aman (1000 baris per batch, maksimal 20 batch per run) dengan `pg_try_advisory_xact_lock` dan `FOR UPDATE SKIP LOCKED`.
  - Setiap hari pukul 02.15 WIB: menghapus `EmailLog` yang berusia lebih dari 90 hari dengan batch dan advisory lock yang sama.
  - Setiap hari pukul 02.30 WIB: menghapus `ArticleMedia` orphan (`materialId = null`) yang berusia lebih dari 24 jam beserta file storage yang tidak lagi direferensikan, dilindungi advisory lock transaksi.
  - Kegagalan job dicatat lengkap dengan nama job, durasi, dan error tanpa mematikan server; registrasi scheduler memvalidasi seluruh ekspresi cron dan rollback bila gagal.
- **Email Transaksional (`nodemailer` -> Mailpit di Docker / SMTP di produksi):**
  - Mencatat setiap pengiriman di `EmailLog`. `src/lib/mailer.ts` mendukung template transaksional `order_created`, `access_granted`, `certificate_issued`, `password_reset`, `email_verification`, dan `email_verification_otp` (kode verifikasi akun 6 digit dengan masa berlaku 10 menit melalui Better Auth `emailOTP`), serta email operasional admin/refund seperti `admin_invitation`, `admin_account_updated`, `refund_processed`, dan `admin_notification`.
  - Pengiriman SMTP memakai timeout eksplisit dan antrean non-blocking: `EmailLog` dibuat `PENDING`, pengiriman berjalan di latar belakang, lalu status akhir selalu di-update ke `SENT` atau `FAILED` tanpa menggagalkan request utama.
  - Status pengiriman dicatat sebagai `PENDING`, `SENT`, atau `FAILED` dengan pesan galat bila gagal.

---

## 8. Performa, Batas Permintaan & Keandalan
- **Payload Halaman Ringan:** `/belajar/[slug]` memuat metadata kurikulum lebih dulu dan mengambil field berat (`articleContent`, path video/slide) hanya untuk materi aktif; `/kelas/[slug]` mengambil field preview berat hanya untuk materi `isFreePreview`. Daftar forum awal dibatasi 50 thread dan 50 balasan per thread.
- **Otorisasi File Efisien:** `/api/files/[...path]` mencari kandidat `articleContent` di database dengan query terparameter dan memanfaatkan indeks path, bukan memuat seluruh JSON artikel ke Node. Aturan otorisasi, `Cache-Control`, dan Range `206` tidak berubah.
- **Rate Limit Tambahan:** `PATCH /api/admin/profile` 20/10 menit; `POST /api/admin/profile/password`, preview template, dan regenerate sertifikat 10/10 menit; upload media artikel 40/10 menit dan hapus 60/10 menit; progress belajar 120/10 menit; klaim sertifikat 10/10 menit; quiz GET 120/menit, submit/start 60/5 menit; pdf-worker 120/menit; forum GET/like 120/menit dan buat thread/balasan 30/10 menit. Semua per IP atau user+IP dengan respons `429` + `Retry-After`.
- **Antrean Render Chromium:** render sertifikat (penerbitan, pratinjau template, regenerate) melewati antrean global per proses dengan default konkurensi 1 (dapat diatur `CERTIFICATE_RENDER_MAX_CONCURRENCY`, maksimum 4), panjang antrean 12, dan timeout tunggu 60 detik. Antrean penuh/timeout mengembalikan `503` + `Retry-After`, dan slot selalu dilepas di `finally`.
- **Font, Proxy & Error:** font lokal memakai fallback eksplisit dan `adjustFontFallback`; metadata viewport/theme color tersedia; `src/proxy.ts` menggantikan `middleware.ts`; `global-error.tsx` menjadi fallback error root. Beranda menampilkan jumlah kelas `PUBLISHED` akurat dari `count` terpisah.
- **Kontainer & Log:** image Docker multi-stage hanya membawa dependency produksi, source aplikasi (`src`) termasuk Prisma Client, dan `seed-tools`; seed tetap dapat dijalankan via `npx tsx prisma/seed.ts` dan helper E2E `tsx` di container; compose pengembangan dan produksi memakai rotasi log `json-file` 10 MB × 3 file.