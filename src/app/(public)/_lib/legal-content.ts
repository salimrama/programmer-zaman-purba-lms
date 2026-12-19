import {
  CERTIFICATE_MIN_QUIZ_SCORE_PERCENT,
  QUIZ_PASSING_GRADE_PERCENT,
} from "@/lib/learning-rules";

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
}

export interface LegalDocument {
  title: string;
  description: string;
  updatedAt: string;
  sections: LegalSection[];
}

export const LEGAL_UPDATED_AT = "19 Desember 2026";

export const SYARAT_DOCUMENT: LegalDocument = {
  title: "Syarat & Ketentuan",
  description:
    "Aturan penggunaan layanan dan pembelian kelas di Programmer Zaman Purba.",
  updatedAt: LEGAL_UPDATED_AT,
  sections: [
    {
      id: "ketentuan-umum",
      title: "Ketentuan umum",
      paragraphs: [
        "Dengan membuat akun atau membeli kelas di Programmer Zaman Purba, kamu menyetujui syarat dan ketentuan berikut. Layanan ini ditujukan untuk pengguna berusia 13 tahun ke atas.",
        "Programmer Zaman Purba adalah platform belajar mandiri yang menyediakan kelas daring, paket bundling, kuis evaluasi, forum tanya-jawab per materi, dan sertifikat kelulusan PNG.",
      ],
    },
    {
      id: "akun-pengguna",
      title: "Akun pengguna",
      paragraphs: [
        "Kamu bertanggung jawab menjaga kerahasiaan akun, email, dan kata sandi. Semua aktivitas yang terjadi di akunmu dianggap dilakukan oleh pemilik akun.",
        "Satu akun digunakan untuk satu orang. Jika kamu mengaktifkan verifikasi dua langkah, simpan kode cadangan dan aplikasi autentikator dengan aman.",
      ],
    },
    {
      id: "pembelian-akses-kelas",
      title: "Pembelian & akses kelas",
      paragraphs: [
        "Kelas dan paket dibeli dengan sekali bayar melalui transfer bank ke rekening resmi yang tertera di halaman checkout. Pesanan yang belum dibayar akan kedaluwarsa otomatis setelah 24 jam.",
        "Akses kelas diberikan setelah admin memverifikasi bukti transfer, paling lambat 1x24 jam pada hari kerja. Untuk paket bundling, seluruh kelas di dalam paket aktif bersamaan dan berlaku selamanya.",
        `Materi disusun berurutan. Materi berikutnya terbuka setelah materi sebelumnya ditandai selesai. Kuis dinyatakan lulus bila skor minimal ${QUIZ_PASSING_GRADE_PERCENT} persen, dan siswa tetap dapat melanjutkan materi meskipun skor kuis belum mencapai batas tersebut. Sertifikat kelulusan dapat diklaim setelah seluruh materi selesai dan skor terbaik setiap kuis minimal ${CERTIFICATE_MIN_QUIZ_SCORE_PERCENT} persen.`,
      ],
    },
    {
      id: "kebijakan-refund",
      title: "Kebijakan refund",
      paragraphs: [
        "Pengajuan refund hanya berlaku untuk pesanan berstatus disetujui dan diajukan maksimal 1x24 jam setelah pembayaran diverifikasi. Detail lengkapnya diatur pada halaman Kebijakan Refund.",
        "Persentase pengembalian dana mempertimbangkan progres belajar siswa, lalu ditetapkan oleh admin. Jika refund selesai diproses, akses ke kelas terkait dicabut.",
      ],
    },
    {
      id: "penyalahgunaan-konten",
      title: "Penyalahgunaan konten",
      paragraphs: [
        "Materi kelas, video, artikel, slide, kuis, dan sertifikat hanya untuk pemakaian pribadi. Kamu tidak boleh menyalin, mengunggah ulang, menjual kembali, atau membagikan materi tanpa izin tertulis.",
        "Pelanggaran dapat mengakibatkan penangguhan akun tanpa pengembalian dana. Sertifikat yang diterbitkan memuat kode unik dan hanya berlaku untuk akun yang menyelesaikan kelas.",
      ],
    },
    {
      id: "perubahan-syarat",
      title: "Perubahan syarat",
      paragraphs: [
        "Syarat ini dapat diperbarui sewaktu-waktu mengikuti perubahan layanan atau ketentuan yang berlaku. Versi terbaru selalu tersedia di halaman ini beserta tanggal pembaruannya.",
      ],
    },
  ],
};

