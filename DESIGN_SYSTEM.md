# DESIGN_SYSTEM.md — Programmer Zaman Purba LMS

## 1. Filosofi Visual
Antarmuka mengusung gaya **Editorial Neo-Brutalist**: perpaduan latar krem hangat yang nyaman dibaca, tipografi *serif* klasik untuk judul utama, *sans-serif* bersih untuk elemen fungsional, serta kartu dan tombol dengan garis tepi (*border*) hitam-olive tegas dan bayangan padat (*hard offset shadow*).

---

## 2. Palet Warna & Token Tailwind

### 2.1 Warna Dasar & Permukaan
- **Canvas Utama (`bg-cream`):** `#F4F2EC` — Latar belakang seluruh halaman publik, siswa, dan area konten admin.
- **Permukaan Kartu & Input (`bg-surface`):** `#FAF9F5` — Latar kartu, modal dialog, navbar mengambang, dan kolom input.
- **Permukaan Sekunder / Banner Info (`bg-sand`):** `#EAE6DC` — Latar pita informasi (*notice strip*), input terkunci (`ID kelas`, `ID kupon`, `ID admin`), dan tombol non-aktif.
- **Olive Gelap / Charcoal (`bg-olive`):** `#182218` — Sidebar panel admin, header tabel admin, kanvas pemutar video, kartu akses kelas aktif, dan tombol gelap.
- **Olive Aksen Gelap (`bg-olive-hover`):** `#222F22` — Latar item menu sidebar admin yang sedang aktif (dengan border `#3A4A3A`).

### 2.2 Warna Aksen Utama
- **Hijau Limau (`bg-lime`):** `#B8E356` — Tombol aksi utama (`Masuk`, `Beli kelas`, `Lanjutkan ke pembayaran`, `Simpan perubahan`, `Lihat situs`), kartu KPI pertama, item materi aktif di *course player*, dan opsi bank terpilih.
- **Oranye Coral (`bg-coral`):** `#F26444` — Kartu kelas/paket tema 01, tombol tambah data (`Tambah kupon`, `Tambah paket`, `Tambah siswa`, `Simpan kelas`), tombol aksi kesalahan (`Kembali ke beranda`, `Reset filter`), tombol `keluar`, dan avatar inisial.
- **Ungu Pastel (`bg-purple`):** `#9E8FB2` — Kartu daftar akun (`02`), kartu `Paket Backend`, kartu bantuan (`Butuh bantuan?` / `Masih ragu?`), dan aksen tumpukan kartu dekoratif.

### 2.3 Warna Teks & Garis Tepi
- **Teks Utama (`text-ink`):** `#182218`
- **Teks Sekunder (`text-muted`):** `#5C635A`
- **Border Tegas (`border-ink`):** `#182218` (ketebalan `1.5px` atau `2px`)
- **Border Halus (`border-subtle`):** `#D8D4C9` (ketebalan `1px` untuk pembatas dalam kartu, baris tabel, dan input standar)

### 2.4 Warna Status Semantik
- **Sukses / Disetujui / Aktif / Terverifikasi / Dibuat:**
  - Latar badge: `#E3F1D8` | Teks: `#265C2B`
- **Menunggu Verifikasi / Menunggu Review / Diproses / Draft:**
  - Latar badge: `#F5ECD7` | Teks: `#8A5A19`
- **Ditolak / Ditangguhkan / Error / Zona Hapus:**
  - Latar badge: `#F7DCD8` | Teks: `#A6261E`
  - Latar banner zona hapus (`Hapus kelas`, `Hapus kupon`): `#FBE9E7` dengan border `#F3C6C1` dan tombol merah solid `#C62828` (teks putih).
- **Kedaluwarsa / Nonaktif / Selesai:**
  - Latar badge: `#EAE7DF` | Teks: `#5C635A`

---

