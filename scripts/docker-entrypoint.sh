#!/usr/bin/env bash
set -euo pipefail

STORAGE_ROOT="${STORAGE_ROOT:-/app/storage}"
RUNTIME_STORAGE_DIRS=(
  articles
  avatars
  certificates
  proofs
  slides
  templates
  videos
)

for dir in "${RUNTIME_STORAGE_DIRS[@]}"; do
  target="${STORAGE_ROOT}/${dir}"
  if ! mkdir -p "$target"; then
    echo "[entrypoint] Gagal membuat direktori storage: ${target}" >&2
    exit 1
  fi
  if [[ ! -w "$target" || ! -x "$target" ]]; then
    echo "[entrypoint] Direktori storage tidak dapat ditulis oleh user container: ${target}" >&2
    echo "[entrypoint] Di host Linux jalankan: sudo chown -R 1000:1000 storage" >&2
    exit 1
  fi
done

wait_for_database() {
  node <<'NODE'
const { Client } = require("pg");

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("[entrypoint] DATABASE_URL wajib diisi.");
  process.exit(1);
}

const timeoutSeconds = Number(process.env.DB_WAIT_TIMEOUT_SECONDS || "60");
const deadline = Date.now() + timeoutSeconds * 1000;
let lastCode = "UNKNOWN";

async function tryConnect() {
  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 3000,
  });
  try {
    await client.connect();
    await client.query("SELECT 1");
    await client.end();
    return true;
  } catch (error) {
    lastCode = error && error.code ? error.code : "UNKNOWN";
    try {
      await client.end();
    } catch {
      // Abaikan error saat menutup koneksi yang gagal.
    }
    return false;
  }
}

(async () => {
  let attempt = 0;
  while (Date.now() < deadline) {
    attempt += 1;
    if (await tryConnect()) {
      console.log("[entrypoint] Koneksi PostgreSQL siap.");
      process.exit(0);
    }
    console.log(
      `[entrypoint] Menunggu PostgreSQL siap... (percobaan ${attempt})`,
    );
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  console.error(
    `[entrypoint] Gagal terhubung ke PostgreSQL setelah ${timeoutSeconds} detik (${lastCode}).`,
  );
  process.exit(1);
})();
NODE
}

wait_for_database

if [[ "${AUTO_DB_PUSH:-false}" == "true" ]]; then
  echo "[entrypoint] Menjalankan prisma db push..."
  if ! npx prisma db push; then
    echo "[entrypoint] Gagal menjalankan prisma db push. Periksa koneksi database dan schema." >&2
    exit 1
  fi
fi

if [[ "${AUTO_SEED:-false}" == "true" ]]; then
  echo "[entrypoint] Menjalankan seed akun admin awal (mode kosongan, tanpa kelas/aset demo)..."
  if ! SEED_IF_EMPTY="${AUTO_SEED_IF_EMPTY:-true}" npx tsx prisma/seed.ts; then
    echo "[entrypoint] Gagal menjalankan seed akun admin awal." >&2
    exit 1
  fi
fi

exec "$@"