export const PRIVASI_DOCUMENT: LegalDocument = {
  title: "Kebijakan Privasi",
  description:
    "Bagaimana kami mengumpulkan, memakai, dan melindungi data akun serta data belajarmu.",
  updatedAt: LEGAL_UPDATED_AT,
  sections: [
    {
      id: "data-yang-dikumpulkan",
      title: "Data yang kami kumpulkan",
      paragraphs: [
        "Saat mendaftar, kami menyimpan nama, alamat email, dan kata sandi dalam bentuk hash. Kamu juga dapat menambahkan nomor WhatsApp, kota, dan foto profil dari halaman profil.",
        "Saat mengikuti onboarding, kami menyimpan fokus belajar, tingkat pengalaman, minat teknologi, dan target waktu belajar untuk menyusun rekomendasi kelas.",
        "Saat membeli kelas, kami menyimpan data pesanan, rekening bank yang dipilih, kupon yang digunakan, serta berkas bukti transfer yang kamu unggah.",
      ],
    },
    {
      id: "penggunaan-data",
      title: "Penggunaan data",
      paragraphs: [
        "Data dipakai untuk memberikan akses kelas, memverifikasi pembayaran, memproses refund, mengirim notifikasi transaksi dan balasan forum, serta menampilkan rekomendasi kelas di Beranda.",
        "Kami juga memakai data agregat progres belajar untuk menampilkan status kelas di akunmu dan menerbitkan sertifikat kelulusan.",
      ],
    },
    {
      id: "penyimpanan-keamanan",
      title: "Penyimpanan & keamanan",
      paragraphs: [
        "Kata sandi tidak pernah disimpan dalam bentuk teks biasa. Sesi login memakai cookie aman, dan verifikasi dua langkah berbasis TOTP dapat diaktifkan dari halaman profil.",
        "Bukti transfer, slide, dan sertifikat disimpan di penyimpanan lokal yang hanya dapat diakses melalui pemeriksaan sesi, peran admin, atau kepemilikan akses kelas aktif.",
      ],
    },
    {
      id: "berbagi-data",
      title: "Berbagi data",
      paragraphs: [
        "Kami tidak menjual data pribadimu. Data hanya dibagikan kepada penyedia layanan yang diperlukan untuk mengoperasikan platform, seperti layanan email untuk notifikasi transaksi, atau pihak bank terkait proses pengembalian dana.",
      ],
    },
    {
      id: "hak-kamu",
      title: "Hak kamu",
      paragraphs: [
        "Kamu dapat meminta salinan, koreksi, atau penghapusan data pribadi melalui halaman Kontak admin. Permintaan akan kami proses setelah memastikan identitas pemilik akun.",
      ],
    },
    {
      id: "cookie-pembaruan",
      title: "Cookie & pembaruan",
      paragraphs: [
        "Kami memakai cookie untuk menjaga sesi login dan mengingat preferensi dasar. Kebijakan ini dapat diperbarui sewaktu-waktu, dan versi terbaru selalu tersedia di halaman ini.",
      ],
    },
  ],
};

export const REFUND_DOCUMENT: LegalDocument = {
  title: "Kebijakan Refund",
  description: "Ketentuan pengembalian dana untuk pembelian kelas dan paket.",
  updatedAt: LEGAL_UPDATED_AT,
  sections: [
    {
      id: "syarat-refund",
      title: "Syarat refund",
      paragraphs: [
        "Refund hanya dapat diajukan untuk pesanan yang sudah disetujui (status terverifikasi) dan belum pernah mengajukan refund. Pengajuan paling lambat 1x24 jam setelah waktu verifikasi pembayaran.",
        "Rekomendasi persentase pengembalian dana dihitung dari progres belajar: progres 0 persen direkomendasikan 100 persen, progres 1 sampai 20 persen direkomendasikan 50 persen, dan progres di atas 20 persen direkomendasikan 0 persen. Admin menetapkan persentase akhir sesuai pemeriksaan.",
      ],
    },
    {
      id: "cara-mengajukan",
      title: "Cara mengajukan",
      paragraphs: [
        "Buka halaman Pesanan Saya, pilih pesanan terkait, lalu tekan Ajukan refund. Isi alasan pengajuan dan informasi rekening bank tujuan pengembalian dana, kemudian kirim.",
        "Status pesanan akan berubah menjadi Refund diajukan dan tampil di panel admin untuk ditinjau.",
      ],
    },
    {
      id: "proses-verifikasi",
      title: "Proses verifikasi",
      paragraphs: [
        "Admin memeriksa bukti pembayaran, status akses kelas, dan progres belajar siswa. Pemeriksaan dilakukan paling lambat 1x24 jam pada hari kerja.",
      ],
    },
    {
      id: "pengembalian-dana",
      title: "Pengembalian dana",
      paragraphs: [
        "Dana dikembalikan ke rekening bank yang tercantum pada pengajuan refund. Jika refund diselesaikan, akses ke kelas atau paket terkait otomatis dicabut.",
      ],
    },
    {
      id: "lama-proses",
      title: "Lama proses",
      paragraphs: [
        "Dana masuk dalam 1 sampai 7 hari kerja setelah refund disetujui, tergantung proses bank penerima.",
      ],
    },
    {
      id: "refund-ditolak",
      title: "Refund ditolak",
      paragraphs: [
        "Pengajuan dapat ditolak jika batas 1x24 jam sudah lewat, progres belajar melebihi ketentuan, atau data pengajuan tidak sesuai. Hubungi admin melalui halaman Kontak admin bila kamu membutuhkan penjelasan lebih lanjut.",
      ],
    },
  ],
};