## 3. Tipografi
Konfigurasikan dua keluarga font utama melalui `next/font/google` di `src/app/layout.tsx`:
1. **`font-serif` (`Playfair Display`):**
   - Variabel `--font-playfair`, bobot `500` dan `600`, dipetakan ke token Tailwind `--font-serif`.
   - Digunakan untuk logo teks `Programmer Zaman Purba`, seluruh judul halaman (`H1`), judul kartu kelas/paket, angka besar (`404`, `500`, `01`, `02`), harga utama (`Rp600.000`), dan nilai angka kartu KPI admin.
   - Bobot `500`–`600`, `tracking-tight` (`-0.02em`).
2. **`font-sans` (`Plus Jakarta Sans`):**
   - Variabel `--font-jakarta`, bobot `400`, `500`, `600`, `700`, dipetakan ke token Tailwind `--font-sans`.
   - Digunakan untuk teks paragraf, label formulir, header & isi tabel, badge status, tombol, dan menu navigasi.
3. **Eyebrow Label (Kategori / Breadcrumb di atas H1):**
   - `text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C635A]` (contoh: `KATALOG`, `PAKET BELAJAR`, `AKUN SAYA`, `OVERVIEW / PESANAN`).
4. **Font Offline Sertifikat:**
   - Enam keluarga font tersedia lokal di `assets/fonts/` untuk render PNG dan editor template sertifikat: `Playfair Display`, `Plus Jakarta Sans`, `Tinos`, `Lora`, `Great Vibes`, dan `JetBrains Mono` (didaftarkan di `src/lib/certificate-fonts.ts` dengan bobot masing-masing). Font tidak dimuat dari jaringan eksternal saat render.

---

## 4. Border, Radius & Hard Offset Shadow
- **Kartu Utama & Modal (Sisi Publik/Siswa):**
  `rounded-2xl border-[1.5px] border-[#182218] bg-[#FAF9F5] shadow-[3px_3px_0px_#182218]`
- **Kartu Pembungkus Form & Tabel (Panel Admin):**
  `rounded-2xl border border-[#D8D4C9] bg-[#FAF9F5]` (tanpa shadow berat agar tabel dan form padat tetap nyaman dibaca).
- **Kartu KPI Admin (Grid 3–4 Kolom):**
  `rounded-xl border-[1.5px] border-[#182218] p-5` — Kartu pertama wajib berlatar `#B8E356`, kartu kedua dan seterusnya berlatar `#FAF9F5`.
- **Tombol Pill Utama (Publik & Siswa):**
  `rounded-full border-[1.5px] border-[#182218] shadow-[3px_3px_0_#182218] font-medium` dengan interaksi 3D pada Bagian 4.1.
- **Tombol Aksi Admin & Tabel (`Tambah ...`, `Simpan ...`, `Buka detail`, `Edit`):**
  `rounded-xl border-[1.5px] border-[#182218] shadow-[3px_3px_0_#182218] font-medium` dengan interaksi 3D pada Bagian 4.1.
- **Tombol Sekunder / Netral (`Batal`, `Kembali`, `Ubah`, `Sebelumnya`):**
  `rounded-xl border border-[#D8D4C9] bg-[#FAF9F5] text-[#182218] hover:border-[#182218]`
- **Input, Textarea & Select:**
  `rounded-xl border border-[#D8D4C9] bg-[#FAF9F5] px-3.5 py-2.5 text-sm text-[#182218] placeholder:text-[#8E948C] focus:border-[#182218] focus:outline-none`
  - Input error: `border-[#A6261E]` dengan pesan error kecil di bawahnya (`text-xs text-[#A6261E]`).
  - Input terkunci (`readOnly` ID): `bg-[#EAE6DC] border-[#D8D4C9] text-[#5C635A]` dengan ikon gembok kecil di kiri.

