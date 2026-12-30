# Panduan Deployment Produksi

Panduan ini untuk menjalankan Programmer Zaman Purba LMS di VPS Linux dengan Docker Compose produksi, reverse proxy HTTPS, backup harian, dan rotasi secret.

## 1. Prasyarat VPS

- Ubuntu 22.04/24.04 LTS atau Debian 12, minimal 2 vCPU, 4 GB RAM, dan 40 GB disk.
- Docker Engine dan Docker Compose plugin terpasang.
- Domain mengarah ke IP publik VPS (record A/AAAA).
- Port publik yang dibuka: `80` dan `443` saja. Port `5432` PostgreSQL tidak boleh diekspos ke publik.

## 2. Menyiapkan Aplikasi

```bash
git clone https://github.com/salimrama/programmer-zaman-purba-lms.git /opt/programmer-zaman-purba
cd /opt/programmer-zaman-purba

cp .env.example .env
nano .env
chmod 600 .env
```

Konfigurasi produksi minimal di `.env`:

```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=<password-db-kuat-dan-acak>
POSTGRES_DB=programmer_zaman_purba
DATABASE_URL="postgresql://postgres:<password-db-kuat-dan-acak>@db:5432/programmer_zaman_purba?schema=public"
BETTER_AUTH_SECRET="<secret-acak-minimal-32-karakter>"
BETTER_AUTH_URL="https://domain-anda.id"
STORAGE_ROOT="/app/storage"
SEED_DEMO="false"
ADMIN_DEFAULT_NAME="Admin Utama"
ADMIN_DEFAULT_EMAIL="admin@domain-anda.id"
ADMIN_DEFAULT_PASSWORD="<password-admin-awal-yang-kuat>"
SMTP_HOST="smtp.provider-anda.id"
SMTP_PORT="587"
SMTP_USER="smtp-user"
SMTP_PASS="smtp-password"
SMTP_FROM="no-reply@domain-anda.id"
CERT_SIGNER_NAME="Nama Penanda Tangan"
CERT_SIGNER_TITLE="Founder, Programmer Zaman Purba"
CHROMIUM_EXECUTABLE_PATH="/usr/bin/chromium"
CERTIFICATE_RENDER_MAX_CONCURRENCY="1"
```

`CERTIFICATE_RENDER_MAX_CONCURRENCY` opsional (default `1`, nilai valid `1` sampai `4`) untuk membatasi render Chromium sertifikat bersamaan. Antrean per proses menolak request berlebih dengan `503` + `Retry-After` alih-alih membuka browser tanpa batas.

`docker-compose.prod.yml` tidak menjalankan service `mailpit`; `SMTP_HOST` produksi wajib mengarah ke server SMTP eksternal (jangan memakai nilai pengembangan `mailpit`). Generate secret acak:

```bash
openssl rand -base64 48
```

Nilai `<...>` di atas hanya contoh dan wajib diganti. `.env.example` berisi nilai default pengembangan lokal yang siap pakai (ditandai `DEV_ONLY_...`) agar lokal zero-edit, tetapi nilai tersebut **tidak boleh** dipakai di produksi; ganti `BETTER_AUTH_SECRET`, `ADMIN_DEFAULT_PASSWORD`, dan `POSTGRES_PASSWORD` dengan nilai acak/kuat. Server Next.js tetap dapat menyala dengan `/api/health` mengembalikan `200`, tetapi halaman dan endpoint auth akan gagal jika `BETTER_AUTH_SECRET` kosong/placeholder/kurang dari 32 karakter atau `BETTER_AUTH_URL` non-local tidak memakai `https://`. Cookie autentikasi otomatis memakai flag `Secure` saat URL HTTPS (atau produksi non-local), sedangkan `http://localhost:3000` tetap didukung untuk pengembangan. Seed produksi (`NODE_ENV=production` dan `ALLOW_INSECURE_DEV_DEFAULTS=false`) menolak `BETTER_AUTH_SECRET` default, `ADMIN_DEFAULT_PASSWORD` placeholder/default/kurang dari 12 karakter, serta `POSTGRES_PASSWORD` yang masih memakai nilai default `.env.example`. `POSTGRES_PASSWORD` tidak divalidasi oleh container `db` maupun Docker Compose sehingga wajib diganti sebelum database pertama kali diinisialisasi.

Pastikan folder `storage/` berisi subfolder `articles`, `avatars`, `certificates`, `proofs`, `slides`, `templates`, `videos` dan dapat ditulis user container `uid=1000(node)` (contoh: `sudo chown -R 1000:1000 storage`). Branch `main` tidak lagi menyertakan template/aset bawaan seperti `prisma/seed-assets/` maupun `storage/templates/certificate-base.pdf`; gambar background template sertifikat dibuat/diunggah admin melalui `/admin/sertifikat` ke `storage/templates/`, sedangkan font offline untuk render PNG sertifikat berada di `assets/fonts/` dan disalin ke image Docker. Image `runner` sudah memasang Chromium/Playwright (`CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`) serta LibreOffice headless untuk konversi `.ppt`/`.pptx`; tidak perlu memasang keduanya di host.

