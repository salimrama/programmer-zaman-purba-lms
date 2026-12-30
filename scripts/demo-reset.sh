#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/docker-compose.yml"

usage() {
  cat <<'EOF'
Pemakaian:
  ./scripts/demo-reset.sh [--rebuild] [--yes|-y]
  ./scripts/demo-reset.sh --clean-only [--rmi] [--yes|-y]

Opsi:
  --rebuild     Rebuild image Docker sebelum menjalankan stack
  --clean-only  Hentikan stack dan reset data tanpa menyalakan ulang container
  --rmi         Hapus image Docker lokal proyek ini (dipakai bersama --clean-only)
  --yes, -y     Lewati konfirmasi interaktif
  -h, --help    Tampilkan bantuan ini

Script ini khusus lingkungan pengembangan lokal (docker-compose.yml).
EOF
}

REBUILD=false
CLEAN_ONLY=false
REMOVE_IMAGES=false
ASSUME_YES=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --rebuild)
      REBUILD=true
      ;;
    --clean-only)
      CLEAN_ONLY=true
      ;;
    --rmi)
      REMOVE_IMAGES=true
      ;;
    --yes|-y)
      ASSUME_YES=true
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Opsi tidak dikenal: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
  shift
done

if [[ "$CLEAN_ONLY" == "true" && "$REBUILD" == "true" ]]; then
  echo "ERROR: Opsi --clean-only tidak dapat digabungkan dengan --rebuild." >&2
  echo "Gunakan --clean-only untuk membersihkan data tanpa menyalakan ulang, atau --rebuild untuk reset lalu rebuild." >&2
  exit 1
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "File docker-compose.yml tidak ditemukan di ${ROOT_DIR}." >&2
  exit 1
fi

cd "$ROOT_DIR"

clean_runtime_dir() {
  local dir="$1"

  if [[ ! -d "$dir" ]]; then
    return 0
  fi

  if ! find "$dir" -mindepth 1 ! -type d ! -name .gitkeep -delete; then
    echo "Gagal membersihkan isi ${dir}. Kemungkinan ada file milik user lain (root/uid berbeda)." >&2
    echo "Jalankan ulang script dengan sudo, misalnya: sudo ./scripts/demo-reset.sh --yes" >&2
    exit 1
  fi

  if ! find "$dir" -mindepth 1 -depth -type d -empty -delete; then
    echo "Gagal menghapus subdirektori kosong di ${dir}. Kemungkinan ada folder milik user lain (root/uid berbeda)." >&2
    echo "Jalankan ulang script dengan sudo, misalnya: sudo ./scripts/demo-reset.sh --yes" >&2
    exit 1
  fi
}

if [[ "$ASSUME_YES" != "true" ]]; then
  echo "PERINGATAN: Script ini akan mereset seluruh data demo lokal."
  echo "Database lokal (docker-data/) dan file upload runtime di storage/ akan dihapus."
  echo "File .env yang sudah ada TIDAK akan ditimpa."
  read -r -p "Ketik 'y' untuk melanjutkan: " confirmation
  if [[ "$confirmation" != "y" && "$confirmation" != "Y" ]]; then
    echo "Dibatalkan."
    exit 1
  fi
fi

if [[ ! -f ".env" ]]; then
  if [[ ! -f ".env.example" ]]; then
    echo "File .env belum ada dan .env.example tidak ditemukan." >&2
    exit 1
  fi
  echo "[demo-reset] .env belum ada, menyalin dari .env.example..."
  cp .env.example .env
fi

echo "[demo-reset] Menghentikan stack pengembangan..."
if [[ "$REMOVE_IMAGES" == "true" ]]; then
  docker compose -f "$COMPOSE_FILE" down --rmi local --remove-orphans
else
  docker compose -f "$COMPOSE_FILE" down --remove-orphans
fi

echo "[demo-reset] Membersihkan data PostgreSQL (docker-data/)..."
clean_runtime_dir "docker-data"

echo "[demo-reset] Membersihkan file runtime storage/..."
for dir in articles avatars certificates proofs slides templates videos; do
  clean_runtime_dir "storage/${dir}"
done

echo "[demo-reset] Menghapus folder sumber impor sementara (storage/import-materi)..."
if [[ -e "storage/import-materi" || -L "storage/import-materi" ]]; then
  if ! rm -rf -- "storage/import-materi"; then
    echo "Gagal menghapus folder storage/import-materi. Kemungkinan ada file/folder milik user lain (root/uid berbeda)." >&2
    echo "Jalankan ulang script dengan sudo, misalnya: sudo ./scripts/demo-reset.sh --yes" >&2
    exit 1
  fi
fi

if [[ "$CLEAN_ONLY" == "true" ]]; then
  echo ""
  echo "[demo-reset] Semua container dan data lokal sudah bersih."
  echo "Untuk menyalakan kembali aplikasi, jalankan:"
  echo "  docker compose up -d"
  echo "atau:"
  echo "  ./scripts/demo-reset.sh"
  exit 0
fi

if [[ "$REBUILD" == "true" ]]; then
  echo "[demo-reset] Menjalankan ulang stack dengan rebuild image..."
  docker compose -f "$COMPOSE_FILE" up -d --build
else
  echo "[demo-reset] Menjalankan ulang stack dengan image yang sudah ada..."
  docker compose -f "$COMPOSE_FILE" up -d
fi

echo "[demo-reset] Menunggu container db, mailpit, dan app sehat (maksimal 120 detik)..."

ready=false
for ((attempt = 0; attempt < 60; attempt++)); do
  status="$(docker compose -f "$COMPOSE_FILE" ps --format '{{.Service}}={{.State}}/{{.Health}}' 2>/dev/null || true)"

  if grep -qx 'db=running/healthy' <<<"$status" \
    && grep -qx 'mailpit=running/healthy' <<<"$status" \
    && grep -qx 'app=running/healthy' <<<"$status"; then
    ready=true
    break
  fi

  if (( attempt % 5 == 0 )); then
    echo "[demo-reset] Menunggu... $(tr '\n' ' ' <<<"$status")"
  fi
  sleep 2
done

if [[ "$ready" != "true" ]]; then
  echo "ERROR: Container db, mailpit, dan app belum semuanya healthy setelah 120 detik." >&2
  docker compose -f "$COMPOSE_FILE" ps >&2 || true
  exit 1
fi

echo "[demo-reset] Semua container sehat."
echo ""
echo "Status container:"
docker compose -f "$COMPOSE_FILE" ps
echo ""
echo "Akses aplikasi:"
echo "  Aplikasi    : http://localhost:3000"
echo "  Panel Admin : http://localhost:3000/admin/masuk"
echo "  Mailpit     : http://localhost:8025"
echo ""
echo "Catatan: mode kosongan hanya membuat 1 akun admin awal saat startup (tanpa kelas, siswa demo, paket, atau aset media)."