### 4.1 Interaksi 3D Tombol & Kartu Interaktif
- **Tombol 3D (`.btn-3d`):** Posisi normal `translate-x-0 translate-y-0 border-[1.5px] border-[#182218] shadow-[3px_3px_0_#182218]`. Saat hover tertarik keluar `-translate-x-[2px] -translate-y-[2px]` dengan bayangan `5px 5px 0 #182218`. Saat active tertekan rata `translate-x-[3px] translate-y-[3px] shadow-none`. Transisi `150ms ease-out` untuk `transform`, `box-shadow`, dan `background-color`.
- **Tombol Besar/CTA (`.btn-3d.btn-3d-lg`):** Border `2px`, bayangan normal `4px 4px 0 #182218`, hover `6px 6px 0 #182218`, active `translate-x-[4px] translate-y-[4px] shadow-none`.
- **Tombol Disabled:** `pointer-events-none`, `opacity-50`, dan posisi kembali `translate-x-0 translate-y-0` tanpa efek hover/active.
- **Kartu / Blok Interaktif (`.card-3d` atau `Card` dengan prop `interactive`):** Border `2px`, bayangan normal `4px 4px 0 #182218`, hover tertarik keluar `-translate-x-[3px] -translate-y-[3px]` dengan bayangan `7px 7px 0 #182218`. Transisi `180ms ease-out` untuk `transform` dan `box-shadow` serta `will-change-transform`.
- **Active Kartu:** `translate-x-[2px] translate-y-[2px]` dengan bayangan `2px 2px 0 #182218` hanya untuk kartu yang seluruh permukaannya berupa `<Link>` atau `<button>`. Kartu yang memiliki tombol di dalamnya cukup memakai efek hover agar tidak bentrok dengan active tombol dalam.
- **Cakupan:** Terapkan tombol 3D dan kartu interaktif pada tombol berbayangan, kartu kelas/paket, rekomendasi, kelas saya, keunggulan, dan daftar kelas forum admin. Jangan terapkan animasi gerak pada container form besar, area tabel, modal, atau box input statis.

---

## 5. Anatomi Komponen Utama

### 5.1 Floating Pill Navbar (Publik & Siswa)
- Wadah terpusat (`max-w-6xl mx-auto mt-6 px-6 h-14 rounded-full border-[1.5px] border-[#182218] bg-[#FAF9F5] shadow-[3px_3px_0px_#182218] flex items-center justify-between`).
- **Kiri:** Wordmark `Programmer Zaman Purba` (`font-serif font-semibold text-base`).
- **Kanan (Belum Login):** Link `Kelas`, link `Paket`, dan tombol pill `Masuk` (`bg-[#B8E356] px-5 py-1.5 text-sm`).
- **Kanan (Sudah Login):**
  - Link `Kelas` (dengan garis bawah hijau limau `border-b-2 border-[#B8E356]` saat aktif) dan link `Paket`.
  - Tombol lonceng notifikasi bulat (`w-9 h-9 rounded-full border border-[#D8D4C9] bg-[#FAF9F5]`) dengan titik indikator coral jika ada notifikasi belum dibaca.
  - Dropdown profil berbentuk pill (`rounded-full border-[1.5px] border-[#182218] bg-[#B8E356] pl-1.5 pr-3 py-1 flex items-center gap-2`) berisi lingkaran avatar inisial (`w-7 h-7 rounded-full bg-[#F26444] text-white text-xs font-bold`), nama lengkap, dan ikon chevron bawah. Menu dropdown: `Kelas saya`, `Pesanan saya`, `Profil`, dan `Keluar`.

### 5.2 Footer 3 Kolom (Publik & Siswa)
- Garis pemisah atas `border-t border-[#DCD8CE] mt-16 py-8`.
- Grid 3 kolom dalam `max-w-6xl mx-auto`:
  - **Kiri:** `Programmer Zaman Purba` (`font-serif font-semibold`) + subjudul `Kursus coding mandiri dengan alur belajar berurutan.` (`text-xs text-[#5C635A]`).
  - **Tengah:** Link sejajar `Syarat`, `Privasi`, `Kebijakan refund` (`text-xs text-[#5C635A] hover:text-[#182218]`).
  - **Kanan:** Link `Kontak admin` (`text-xs text-[#5C635A] hover:text-[#182218]`).