## 3. Build dan Jalankan Produksi

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

Inisialisasi database dan akun awal (jalankan juga `prisma db push` setelah update skema, setelah backup):

```bash
docker compose -f docker-compose.prod.yml exec app npx prisma db push
docker compose -f docker-compose.prod.yml exec app npx tsx prisma/seed.ts
```

Catatan keamanan seed: `docker-compose.prod.yml` selalu meng-override `SEED_DEMO` menjadi `false`. Pada branch `main`, seed hanya membuat 1 akun `SUPER_ADMIN` awal dari `ADMIN_DEFAULT_NAME`/`ADMIN_DEFAULT_EMAIL`/`ADMIN_DEFAULT_PASSWORD`; tidak ada siswa demo, kelas, paket, rekening dummy, sertifikat, maupun template sertifikat bawaan yang dibuat. Seeding produksi (`NODE_ENV=production` dan `ALLOW_INSECURE_DEV_DEFAULTS=false`) menolak `BETTER_AUTH_SECRET` default, `ADMIN_DEFAULT_PASSWORD` (minimal 12 karakter, memuat huruf dan angka, serta bukan placeholder/default), dan `POSTGRES_PASSWORD` yang masih memakai nilai default `.env.example`. Data contoh 5 kelas, siswa demo `siswa.demo@example.com`, rekening dummy, dan aset demo hanya tersimpan di branch `demo/with-sample-courses` dan tidak boleh dipakai di server produksi. Jangan pernah mengaktifkan `SEED_DEMO=true` di server produksi.

Catatan verifikasi email: pendaftaran siswa baru dan akun lama dengan `emailVerified = false` wajib memasukkan kode OTP 6 digit dari email (`email_verification_otp`, subjek `Kode verifikasi akun Programmer Zaman Purba`) melalui halaman `/verifikasi-email` sebelum dapat masuk. Kode OTP berlaku 10 menit dengan maksimal 5 percobaan; halaman verifikasi menyediakan tombol `Kirim ulang kode OTP` dengan jeda 60 detik, sedangkan halaman masuk menyediakan tombol `Verifikasi dengan kode OTP` untuk meminta kode baru. Pendaftaran dengan email yang sudah terdaftar mengembalikan `409` dengan pesan `Alamat email sudah digunakan. Silakan masuk atau gunakan email lain.` Pastikan `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, dan `SMTP_FROM` produksi sudah benar serta email uji dapat diterima sebelum go-live; akun admin hasil seed dan akun yang dibuat manual oleh admin sudah ditandai terverifikasi. Tabel `Verification` yang sudah ada dipakai untuk menyimpan kode OTP sehingga tidak ada perubahan skema tambahan.

### Indeks GIN `pg_trgm` Opsional (SQL Manual)

`prisma db push` hanya membuat indeks B-tree yang didefinisikan di `prisma/schema.prisma`. Untuk mempercepat pencarian `contains`/`ILIKE` pada kolom teks besar, ekstensi `pg_trgm` dan indeks GIN dapat dibuat manual setelah backup dan setelah `prisma db push`:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "user_name_trgm_idx"
  ON "user" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "user_email_trgm_idx"
  ON "user" USING gin ("email" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "course_title_trgm_idx"
  ON "course" USING gin ("title" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "course_code_trgm_idx"
  ON "course" USING gin ("code" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "order_invoice_trgm_idx"
  ON "order" USING gin ("invoiceNumber" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "certificate_code_trgm_idx"
  ON "certificate" USING gin ("certificateCode" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "audit_log_target_trgm_idx"
  ON "audit_log" USING gin ("target" gin_trgm_ops);
```

Jalankan dengan user database yang berwenang membuat ekstensi (misalnya `docker compose -f docker-compose.prod.yml exec db psql -U postgres -d programmer_zaman_purba`). Indeks manual ini tidak ditulis di schema Prisma; bila `prisma db push` berikutnya menghapus objek yang tidak dikenal, jalankan ulang SQL tersebut atau kelola melalui migrasi SQL terpisah. Uji performa dengan `EXPLAIN ANALYZE` sebelum mengandalkannya.

### Retensi Log Terjadwal

Scheduler `node-cron` berjalan di proses aplikasi: `AuditLog` dan `EmailLog` berusia lebih dari 90 hari dihapus pukul 02.00 dan 02.15 WIB dalam batch 1000 baris (maksimal 20 batch per run) dengan advisory lock PostgreSQL. Kegagalan job hanya dicatat ke log tanpa mematikan server. Pantau log `[cron] job=...` setelah deployment dan pastikan koneksi database tersedia pada jam tersebut.

