# SCHEMA.md — Database Prisma 7 & State Machine

## 1. Catatan Teknis Prisma 7
- Pertahankan file `prisma7.config.ts` yang sudah ada di root proyek; jangan mengubahnya kembali ke format Prisma 5/6. Konfigurasi menunjuk skema `prisma/schema.prisma`; Prisma Client di-generate ke `src/generated/prisma` (dijalankan otomatis oleh `npm run build` lewat `prisma generate`).
- Gunakan driver PostgreSQL resmi (`@prisma/adapter-pg` + `pg`) pada `src/lib/db.ts` sesuai konfigurasi Prisma 7.
- Seluruh operasi pembuatan nomor urut (`INV-...`, `KLS-...`, `PKT-...`, `KPN-...`, `SIS-...`, `ADM-...`, `PZP-...`) dan perubahan status transaksi wajib dijalankan di dalam `prisma.$transaction(...)`.
- Indeks performa tambahan untuk halaman dan query berbeban tinggi:
  - Katalog: `Course @@index([status, category])`, `Course @@index([status, createdAt])`, `Course @@index([certificateTemplateId])`.
  - Pesanan: `Order @@index([userId, createdAt])`, `Order @@index([status, expiresAt])`, `Order @@index([status, verifiedAt])`, `Order @@index([status, createdAt])`, `Order @@index([createdAt])`, `Order @@index([couponId])`, `Order @@index([paymentProofPath])`, `Order @@index([courseId])`, `Order @@index([packageId])`.
  - Path media/file: `Material @@index([videoPathOrUrl])`, `@@index([articleImagePath])`, `@@index([slideOriginalPath])`, `@@index([slidePdfPath])`; `Certificate @@index([pdfPath])`, `@@index([imagePath])`, `@@index([issuedAt])`; `ArticleMedia.path` unik.
  - Pengguna dan log: `User @@index([role, status, createdAt])`; `AuditLog @@index([action, createdAt])`; `EmailLog @@index([createdAt])`.
- Indeks `pg_trgm`/GIN tidak ditulis di `prisma/schema.prisma` agar `prisma db push` tetap deterministik. SQL manual opsional (ekstensi + indeks GIN untuk pencarian teks) didokumentasikan terpisah di `docs/DEPLOYMENT.md`.

---

## 2. Daftar Enums