### 5.3 Layout Split-Card Autentikasi (`/masuk`, `/daftar`, `/admin/masuk`)
- Tidak menggunakan floating pill navbar; header minimalis berisi `Programmer Zaman Purba` di kiri dan link `Butuh bantuan?` di kanan.
- Konten utama: Grid 2 kartu sejajar (`max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch`), masing-masing `rounded-2xl border-[1.5px] border-[#182218] shadow-[3px_3px_0px_#182218] p-8`:
  - `/masuk`: Kartu form putih di kiri (`AKUN / Masuk`), kartu informasi limau (`#B8E356`) di kanan bertuliskan angka besar `01` dan judul serif `Lanjut belajar dengan arah yang jelas.`.
  - `/daftar`: Kartu informasi ungu (`#9E8FB2`) di kiri bertuliskan angka besar `02` dan judul serif `Mulai dari nol, sampai bisa.`, kartu form putih di kanan (`AKUN / Daftar`).
  - `/admin/masuk`: Kartu form putih di kiri (`PANEL ADMIN / Masuk admin`), kartu informasi limau (`#B8E356`) di kanan dengan ikon gembok dan judul serif `Kelola pesanan, kelas, dan siswa dari satu tempat.`.
- **Animated Auth (`framer-motion`):** `/masuk` dan `/daftar` memakai `AnimatedAuthCard` (satu kartu berbingkai `rounded-2xl border-2 border-[#182218] shadow-[6px_6px_0_#182218]`) dengan panel informasi limau/ungu yang meluncur antar-sisi memakai spring saat beralih mode Masuk/Daftar, form berganti dengan `AnimatePresence`, dan teks panel memakai stagger reveal. Di layar kecil tersedia segmented switch `Masuk`/`Daftar` di atas kartu. `/admin/masuk` memakai `AnimatedAuthEntrance` (fade/scale halus saat mount). Semua animasi menghormati `prefers-reduced-motion` melalui `useReducedMotion`/`MotionConfig reducedMotion="user"`.

### 5.4 Ilustrasi Tumpukan Kartu (*Stacked Cards*)
- Digunakan pada header halaman **Semua kelas** (`Kategori populer: AI Agent`) dan **Paket kelas** (`PAKET 01: Fullstack`).
- Terdiri dari 3 kartu berlapis dengan sedikit rotasi (`-rotate-3`, `rotate-1`, `rotate-2`), warna ungu `#9E8FB2`, limau `#B8E356`, dan coral `#F26444` di lapisan paling depan, masing-masing ber-border `#182218` `1.5px` dan sudut `rounded-xl`.

### 5.5 Course Player Layout (`/belajar/[slug]`)
- Grid 2 kolom asimetris (`grid-cols-1 lg:grid-cols-[1fr_320px] gap-6`):
  - **Kolom Kiri:**
    1. Kartu panggung materi (`rounded-2xl border-[1.5px] border-[#182218] shadow-[3px_3px_0px_#182218] overflow-hidden`): latar `#182218` untuk Video; latar `#FAF9F5` dengan ilustrasi header, tipografi artikel nyaman baca, dan tag kategori untuk Artikel; viewer slide PDF dengan navigasi halaman; atau tampilan soal kuis.
    2. Baris navigasi materi di bawah kartu: Judul materi & durasi di kiri; tombol `< Sebelumnya`, `✓ Tandai selesai` (limau), dan `Selanjutnya >` (hitam-olive `#182218` teks putih) di kanan.
    3. Kartu **Diskusi Materi & Soal**: Form input pertanyaan + tombol `Kirim` (limau), daftar diskusi bersarang dengan balasan admin dibingkai `border border-[#182218] rounded-xl` dan badge hitam `Admin`.
  - **Kolom Kanan:**
    1. Kartu `Progres kelas` dengan persentase besar di kanan atas dan progress bar hitam-olive.
    2. Kartu `BAB & Materi` dengan daftar bab yang bisa dibuka-tutup (*accordion*). Materi aktif disorot penuh dengan latar `#B8E356` dan sudut `rounded-xl`; materi selesai diberi ikon centang hijau; materi terkunci diberi ikon gembok.