Image Docker produksi memakai build multi-stage yang hanya menyalin dependency produksi, source aplikasi (`src`) termasuk Prisma Client, dan `seed-tools`. `docker compose exec app npx tsx prisma/seed.ts` serta helper E2E `tsx` di dalam container tetap tersedia. Rotasi log `json-file` (`10m`, 3 file) sudah aktif di compose pengembangan dan produksi.

Cek kesehatan aplikasi:

```bash
curl -fsS http://127.0.0.1:3000/api/health
docker compose -f docker-compose.prod.yml logs app --tail=100
```

Endpoint `/api/health` mengembalikan HTTP `200` dengan JSON `{"status":"ok","database":"ok"}` saat aplikasi dan database sehat, atau HTTP `503` dengan `{"status":"error","database":"unavailable"}` bila koneksi database gagal (respons selalu `Cache-Control: no-store`). Healthcheck Docker pada `docker-compose.yml` dan `docker-compose.prod.yml` memanggil endpoint ini dan menganggap container sehat hanya saat status `200`. Service `app` hanya bind ke `127.0.0.1:3000`; trafik publik masuk melalui reverse proxy HTTPS.

## 4. Reverse Proxy HTTPS

### Opsi Caddy (disarankan, TLS otomatis)

`/etc/caddy/Caddyfile`:

```caddy
domain-anda.id {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Real-IP {remote_host}
        header_up X-Forwarded-For {remote_host}
        header_up X-Forwarded-Proto {scheme}
    }
    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
    }
}
```

```bash
sudo systemctl reload caddy
```

### Opsi Nginx + Certbot

`/etc/nginx/sites-available/programmer-zaman-purba`:

```nginx
server {
    listen 80;
    server_name domain-anda.id;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name domain-anda.id;

    ssl_certificate /etc/letsencrypt/live/domain-anda.id/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/domain-anda.id/privkey.pem;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()" always;

    client_max_body_size 32k;

    location /api/orders/ {
        client_max_body_size 3m;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/profile/avatar {
        client_max_body_size 3m;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/admin/ {
        client_max_body_size 500m;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/programmer-zaman-purba /etc/nginx/sites-enabled/
sudo nginx -t
sudo certbot --nginx -d domain-anda.id
sudo systemctl reload nginx
```

Batas `client_max_body_size 32k` di level server berlaku untuk request JSON/form biasa. Unggahan bukti transfer (`/api/orders/.../proof`) dan avatar (`/api/profile/avatar`, maks. 2 MB) memakai batas 3 MB, sedangkan unggahan media panel admin di bawah `/api/admin/` memakai batas 500 MB.

Pastikan `BETTER_AUTH_URL` memakai `https://domain-anda.id` tanpa trailing slash. Reverse proxy wajib menimpa header `X-Real-IP` dan `X-Forwarded-For` dengan alamat klien asli (contoh Caddy dan Nginx di atas sudah melakukannya). Rate limit aplikasi membaca entri valid terakhir dari `X-Forwarded-For` dan mengabaikan `X-Real-IP` kecuali `TRUST_X_REAL_IP=true`; jangan meneruskan header kiriman klien tanpa ditimpa proxy.

## 5. Backup Harian dan Restore

Script backup membuat dump `pg_dump` dan arsip `storage/` ber-timestamp di folder `backups/`:

```bash
./scripts/backup.sh backup
```

Jadwalkan cron harian pukul 02.30 WIB:

```bash
sudo crontab -e
```

```cron
30 2 * * * cd /opt/programmer-zaman-purba && BACKUP_DIR=/var/backups/programmer-zaman-purba ./scripts/backup.sh backup >> /var/log/pzp-backup.log 2>&1
```

Script memakai `umask 077`, memilih `docker-compose.prod.yml` secara default bila tersedia (override dengan `COMPOSE_FILE` atau `USE_DEV_COMPOSE=true`), membuat arsip ber-timestamp, dan wajib menulis checksum SHA-256 ke file `.sha256` (gagal bila `sha256sum` tidak tersedia). Pastikan file backup beserta `.sha256` disalin ke penyimpanan off-site terenkripsi dan retensi lama dibersihkan berkala.

Simpan salinan off-site (S3/Backblaze/VPS lain) secara terenkripsi, dan uji restore berkala di lingkungan staging.

Restore membutuhkan konfirmasi eksplisit:

```bash
BACKUP_DIR=/var/backups/programmer-zaman-purba ./scripts/backup.sh restore 20261217-023000 --yes
```