```prisma
enum Role {
  STUDENT
  ADMIN
  SUPER_ADMIN
}

enum UserStatus {
  ACTIVE
  INACTIVE
  SUSPENDED
}

enum CourseLevel {
  PEMULA
  MENENGAH
  MAHIR
}

enum PublishStatus {
  DRAFT
  PUBLISHED
}

enum CardTheme {
  CORAL
  LIME
  PURPLE
}

enum MaterialType {
  VIDEO
  ARTICLE
  QUIZ
  SLIDE
}

enum VideoSource {
  LOCAL
  YOUTUBE
}

enum PackagePricingMode {
  DISCOUNT_NOMINAL
  DISCOUNT_PERCENT
  FIXED
}

enum CouponType {
  PERCENT
  NOMINAL
}

enum CouponScope {
  ALL
  SPECIFIC_COURSES
  SPECIFIC_PACKAGES
}

enum OrderStatus {
  PENDING_PAYMENT
  PENDING_VERIFICATION
  APPROVED
  REJECTED
  EXPIRED
  CANCELLED
  REFUND_REQUESTED
  REFUND_PROCESSING
  REFUNDED
  REFUND_REJECTED
}

enum RefundStatus {
  PENDING_REVIEW
  PROCESSING
  COMPLETED
  REJECTED
}

enum EnrollmentStatus {
  ACTIVE
  REVOKED
}

enum EmailStatus {
  PENDING
  SENT
  FAILED
}

enum QuizSessionStatus {
  IN_PROGRESS
  SUBMITTED
  EXPIRED
}

enum ArticleMediaKind {
  IMAGE
  VIDEO
  SLIDE
}

---

## 3. Entitas & Relasi Database

### 3.1 Autentikasi & Pengguna (Terintegrasi Better-Auth)
Pertahankan tabel inti Better-Auth (`user`, `session`, `account`, `verification`, `twoFactor`) dan lengkapi model `User` dengan kolom berikut:
- **`User`**:
  - `id` (`String @id @default(cuid())`)
  - `code` (`String @unique`) — Format: `SIS-YYMM-XXXX` (Siswa) atau `ADM-YYMM-XXXX` (Admin)
  - `name` (`String`)
  - `email` (`String @unique`)
  - `emailVerified` (`Boolean @default(false)`)
  - `image` (`String?`) — Path relatif di `storage/avatars/`
  - `phone` (`String?`)
  - `city` (`String?`)
  - `role` (`Role @default(STUDENT)`)
  - `status` (`UserStatus @default(ACTIVE)`)
  - `banned` (`Boolean @default(false)`) — Flag blokir dari plugin admin Better Auth; user dengan `banned = true` ditolak saat membuat sesi.
  - `banReason` (`String?`)
  - `banExpires` (`DateTime?`)
  - `twoFactorEnabled` (`Boolean @default(false)`)
  - `onboardingData` (`Json?`) — Jawaban 4 langkah onboarding (fokus, pengalaman, minat teknologi maks 3, target waktu)
  - `prefWeeklySummary` (`Boolean @default(true)`)
  - `prefPromo` (`Boolean @default(false)`)
  - `prefAdminNewOrder` (`Boolean @default(true)`)
  - `prefAdminPaymentReceived` (`Boolean @default(true)`)
  - `prefAdminDailySummary` (`Boolean @default(false)`)
  - `lastActiveAt` (`DateTime?`)
  - `createdAt` (`DateTime @default(now())`)
  - `updatedAt` (`DateTime @updatedAt`)
  - Relasi: `sessions`, `accounts`, `twoFactors`, `orders`, `verifiedOrders`, `processedRefunds`, `enrollments`, `quizAttempts`, `quizSessions`, `certificates`, `forumThreads`, `forumReplies`, `forumLikes`, `notifications`, `supportMessages`, `auditLogs`, `articleMedia`.
  - Indeks: `@@index([role, status, createdAt])` untuk listing siswa/admin dan agregasi KPI.

### 3.2 Tabel Inti Better Auth & Sequence
Model berikut dipakai langsung oleh `better-auth` / generator nomor urut (`src/lib/auth.ts`, `src/lib/sequence.ts`):
- **`Session`** (`@@map("session")`):
  - `id` (`String @id @default(cuid())`)
  - `expiresAt` (`DateTime`)
  - `token` (`String @unique`)
  - `createdAt` (`DateTime @default(now())`), `updatedAt` (`DateTime @updatedAt`)
  - `ipAddress` (`String?`), `userAgent` (`String?`)
  - `userId` (`String`) -> relasi `User` (`onDelete: Cascade`), `impersonatedBy` (`String?`)
  - `@@index([userId])`
- **`Account`** (`@@map("account")`):
  - `id` (`String @id @default(cuid())`), `accountId` (`String`), `providerId` (`String`), `userId` (`String`) -> relasi `User` (`onDelete: Cascade`)
  - `accessToken`, `refreshToken`, `idToken`, `scope`, `password` (`String?`)
  - `accessTokenExpiresAt`, `refreshTokenExpiresAt` (`DateTime?`)
  - `createdAt` (`DateTime @default(now())`), `updatedAt` (`DateTime @updatedAt`)
  - `@@unique([providerId, accountId])`, `@@index([userId])`
- **`Verification`** (`@@map("verification")`):
  - `id` (`String @id @default(cuid())`), `identifier` (`String`), `value` (`String`), `expiresAt` (`DateTime`), `createdAt` (`DateTime @default(now())`), `updatedAt` (`DateTime @updatedAt`)
  - `@@index([identifier])`
- **`TwoFactor`** (`@@map("twoFactor")`):
  - `id` (`String @id @default(cuid())`), `secret` (`String`), `backupCodes` (`String`), `userId` (`String`) -> relasi `User` (`onDelete: Cascade`)
  - `verified` (`Boolean @default(true)`), `failedVerificationCount` (`Int @default(0)`), `lockedUntil` (`DateTime?`)
  - `@@index([userId])`
- **`Sequence`** (`@@map("sequence")`):
  - `key` (`String @id`) — kunci seperti `INV:2612`, `KLS:2612`, `PZP:PZP-GO-2026`
  - `value` (`Int`) — nilai counter terakhir yang dinaikkan di dalam transaksi untuk kode `INV-...`, `KLS-...`, `PKT-...`, `KPN-...`, `SIS-...`, `ADM-...`, dan `PZP-...`

### 3.3 Katalog Kelas, Bab, Materi & Kuis
- **`Course`**:
  - `id` (`String @id @default(cuid())`)
  - `code` (`String @unique`) — Format: `KLS-YYMM-XXXX`
  - `slug` (`String @unique`)
  - `title` (`String`)
  - `category` (`String`) — `AI Agent`, `Arsitektur`, `Database`, `DevOps`, `Framework`, `Fundamental`, `Mobile`, `Pemrograman`, `Quality Assurance`, `Tools`
  - `level` (`CourseLevel @default(PEMULA)`)
  - `price` (`Int`) — Harga normal dalam Rupiah
  - `discountPrice` (`Int?`) — Harga setelah diskon kelas (opsional)
  - `status` (`PublishStatus @default(DRAFT)`) — Hanya bisa diubah ke `PUBLISHED` jika template sertifikat sudah dibuat
  - `description` (`String @db.Text`)
  - `cardTheme` (`CardTheme @default(CORAL)`)
  - `hasCertificateTemplate` (`Boolean @default(false)`)
  - `certPrefix` (`String @default("PZP-KLS")`) — Contoh: `PZP-GO-2026`
  - `certCoordConfig` (`Json`) — Koordinat PDF lama `{ name: {x, y, size}, course: {x, y, size}, date: {x, y, size}, code: {x, y, size} }`
  - `certificateTemplateId` (`String?`) — Relasi opsional ke `CertificateTemplate` (`onDelete: SetNull`)
  - `createdAt` (`DateTime @default(now())`)
  - `updatedAt` (`DateTime @updatedAt`)
  - Relasi: `certificateTemplate` (`CertificateTemplate?`), `chapters`, `orders`, `packageCourses`, `enrollments`, `certificates`, `forumThreads`
  - Indeks: `@@index([status, category])`, `@@index([status, createdAt])`, `@@index([certificateTemplateId])`
- **`Chapter`**:
  - `id` (`String @id @default(cuid())`)
  - `courseId` (`String`) -> relasi `Course` (`onDelete: Cascade`)
  - `title` (`String`)
  - `order` (`Int`)
- **`Material`**:
  - `id` (`String @id @default(cuid())`)
  - `chapterId` (`String`) -> relasi `Chapter` (`onDelete: Cascade`)
  - `title` (`String`)
  - `type` (`MaterialType`)
  - `order` (`Int`)
  - `isFreePreview` (`Boolean @default(false)`)
  - `durationSeconds` (`Int?`) — Durasi video dalam detik atau estimasi baca artikel
  - `videoSource` (`VideoSource?`)
  - `videoPathOrUrl` (`String?`) — Path di `storage/videos/` atau ID/URL YouTube
  - `articleContent` (`Json?`) — Dokumen JSON editor artikel ala Notion (blok Callout tip/info/warning dan referensi path media, tanpa Base64)
  - `articleImagePath` (`String?`) — Path di `storage/articles/` (`1200x630`)
  - `articleTags` (`Json?`) — Array string tag artikel (misal `["React", "Fundamental", "Komponen"]`)
  - `slideOriginalPath` (`String?`) — Path file asli `.pdf` atau `.pptx` di `storage/slides/`
  - `slidePdfPath` (`String?`) — Path file `.pdf` hasil konversi LibreOffice di `storage/slides/`
  - `slidePageCount` (`Int?`)
  - `slideFileSizeBytes` (`Int?`)
  - Relasi media artikel: `articleMedia` (`ArticleMedia[]`)
  - Indeks: `@@index([chapterId, order])`, `@@index([videoPathOrUrl])`, `@@index([articleImagePath])`, `@@index([slideOriginalPath])`, `@@index([slidePdfPath])` (mempercepat otorisasi `/api/files/[...path]`).
- **`QuizQuestion`**:
  - `id` (`String @id @default(cuid())`)
  - `materialId` (`String`) -> relasi `Material` (`onDelete: Cascade`)
  - `questionText` (`String @db.Text`)
  - `options` (`Json`) — Array 4 string pilihan jawaban (`[A, B, C, D]`)
  - `correctIndex` (`Int`) — Index jawaban benar (`0` sampai `3`)
  - `explanation` (`String? @db.Text`) — Pembahasan yang muncul setelah siswa menjawab
  - `order` (`Int`)

### 3.4 Paket Bundling
- **`BundlePackage`**:
  - `id` (`String @id @default(cuid())`)
  - `code` (`String @unique`) — Format: `PKT-YYMM-XXXX`
  - `slug` (`String @unique`)
  - `title` (`String`)
  - `tagline` (`String`)
  - `description` (`String @db.Text`)
  - `isFeatured` (`Boolean @default(false)`) — Menampilkan badge `PALING LENGKAP`
  - `pricingMode` (`PackagePricingMode @default(DISCOUNT_NOMINAL)`)
  - `priceValue` (`Int`) — Nilai potongan nominal, persentase diskon, atau harga langsung
  - `finalPrice` (`Int`) — Harga akhir paket dalam Rupiah
  - `cardTheme` (`CardTheme @default(LIME)`)
  - `status` (`PublishStatus @default(DRAFT)`)
  - `requirements` (`Json`) — Array string persyaratan belajar
  - `createdAt` (`DateTime @default(now())`)
  - `updatedAt` (`DateTime @updatedAt`)
- **`PackageCourse`**:
  - `packageId` (`String`) -> relasi `BundlePackage` (`onDelete: Cascade`)
  - `courseId` (`String`) -> relasi `Course` (`onDelete: Cascade`)
  - `order` (`Int`)
  - `@@id([packageId, courseId])`

### 3.5 Rekening, Kupon, Pesanan & Refund
- **`BankAccount`**:
  - `id` (`String @id @default(cuid())`)
  - `bankName` (`String`) — Contoh: `BCA`, `BRI`, `BNI`, `Mandiri`
  - `accountNumber` (`String`)
  - `accountHolder` (`String`)
  - `isActive` (`Boolean @default(true)`)
  - `createdAt` (`DateTime @default(now())`)
- **`Coupon`**:
  - `id` (`String @id @default(cuid())`)
  - `code` (`String @unique`) — Format: `KPN-YYMM-XXXX`
  - `promoCode` (`String @unique`) — Kode promo huruf kapital, misal `AURORA25` / `HEMAT50`
  - `type` (`CouponType`)
  - `value` (`Int`)
  - `scope` (`CouponScope @default(ALL)`)
  - `targetIds` (`Json`) — Array ID kelas atau paket jika scope spesifik
  - `minPurchase` (`Int @default(0)`)
  - `validFrom` (`DateTime`)
  - `validUntil` (`DateTime`)
  - `maxUsage` (`Int`)
  - `usedCount` (`Int @default(0)`)
  - `isActive` (`Boolean @default(true)`)
  - `createdAt` (`DateTime @default(now())`)
- **`Order`**:
  - `id` (`String @id @default(cuid())`)
  - `invoiceNumber` (`String @unique`) — Format: `INV-YYMM-XXXX`
  - `userId` (`String`) -> relasi `User`
  - `courseId` (`String?`) -> relasi `Course`
  - `packageId` (`String?`) -> relasi `BundlePackage`
  - `bankAccountId` (`String`) -> relasi `BankAccount`
  - `couponId` (`String?`) -> relasi `Coupon`
  - `subtotal` (`Int`), `productDiscount` (`Int @default(0)`), `couponDiscount` (`Int @default(0)`), `totalAmount` (`Int`)
  - `status` (`OrderStatus @default(PENDING_PAYMENT)`) — `REJECTED` bersifat final; siswa wajib membuat pesanan baru dan tidak dapat mengunggah ulang bukti
  - `paymentProofPath` (`String?`), `paymentProofName` (`String?`), `paymentProofSize` (`Int?`), `transferredAt` (`DateTime?`), `rejectionReason` (`String?`)
  - `expiresAt` (`DateTime`) — `createdAt + 24 jam`
  - `verifiedAt` (`DateTime?`), `verifiedById` (`String?`)
  - `timelineLogs` (`Json`), `createdAt`, `updatedAt`
  - Relasi tambahan: `orderCourses` (`OrderCourse[]`) menyimpan snapshot kelas yang dibeli untuk approve/refund yang konsisten
  - Indeks: `@@index([userId, createdAt])`, `@@index([status, expiresAt])`, `@@index([status, verifiedAt])`, `@@index([status, createdAt])`, `@@index([createdAt])`, `@@index([couponId])`, `@@index([paymentProofPath])`, `@@index([courseId])`, `@@index([packageId])`.
- **`OrderCourse`** (`@@map("order_course")`):
  - `orderId` + `courseId` (`@@id([orderId, courseId])`) -> relasi `Order` (`onDelete: Cascade`) dan `Course` (`onDelete: Restrict`)
  - `orderIndex` (`Int`), `titleSnapshot` (`String`), `priceSnapshot` (`Int`), `createdAt` (`DateTime`)
  - `@@index([courseId])`; menjadi snapshot resmi daftar kelas per pesanan, dengan fallback `courseId`/`package.packageCourses` untuk data lama
- **`RefundRequest`**:
  - `id` (`String @id @default(cuid())`)
  - `orderId` (`String @unique`) -> relasi `Order`
  - `reason` (`String @db.Text`)
  - `studentBankInfo` (`String`) — Bank & nomor rekening tujuan pengembalian dana
  - `progressAtRequest` (`Float`) — Persentase progres siswa saat mengajukan refund (`0` - `100`)
  - `recommendedPercent` (`Int`) — Rekomendasi sistem (`100`, `50`, atau `0`)
  - `approvedPercent` (`Int?`) — Persentase akhir yang ditetapkan admin
  - `refundedAmount` (`Int?`) — Nominal Rupiah yang dikembalikan
  - `status` (`RefundStatus @default(PENDING_REVIEW)`)
  - `adminNote` (`String? @db.Text`)
  - `processedAt` (`DateTime?`)
  - `processedById` (`String?`)
  - `createdAt` (`DateTime @default(now())`)

### 3.6 Progres Belajar, Kuis & Sertifikat
- **`Enrollment`**:
  - `id` (`String @id @default(cuid())`)
  - `userId` (`String`) -> relasi `User`
  - `courseId` (`String`) -> relasi `Course`
  - `orderId` (`String?`) -> relasi `Order`
  - `status` (`EnrollmentStatus @default(ACTIVE)`)
  - `progressPercent` (`Int @default(0)`)
  - `completedAt` (`DateTime?`)
  - `resetAt` (`DateTime?`) — Waktu reset progres saat re-enroll setelah `REVOKED`; menjadi batas bawah `QuizAttempt.createdAt` yang dihitung untuk eligibility sertifikat baru
  - `lastAccessedAt` (`DateTime?`)
  - `createdAt` (`DateTime @default(now())`)
  - `@@unique([userId, courseId])`
- **`MaterialProgress`**:
  - `id` (`String @id @default(cuid())`)
  - `enrollmentId` (`String`) -> relasi `Enrollment` (`onDelete: Cascade`)
  - `materialId` (`String`) -> relasi `Material` (`onDelete: Cascade`)
  - `isCompleted` (`Boolean @default(false)`)
  - `completedAt` (`DateTime?`)
  - `@@unique([enrollmentId, materialId])`
- **`QuizAttempt`**:
  - `id` (`String @id @default(cuid())`)
  - `userId` (`String`) -> relasi `User`
  - `materialId` (`String`) -> relasi `Material` (`onDelete: Cascade`)
  - `quizVersion` (`Int @default(1)`) — Versi bank soal saat attempt dibuat; eligibility hanya memakai attempt dengan versi yang sama dengan `Material.quizVersion`
  - `scorePercent` (`Int`)
  - `passed` (`Boolean`) — `true` jika `scorePercent >= 85`
  - `answers` (`Json`)
  - `createdAt` (`DateTime @default(now())`)
- **`QuizSession`** (Sesi pengerjaan kuis aktif, otoritatif di server):
  - `id` (`String @id @default(cuid())`)
  - `userId` (`String`) -> relasi `User` (`onDelete: Cascade`)
  - `materialId` (`String`) -> relasi `Material` (`onDelete: Cascade`)
  - `startedAt` (`DateTime @default(now())`)
  - `expiresAt` (`DateTime`) — `startedAt + (jumlahSoal * 5 menit)`
  - `quizVersion` (`Int @default(1)`) — Versi bank soal sesi
  - `questionOrder` (`Json`) — Urutan soal dan opsi teracak
  - `questionSnapshot` (`Json?`) — Snapshot teks soal, opsi teracak, kunci jawaban, dan pembahasan agar evaluasi tidak berubah saat admin mengedit bank soal
  - `activeKey` (`String? @unique`) — `${userId}:${materialId}` hanya selama `IN_PROGRESS`, menjamin satu sesi aktif per user+materi
  - `submittedAt` (`DateTime?`)
  - `status` (`QuizSessionStatus @default(IN_PROGRESS)`) — `IN_PROGRESS` | `SUBMITTED` | `EXPIRED`
  - Relasi: `user`, `material`; `@@index([userId, materialId, status])`, `@@index([status, expiresAt])`
- **`Certificate`**:
  - `id`, `certificateCode @unique`, `userId`, `courseId`, `pdfPath`, `imagePath?`, `mimeType?`, `issuedAt`
  - `revokedAt` (`DateTime?`) — diisi saat akses sertifikat dicabut (mis. refund `COMPLETED`); record dipertahankan sebagai riwayat
  - `activeKey` (`String? @unique`) — `${userId}:${courseId}` untuk sertifikat aktif; `null` setelah dicabut
  - `certificateTemplateId` (`String?`) — relasi opsional ke `CertificateTemplate` (`onDelete: SetNull`) untuk mencatat pemakaian template pada sertifikat historis
  - `templateSnapshot` (`Json?`) — snapshot template saat sertifikat diterbitkan (`id`, `name`, `bgImagePath`, `bgWidth`, `bgHeight`, `layoutConfig`)
  - `metadataSnapshot` (`Json?`) — snapshot metadata saat sertifikat diterbitkan (`studentName`, `courseTitle`, `certificateCode`, `issuedAt`)
  - `archiveHistory` (`Json?`) — array riwayat arsip saat `Regenerate` (metadata, template, path, mime, dan `issuedAt` sebelumnya); record dan file arsip lama tidak ditimpa
  - Relasi: `user`, `course`, `certificateTemplate?`; `@@index([userId, courseId])`, `@@index([courseId])`, `@@index([certificateTemplateId])`, `@@index([pdfPath])`, `@@index([imagePath])`, `@@index([issuedAt])`
  - Beberapa record riwayat diperbolehkan untuk user+course yang sama, dengan satu aktif (`activeKey`)
  - `pdfPath` berisi path PNG yang sama dengan `imagePath` untuk sertifikat baru; file hasil regenerasi memakai path berversi `certificates/{safeCode}-v{n}.png`, sedangkan record lama tetap dapat berupa PDF dan diunduh/dipratinjau sebagai berkas aslinya. Renderer PDF legacy sudah dihapus; alur aktif hanya merender PNG.
- **`CertificateTemplate`** (tabel baru, additive):
  - `id` (`String @id @default(cuid())`)
  - `name` (`String`)
  - `bgImagePath` (`String`) — Relatif di `storage/templates/...`
  - `bgWidth` (`Int`), `bgHeight` (`Int`) — Dimensi asli gambar background (maks 4096 × 4096 px)
  - `layoutConfig` (`Json`) — `{ version: 1, fields: { name, course, code, date } }` berisi `visible`, `xPercent`, `yPercent` (0–100), `maxWidthPercent`, `fontSizePx` relatif terhadap `bgWidth`, `fontFamily` (`Playfair Display` | `Plus Jakarta Sans` | `Tinos` | `Lora` | `Great Vibes` | `JetBrains Mono`), `fontWeight`, `color`, `align` (`left` | `center` | `right`)
  - `isDefault` (`Boolean @default(false)`)
  - `createdAt` (`DateTime @default(now())`), `updatedAt` (`DateTime @updatedAt`)
  - `courses` (`Course[]`) — Relasi one-to-many: satu template dapat dipakai lintas kelas, dan setiap kelas hanya memiliki satu `Course.certificateTemplateId` nullable. Saat relasi berubah, `hasCertificateTemplate` disinkronkan dengan `Boolean(certificateTemplateId)` dalam transaksi yang sama.
  - `certificates` (`Certificate[]`) — Relasi riwayat pemakaian template oleh sertifikat; penghapusan template ditolak `409` bila masih dipakai kelas `PUBLISHED` atau direferensikan sertifikat historis (`certificateTemplateId`).

### 3.7 Forum Tanya-Jawab, Notifikasi, Kontak Admin, Audit Log & Email
- **`ForumThread`**:
  - `id` (`String @id @default(cuid())`)
  - `courseId` (`String`) -> relasi `Course` (`onDelete: Cascade`)
  - `materialId` (`String`) -> relasi `Material` (`onDelete: Cascade`)
  - `userId` (`String`) -> relasi `User`
  - `content` (`String @db.Text`)
  - `likesCount` (`Int @default(0)`)
  - `isAnsweredByAdmin` (`Boolean @default(false)`)
  - `createdAt` (`DateTime @default(now())`)
- **`ForumReply`**:
  - `id` (`String @id @default(cuid())`)
  - `threadId` (`String`) -> relasi `ForumThread` (`onDelete: Cascade`)
  - `userId` (`String`) -> relasi `User`
  - `isAdminReply` (`Boolean @default(false)`)
  - `content` (`String @db.Text`)
  - `createdAt` (`DateTime @default(now())`)
- **`ForumLike`**:
  - `threadId` (`String`) -> relasi `ForumThread` (`onDelete: Cascade`)
  - `userId` (`String`) -> relasi `User`
  - `@@id([threadId, userId])`
- **`Notification`**:
  - `id` (`String @id @default(cuid())`)
  - `userId` (`String`) -> relasi `User` (`onDelete: Cascade`)
  - `title` (`String`)
  - `message` (`String`)
  - `link` (`String?`)
  - `isRead` (`Boolean @default(false)`)
  - `createdAt` (`DateTime @default(now())`)
- **`SupportMessage`** (`@@map("support_message")`):
  - `id` (`String @id @default(cuid())`)
  - `userId` (`String?`) -> relasi `User` (`onDelete: SetNull`); `null` berarti pengirim tamu (badge `Tamu`), terisi berarti siswa terautentikasi (badge `Siswa`)
  - `senderName` (`String`)
  - `senderEmail` (`String`)
  - `category` (`String`) — `Pembayaran` | `Akses kelas` | `Login` | `Refund` | `Teknis` | `Lainnya`
  - `message` (`String @db.Text`)
  - `isResolved` (`Boolean @default(false)`) — Status penanganan admin di inbox `/admin/pesan` (`false` = Belum selesai, `true` = Sudah selesai)
  - `createdAt` (`DateTime @default(now())`)
  - `@@index([isResolved, createdAt])`
- **`AuditLog`**:
  - `id` (`String @id @default(cuid())`)
  - `actorId` (`String`) -> relasi `User`
  - `action` (`String`) — Contoh: `Menyetujui pesanan`, `Menambah kelas`, `Menonaktifkan siswa`
  - `target` (`String`) — Contoh: `INV-2601-0001`, `Kelas Golang`
  - `detail` (`String`)
  - `createdAt` (`DateTime @default(now())`)
  - Indeks: `@@index([actorId, createdAt])`, `@@index([action, createdAt])`, `@@index([createdAt])`
- **`EmailLog`** (`@@map("email_log")`):
  - `id` (`String @id @default(cuid())`)
  - `template` (`String`) — Template transaksional `order_created` | `access_granted` | `certificate_issued` | `password_reset` | `email_verification`, serta email operasional admin/refund (`admin_invitation`, `admin_account_updated`, `refund_processed`, `admin_notification`)
  - `recipient` (`String`)
  - `status` (`EmailStatus @default(PENDING)`)
  - `errorMessage` (`String?`)
  - `createdAt` (`DateTime @default(now())`)
  - Indeks: `@@index([status, createdAt])`, `@@index([createdAt])`

### 3.8 Media Artikel (Editor Artikel ala Notion)
- **`ArticleMedia`** (`@@map("article_media")`):
  - `id` (`String @id @default(cuid())`)
  - `path` (`String @unique`) — Path relatif file media di `storage/articles/`, `storage/videos/`, atau `storage/slides/`
  - `kind` (`ArticleMediaKind`) — `IMAGE` | `VIDEO` | `SLIDE`
  - `materialId` (`String?`) -> relasi `Material` (`onDelete: Cascade`); `null` menandai media sementara/orphan yang belum terikat ke materi
  - `uploadedById` (`String?`) -> relasi `User` (`onDelete: SetNull`)
  - `createdAt` (`DateTime @default(now())`)
  - `updatedAt` (`DateTime @updatedAt`)
  - Indeks: `@@index([materialId])`, `@@index([materialId, kind])`, `@@index([uploadedById])`, `@@index([createdAt])`
  - Relasi: `material` (`Material?`), `uploadedBy` (`User?`); `User.articleMedia` dan `Material.articleMedia` adalah sisi balik relasinya.

---

## 4. State Machine & Aturan Transaksi

### 4.1 Siklus Hidup Pesanan (`Order`)
1. **Checkout dibuat:** `status = PENDING_PAYMENT`, `expiresAt = now + 24 jam`.
2. **Kedaluwarsa otomatis:** Worker `node-cron` memeriksa pesanan `PENDING_PAYMENT` dengan `expiresAt < now` setiap 5 menit dan mengubahnya menjadi `EXPIRED`.
3. **Unggah bukti transfer:** Siswa mengunggah bukti bayar -> `status = PENDING_VERIFICATION`.
4. **Verifikasi Admin:**
   - **Disetujui (`APPROVED`):** Dalam 1 transaksi database, mengunci order dan user, memvalidasi ulang konflik/kepemilikan (tanpa order saat ini), mengaktifkan `Enrollment` untuk kelas satuan atau seluruh kelas paket berdasarkan snapshot `OrderCourse`, menambah `Coupon.usedCount` dengan cek kuota, mengirim notifikasi + email `access_granted`, dan mencatat `AuditLog`.
   - **Ditolak (`REJECTED`):** Menyimpan `rejectionReason`, memberi notifikasi, dan status bersifat final; siswa tidak dapat mengunggah ulang bukti dan harus membuat pesanan baru.

### 4.2 Siklus Hidup Refund (`RefundRequest`)
1. **Syarat Pengajuan:** Pesanan berstatus `APPROVED`, waktu saat ini <= 24 jam sejak `Order.verifiedAt`, dan belum ada `RefundRequest` sebelumnya.
2. **Perhitungan Rekomendasi Otomatis:**
   - Sistem menghitung rata-rata `progressPercent` dari `Enrollment` milik siswa pada seluruh course snapshot pesanan (`OrderCourse`, fallback data lama):
     - `progress == 0%` -> `recommendedPercent = 100`
     - `0% < progress <= 20%` -> `recommendedPercent = 50`
     - `progress > 20%` -> `recommendedPercent = 0`
3. **Keputusan Admin:**
   - Admin memasukkan `approvedPercent` (`0`–`100`), sistem menghitung `refundedAmount = Math.round(Order.totalAmount * approvedPercent / 100)`.
   - Jika disetujui hingga selesai (`COMPLETED`): `Order.status = REFUNDED`, `Enrollment` terkait `orderId`/snapshot dicabut menjadi `REVOKED`, `Certificate` pada course yang dicabut ditandai `revokedAt` + `activeKey = null` (record dipertahankan), dan `Coupon.usedCount` dikembalikan atomik dengan pagar `GREATEST(usedCount - 1, 0)`.

### 4.3 Sequential Learning, Kuis & Sertifikat
1. **Penguncian Berurutan:** Urutan seluruh materi dalam satu `Course` diratakan berdasarkan `(Chapter.order ASC, Material.order ASC)`. Materi pada indeks `i` hanya dapat diakses jika `i === 0` atau materi pada indeks `i - 1` sudah memiliki `MaterialProgress.isCompleted = true`.
2. **Evaluasi Kuis Berbasis Sesi (`QuizSession`):**
   - Saat siswa menekan `Mulai kuis` (`POST /api/learning/quiz/[materialId]/start`), server membuat `QuizSession` dengan `status = IN_PROGRESS`, `activeKey = ${userId}:${materialId}`, `quizVersion` mengikuti `Material.quizVersion`, `expiresAt = startedAt + (jumlahSoal × 5 menit)`, `questionOrder` berisi urutan soal/opsi teracak, dan `questionSnapshot` berisi teks soal+opsi+kunci+pembahasan. Jika masih ada sesi aktif yang belum melewati masa tenggang dan versinya sama, sesi yang sama dikembalikan; membuat sesi baru meng-expire sesi lama. Edit soal admin melakukan diff/upsert berdasarkan `id` (bukan hapus-buat ulang), menaikkan `Material.quizVersion`, dan men-expire sesi aktif lama.
   - Jawaban diterima selama sesi aktif, dengan masa tenggang kirim 10 detik setelah `expiresAt`; setelah melewati masa tenggang jawaban diabaikan dan sesi dicatat `EXPIRED`. Evaluasi memakai snapshot sesi; `GET` kuis bersifat read-only (tidak membuat attempt/progres/sertifikat). Setiap submit mencatat `QuizAttempt` (`quizVersion` sesi) dan progres materi dalam transaksi yang sama. Kuis lulus jika `scorePercent >= 85`, review/pembahasan hanya dikembalikan untuk percobaan lulus, dan `correctIndex`/`explanation` tidak pernah dikirim di payload sesi.
3. **Penerbitan Sertifikat:**
   - Sertifikat hanya boleh diterbitkan atau diklaim jika seluruh materi selesai (`progressPercent == 100`) dan skor terbaik (`MAX(QuizAttempt.scorePercent)`) setiap materi `QUIZ` pada kelas tersebut minimal 85%. Kelas tanpa kuis tidak memerlukan syarat skor kuis. Validasi ini ditegakkan di server pada alur penerbitan/klaim sertifikat.
   - Setelah syarat terpenuhi, sistem menghasilkan nomor urut `{certPrefix}-XXXX`, merender gambar PNG menggunakan Playwright/Chromium pada viewport `bgWidth × bgHeight` dari `CertificateTemplate` kelas (background `storage/templates/...` + overlays teks `layoutConfig`), atau fallback desain default `1123 × 794` bila kelas belum punya template kustom. Render PNG dan I/O file dijalankan di luar transaksi lock enrollment; transaksi pendek dipakai untuk cek eligibility + generate kode dan untuk insert `Certificate` (`imagePath`, `mimeType = image/png`, `pdfPath` path PNG yang sama, `activeKey = ${userId}:${courseId}`). File PDF lama tetap dipertahankan dan dapat diunduh.
   - Perubahan template/penugasan kelas tidak menimpa sertifikat yang sudah terbit; hanya aksi admin `Regenerate` (per sertifikat atau massal) yang merender ulang record menjadi PNG dengan template terbaru kelas.

### 4.4 Inbox Pesan Kontak (`SupportMessage`)
1. **Pembuatan:** `POST /api/public/contact` memvalidasi kategori `CONTACT_CATEGORIES`, panjang pesan, dan rate limit per IP; menyimpan `SupportMessage` dengan `userId = null` untuk tamu atau ID siswa jika sesi aktif. `isResolved` awalnya `false`.
2. **Tindak Lanjut Admin:** Admin dapat melihat daftar dengan filter pencarian/kategori/status (`GET /api/admin/support-messages`), lalu mengubah `isResolved` melalui `PATCH /api/admin/support-messages/[id]` (`true` = Selesai, `false` = Buka kembali). Setiap perubahan dan penghapusan menulis `AuditLog`.
3. **Penghapusan:** Hanya `SUPER_ADMIN` yang dapat memanggil `DELETE /api/admin/support-messages/[id]`, dengan konfirmasi di UI.

### 4.5 Pencegahan Pesanan Ganda Lintas Kelas & Paket
- Pengecekan `findOrderConflict` (`src/lib/order-conflicts.ts`) dijalankan di dalam transaksi `POST /api/orders` setelah baris `User` dikunci dengan `SELECT ... FOR UPDATE`, serta dipakai oleh halaman `/kelas/[slug]`, `/paket/[slug]`, dan `/checkout`.
- Cakupan irisan: target kelas satuan memakai `[courseId]`; target paket memakai seluruh `PackageCourse.courseId` milik paket. `Order` dicek melalui `Order.courseId` atau `Order.package.packageCourses`.
- Pemesanan diblokir bila ditemukan:
  - `Enrollment` berstatus `ACTIVE` pada salah satu kelas target; atau
  - `Order` berstatus `PENDING_PAYMENT` dengan `expiresAt > now` atau `PENDING_VERIFICATION` yang beririsan kelas dengan target.
- Pelanggaran mengembalikan HTTP `409 Conflict` dengan kode `PRODUCT_ALREADY_OWNED`, `PENDING_ORDER_EXISTS`, `ORDER_CONFLICT`, atau `PRODUCT_OWNED_CONFLICT` beserta `redirectUrl`/`continueHref`.
- Status pesanan di luar dua status aktif tersebut—termasuk `CANCELLED`, `REJECTED`, `EXPIRED`, dan `REFUNDED`—tidak memblokir; akses hasil pesanan `APPROVED` tetap dicek melalui `Enrollment.ACTIVE`. `REJECTED` adalah status final: tidak dapat diunggah ulang dan tidak memblokir pembuatan pesanan baru.

### 4.6 Retensi Log & Scheduler (`node-cron`)
- `AuditLog` dan `EmailLog` disimpan maksimal 90 hari, lalu dihapus bertahap per batch 1000 baris (maksimal 20 batch per run). Setiap batch berjalan dalam transaksi dengan `pg_try_advisory_xact_lock` (key `728392` untuk `AuditLog`, `728394` untuk `EmailLog`, `728391` untuk kedaluwarsa pesanan, `728393` untuk media artikel) dan `FOR UPDATE SKIP LOCKED`.
- Jadwal WIB: kedaluwarsa pesanan setiap 5 menit; retensi `AuditLog` pukul 02.00; retensi `EmailLog` pukul 02.15; pembersihan `ArticleMedia` orphan >24 jam pukul 02.30. Kegagalan job dicatat dengan nama job dan durasi tanpa mematikan server; registrasi scheduler rollback jika salah satu tugas gagal dibuat.
- Penghapusan hanya menyentuh baris dengan `createdAt` lebih lama dari cutoff; data bisnis pengguna, pesanan, pembayaran, dan sertifikat tidak disentuh retensi ini.