### 5.6 Transisi Halaman & Loading Bar Navigasi
- **Staggered Page Reveal:** Setiap perpindahan rute pada grup `(public)`, `(student)`, dan `admin` memakai animasi `.animate-page-enter` yang dipasang satu kali pada `<main>` atau kontainer langsung section utama. Setiap anak langsung kontainer memakai `@keyframes page-section-enter` (`opacity: 0 → 1`, `translate: 0 14px → none`, durasi `0.35s cubic-bezier(0.22, 1, 0.36, 1)`, `animation-fill-mode: backwards`) dengan jeda berurutan `0ms`, `50ms`, `100ms`, `150ms`, `200ms`, lalu dibatasi `250ms` untuk anak keenam dan seterusnya. Section bersarang dapat memakai `.animate-reveal` dengan variabel `--reveal-delay`. Properti `translate` dengan state akhir `none` dan `backwards` dipakai agar tidak mengunci hover/active `.btn-3d`/`.card-3d` maupun meninggalkan containing block baru yang merusak modal `position: fixed` Radix UI. `template.tsx` pada ketiga grup rute mempertahankan remount konten tanpa wrapper `<div>` tambahan, sehingga Navbar kapsul atas dan Sidebar Admin tetap diam. Pengguna dengan `prefers-reduced-motion: reduce` langsung melihat konten tanpa animasi, termasuk transisi `#nprogress`.
- **Loading Bar Navigasi:** `NextTopLoader` dipasang di root layout dengan konfigurasi `color="#B8E356"`, `height={3}`, `showSpinner={false}`, `initialPosition={0.08}`, `crawlSpeed={200}`, `speed={250}`, `zIndex={1600}`, dan glow `0 0 8px #B8E356, 0 0 4px #182218` agar selalu terlihat di atas konten namun tetap selaras dengan palet krem dan olive.

### 5.7 Search Box dengan Saran Langsung (`/kelas`)
- **Input:** `rounded-xl border-[1.5px] border-ink bg-surface shadow-[3px_3px_0_#182218]`, ikon kaca pembesar di kiri, tombol hapus `X` di kanan, serta label kecil uppercase `Cari kelas`.
- **Dropdown Saran:** `absolute` di dalam wrapper `relative` (lebar `min(calc(100vw - 2rem), 28rem)`, `z-50`) dengan `rounded-2xl border-2 border-ink bg-surface shadow-[5px_5px_0_#182218]` agar tidak terpotong container maupun animasi `.animate-page-enter`.
- **Isi Berurutan:** chip kategori terkait berlatar limau `#B8E356` (`Database →`), daftar kelas (judul, badge kategori, harga, alasan kecocokan kecil bila bukan cocok judul), daftar paket dengan aksen ungu pastel `#9E8FB2`, dan baris footer `Lihat semua hasil untuk "{kata kunci}" →` dengan latar krem yang berubah limau saat aktif.
- **State Aktif & Fokus:** item aktif memakai latar `#182218` dengan teks limau atau latar krem berborder ink; navigasi keyboard tidak memindahkan fokus keluar dari input. Baris info hasil fuzzy memakai pita tipis `border-[1.5px] border-ink bg-sand` dengan chip kategori limau dan tautan `Reset filter`.