Lakukan restore dalam maintenance window: hentikan trafik publik/tulis aplikasi terlebih dahulu, lalu jalankan restore dan cek log. Script menolak timestamp di luar pola `YYYYMMDD-HHMMSS`, mewajibkan verifikasi checksum `.sha256` sebelum restore, memvalidasi arsip `storage/` agar tidak memuat path absolut, komponen `..`, symlink/hardlink, atau tipe berkas khusus, lalu mengekstrak `storage` ke direktori staging sebelum menukarnya secara aman. Jika container `app` sedang berjalan saat restore, script otomatis me-restart `app` setelah database dan `storage/` dipulihkan lalu menunggu hingga `app` sehat agar bind mount `storage/` membaca inode direktori baru; jika `app` tidak sedang berjalan, script mencetak pengingat untuk menyalakannya dengan `up -d`. Sebagai langkah jaga-jaga manual, jalankan `docker compose -f docker-compose.prod.yml restart app` (atau `docker compose -f docker-compose.prod.yml up -d --no-build --force-recreate app`) lalu cek `/api/health`.

## 6. Rotasi Secret

Lakukan rotasi minimal setiap 90 hari atau segera setelah ada indikasi kebocoran:

1. **BETTER_AUTH_SECRET**: generate nilai baru dengan `openssl rand -base64 48`, perbarui `.env`, lalu `docker compose -f docker-compose.prod.yml up -d --force-recreate app`. Semua sesi lama otomatis tidak valid; minta pengguna login ulang.
2. **Password database**: buat user/password baru di PostgreSQL, update `POSTGRES_PASSWORD` dan `DATABASE_URL`, lalu recreate `db` dan `app` dengan prosedur maintenance window. Jangan pernah menghapus volume data tanpa backup terverifikasi.
3. **Password admin**: login sebagai `SUPER_ADMIN`, ganti password melalui `/admin/pengaturan`, lalu perbarui `ADMIN_DEFAULT_PASSWORD` di `.env` atau hapus variabel default bila seeding sudah selesai. Aktifkan 2FA TOTP untuk semua admin.
4. **SMTP**: rotasi kredensial di penyedia email, perbarui `SMTP_USER`/`SMTP_PASS` di `.env`, lalu recreate service `app`.
5. **File `.env`**: jaga permission `600`, jangan pernah commit ke Git, dan batasi akses SSH ke VPS.

## 7. Checklist Go-Live

- [ ] Domain dan DNS sudah mengarah ke VPS.
- [ ] Sertifikat HTTPS aktif dan redirect HTTP ke HTTPS berjalan.
- [ ] `.env` produksi berisi secret acak minimal 32 karakter dan tidak ikut Git.
- [ ] `BETTER_AUTH_URL` memakai `https://` tanpa trailing slash dan `SEED_DEMO=false`.
- [ ] SMTP produksi (`SMTP_HOST`/`SMTP_PORT`/kredensial/`SMTP_FROM`) teruji menerima email kode OTP verifikasi dan tautan reset kata sandi.
- [ ] `POSTGRES_PASSWORD` bukan nilai default `.env.example` maupun default `postgres`, dan sudah diganti sebelum DB pertama kali diinisialisasi.
- [ ] `ADMIN_DEFAULT_PASSWORD` bukan placeholder/default dan minimal 12 karakter dengan huruf serta angka.
- [ ] Port `5432` dan `1025`/`8025` tidak terbuka ke publik.
- [ ] `docker compose -f docker-compose.prod.yml ps` menunjukkan `app` dan `db` sehat.
- [ ] `prisma db push` dan `prisma seed` sudah dijalankan; password admin awal sudah diganti.
- [ ] Indeks GIN `pg_trgm` opsional (bila dipakai) sudah dibuat ulang setelah `prisma db push` terakhir.
- [ ] `storage/` dan seluruh subfoldernya dapat ditulis `uid=1000(node)` serta `assets/fonts/` tersedia di image (font lokal sertifikat PNG).
- [ ] SMTP produksi teruji (email order_created, access_granted, certificate_issued masuk).
- [ ] Backup manual pertama berhasil dan file arsip tersimpan di lokasi aman.
- [ ] Cron backup harian, rotasi log container (`json-file` 10 MB × 3), dan monitoring log sudah aktif.
- [ ] Job retensi `AuditLog`/`EmailLog` 02.00/02.15 WIB terlihat di log `[cron]` tanpa error.
- [ ] Smoke test halaman publik, login admin, proteksi rute siswa/admin, upload bukti, konversi slide PPTX/PDF, render/unduh sertifikat PNG, dan unduh file privat lulus.
- [ ] Log aplikasi bersih dari error berulang dan secret tidak tercetak di log.
- [ ] 2FA aktif untuk akun admin utama dan daftar admin sudah diperiksa.
- [ ] Prosedur restore sudah pernah diuji di staging.