### 5.8 Panel Admin Shell (`/admin/*`)
- **Sidebar Kiri Tetap (`w-60 bg-[#182218] text-[#FAF9F5] shrink-0 flex flex-col justify-between p-4`, `lg:sticky lg:top-0 lg:h-screen`):**
  - Pada layar di bawah `lg`, tersedia bar atas olive dengan tombol `Menu` (target sentuh minimal 44px) yang membuka drawer sidebar `w-72` dengan overlay gelap, fokus terperangkap, dan dapat ditutup dengan `Escape`/tombol tutup.
  - Header logo: Kotak hijau limau `w-8 h-8 rounded-lg bg-[#B8E356]` + `Programmer Zaman Purba` & subjudul `Panel admin`.
  - Kelompok menu dengan label kategori `10px uppercase tracking-wider text-[#8C968A]`:
    - `OVERVIEW`: `Dashboard`, `Pesanan`, `Kelas`, `Paket`
    - `MANAGEMENT`: `Siswa`, `Admin` (khusus `SUPER_ADMIN`), `Kupon`, `Sertifikat`, `Audit log`, `Forum` (dengan pill counter limau jika ada pertanyaan menunggu), `Pesan` (dengan pill counter limau jika ada pesan kontak belum selesai)
    - `REPORTS`: `Pendapatan`, `Rekening`
    - `ACCOUNT`: Kartu ringkasan profil admin (`rounded-xl border border-[#2F3E2F] p-2.5` berisi avatar inisial, username, dan role `Admin utama` / `Admin`), menu `Pengaturan akun`, tombol penuh `Lihat situs` (`bg-[#B8E356] text-[#182218]`), dan tombol penuh `keluar` (`bg-[#F26444] text-white`).
- **Tabel Data Admin:**
  - Header tabel `bg-[#182218] text-[#FAF9F5] text-[11px] font-semibold uppercase tracking-wider` dengan sudut atas membulat (`rounded-t-xl`).
  - Baris data berselang-seling `#FAF9F5` dan `#F4F2EC` dengan teks rata tengah/kiri rapi dan tombol aksi brutalist kecil di kolom terakhir.
- **Toast Notifikasi (Pojok Kanan Bawah):**
  - Kartu mengambang `rounded-xl border border-[#D8D4C9] bg-[#FAF9F5] shadow-md p-3.5 flex items-start gap-3` dengan ikon centang (`✓`) atau peringatan (`⚠`), judul tebal, dan deskripsi 1 baris.

### 5.9 Sub-tab Sertifikat, Editor Template & Inbox Pesan Admin
- **Sub-tab Admin (`/admin/sertifikat`):** Navigasi pill horizontal `Sertifikat Terbit` dan `Template Sertifikat`; tab aktif memakai `border-ink bg-olive text-surface`, tab nonaktif `border-subtle bg-surface text-ink hover:border-ink`. Halaman diawali 3 kartu KPI (kartu pertama limau) dan tabel/grid kartu memakai pola panel admin yang sama.
- **Kartu Template Sertifikat:** Grid kartu `card-3d rounded-2xl bg-surface p-4` dengan thumbnail `rounded-xl border border-subtle bg-sand` (`object-contain`), nama serif, dimensi `W × H px`, chip kelas pemakai berborder subtle, dan tombol aksi `admin`/`secondary`/`danger`.
- **Editor Template Visual (`react-konva`):** Dua panel utama; panel kontrol di kiri memakai input/select/pill group standar, kanvas pratinjau di kanan menampilkan background dengan overlay teks yang bisa digeser/diubah lebarnya (`Konva.Transformer` dengan anchor kiri-tengah/kanan-tengah) serta garis bantu tengah saat snap. Tombol `Simpan template` dan `Unduh pratinjau PNG` ditempatkan aksi utama.
- **Inbox Pesan (`/admin/pesan`):** Header admin, 3 kartu KPI (`Total pesan`, `Belum selesai`, `Sudah selesai`), form filter `rounded-2xl border border-subtle bg-surface p-4`, tabel `AdminTable` dengan badge status `Selesai`/`Belum selesai`, dan modal detail `max-w-2xl` berisi ringkasan metadata di kotak `bg-cream`, tombol `Salin email`/`Balas via email`, aksi `Tandai selesai`/`Buka kembali`, serta `Hapus pesan` (khusus `SUPER_ADMIN`, dengan modal konfirmasi).