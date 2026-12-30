#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
RESTORE_STAGING_DIR=""
if [[ -z "${COMPOSE_FILE:-}" ]]; then
  if [[ -f "$ROOT_DIR/docker-compose.prod.yml" && "${USE_DEV_COMPOSE:-false}" != "true" ]]; then
    COMPOSE_FILE="$ROOT_DIR/docker-compose.prod.yml"
  else
    COMPOSE_FILE="$ROOT_DIR/docker-compose.yml"
  fi
fi

cleanup() {
  if [[ -n "${RESTORE_STAGING_DIR:-}" && "$RESTORE_STAGING_DIR" == */pzp-storage-restore.* && -d "$RESTORE_STAGING_DIR" ]]; then
    rm -rf -- "$RESTORE_STAGING_DIR"
  fi
}
trap cleanup EXIT

usage() {
  cat >&2 <<'EOF'
Pemakaian:
  ./scripts/backup.sh backup
  ./scripts/backup.sh restore <timestamp> [--yes]

Contoh:
  ./scripts/backup.sh backup
  ./scripts/backup.sh restore 20261217-020000 --yes

Variabel lingkungan:
  BACKUP_DIR   direktori arsip (default: ./backups)
  ENV_FILE     file environment (default: .env)
  COMPOSE_FILE file compose (default: docker-compose.prod.yml bila ada, atau docker-compose.yml)
  USE_DEV_COMPOSE=true  paksa memakai docker-compose.yml untuk stack pengembangan lokal
EOF
}

load_env() {
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "File environment tidak ditemukan: $ENV_FILE" >&2
    exit 1
  fi

  local line key value line_number=0
  while IFS= read -r line || [[ -n "$line" ]]; do
    line_number=$((line_number + 1))
    line="${line%$'\r'}"

    local trimmed="$line"
    trimmed="${trimmed#"${trimmed%%[![:space:]]*}"}"
    if [[ -z "$trimmed" || "${trimmed:0:1}" == "#" ]]; then
      continue
    fi

    if [[ "$trimmed" == export[[:space:]]* ]]; then
      trimmed="${trimmed#export}"
      trimmed="${trimmed#"${trimmed%%[![:space:]]*}"}"
    fi

    if [[ "$trimmed" != *=* ]]; then
      continue
    fi

    key="${trimmed%%=*}"
    value="${trimmed#*=}"

    key="${key%"${key##*[![:space:]]}"}"
    if [[ ! "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
      echo "Melewati baris $line_number pada $ENV_FILE: nama variabel tidak valid." >&2
      continue
    fi

    case "$key" in
      POSTGRES_USER|POSTGRES_DB|POSTGRES_PASSWORD|COMPOSE_FILE) ;;
      *) continue ;;
    esac

    value="${value#"${value%%[![:space:]]*}"}"
    value="${value%"${value##*[![:space:]]}"}"

    local quote="${value:0:1}"
    if [[ ${#value} -ge 2 && ( "$quote" == '"' || "$quote" == "'" ) && "${value: -1}" == "$quote" ]]; then
      value="${value:1:${#value}-2}"
    fi

    printf -v "$key" '%s' "$value"
  done < "$ENV_FILE"
}

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Perintah wajib tidak ditemukan: $1" >&2
    exit 1
  fi
}

compose() {
  docker compose -f "$COMPOSE_FILE" "$@"
}

wait_for_app_healthy() {
  local attempts=0
  local status=""

  while (( attempts < 60 )); do
    status="$(compose ps --format '{{.Service}}={{.State}}/{{.Health}}' 2>/dev/null || true)"
    if printf '%s\n' "$status" | grep -qx 'app=running/healthy'; then
      return 0
    fi
    attempts=$((attempts + 1))
    sleep 2
  done

  echo "ERROR: Container app belum sehat setelah 120 detik pasca-restore." >&2
  compose ps >&2 || true
  return 1
}

validate_storage_archive() {
  local archive="$1"
  local members detail member line

  if ! members="$(tar -tzf "$archive")"; then
    echo "Gagal membaca daftar isi arsip storage." >&2
    return 1
  fi

  while IFS= read -r member; do
    [[ -z "$member" ]] && continue
    if [[ "$member" == /* ]]; then
      echo "Arsip storage berisi path absolut yang tidak diizinkan." >&2
      return 1
    fi
    case "/$member/" in
      *"/../"*)
        echo "Arsip storage berisi path dengan komponen '..' yang tidak diizinkan." >&2
        return 1
        ;;
    esac
    if [[ "$member" != "storage" && "$member" != storage/* ]]; then
      echo "Arsip storage berisi path di luar folder storage." >&2
      return 1
    fi
  done <<< "$members"

  if ! detail="$(tar -tvzf "$archive")"; then
    echo "Gagal membaca metadata arsip storage." >&2
    return 1
  fi

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    case "${line:0:1}" in
      -|d) ;;
      *)
        echo "Arsip storage berisi tautan atau tipe berkas khusus yang tidak diizinkan." >&2
        return 1
        ;;
    esac
  done <<< "$detail"

  return 0
}

do_backup() {
  require_command docker
  require_command gzip
  require_command tar
  require_command sha256sum
  load_env
  echo "Menggunakan file compose: $COMPOSE_FILE (jika menjalankan stack pengembangan lokal, gunakan USE_DEV_COMPOSE=true)."

  mkdir -p "$BACKUP_DIR"
  local timestamp
  timestamp="$(date +%Y%m%d-%H%M%S)"
  local db_file="$BACKUP_DIR/db-$timestamp.sql.gz"
  local storage_file="$BACKUP_DIR/storage-$timestamp.tar.gz"
  local checksum_file="$BACKUP_DIR/backup-$timestamp.sha256"
  local db_user="${POSTGRES_USER:-postgres}"
  local db_name="${POSTGRES_DB:-programmer_zaman_purba}"

  if ! compose ps --status running --services 2>/dev/null | grep -qx "db"; then
    echo "Layanan db belum berjalan pada $COMPOSE_FILE" >&2
    exit 1
  fi

  echo "Membuat dump PostgreSQL ke $db_file ..."
  compose exec -T db pg_dump \
    -U "$db_user" \
    -d "$db_name" \
    --no-owner \
    --no-privileges \
    --clean \
    --if-exists \
    | gzip -9 > "$db_file"

  if [[ ! -s "$db_file" ]]; then
    echo "Dump database kosong atau gagal dibuat." >&2
    rm -f "$db_file"
    exit 1
  fi

  if [[ ! -d "$ROOT_DIR/storage" ]]; then
    echo "Direktori storage tidak ditemukan: $ROOT_DIR/storage" >&2
    rm -f "$db_file"
    exit 1
  fi

  echo "Mengarsipkan storage ke $storage_file ..."
  tar -czf "$storage_file" -C "$ROOT_DIR" storage

  if [[ ! -s "$storage_file" ]]; then
    echo "Arsip storage kosong atau gagal dibuat." >&2
    rm -f "$db_file" "$storage_file"
    exit 1
  fi

  (
    cd "$BACKUP_DIR"
    sha256sum "db-$timestamp.sql.gz" "storage-$timestamp.tar.gz" > "backup-$timestamp.sha256"
  )
  chmod 600 "$checksum_file" "$db_file" "$storage_file"

  echo "Backup selesai:"
  echo "  Database: $db_file"
  echo "  Storage : $storage_file"
  echo "  Checksum: $checksum_file"
  echo "  Timestamp: $timestamp"
}

do_restore() {
  local timestamp="${1:-}"
  local confirm="${2:-}"

  if [[ -z "$timestamp" ]]; then
    usage
    exit 1
  fi

  if [[ ! "$timestamp" =~ ^[0-9]{8}-[0-9]{6}$ ]]; then
    echo "Format timestamp restore tidak valid. Gunakan pola YYYYMMDD-HHMMSS (contoh 20261217-020000)." >&2
    exit 1
  fi

  if [[ "$confirm" != "--yes" ]]; then
    echo "Restore akan menimpa database dan folder storage." >&2
    echo "Jalankan ulang dengan --yes untuk melanjutkan." >&2
    exit 1
  fi

  require_command docker
  require_command gunzip
  require_command tar
  require_command sha256sum
  load_env
  echo "Menggunakan file compose: $COMPOSE_FILE (jika menjalankan stack pengembangan lokal, gunakan USE_DEV_COMPOSE=true)."

  local db_file="$BACKUP_DIR/db-$timestamp.sql.gz"
  local storage_file="$BACKUP_DIR/storage-$timestamp.tar.gz"
  local checksum_file="$BACKUP_DIR/backup-$timestamp.sha256"

  if [[ ! -f "$db_file" || ! -f "$storage_file" ]]; then
    echo "Arsip backup tidak lengkap untuk timestamp $timestamp di $BACKUP_DIR" >&2
    exit 1
  fi

  if [[ ! -f "$checksum_file" ]]; then
    echo "Berkas checksum wajib tidak ditemukan: $checksum_file. Restore dibatalkan." >&2
    exit 1
  fi

  echo "Memverifikasi checksum backup $timestamp ..."
  if ! (cd "$BACKUP_DIR" && sha256sum -c "backup-$timestamp.sha256"); then
    echo "Verifikasi checksum gagal untuk timestamp $timestamp. Restore dibatalkan." >&2
    exit 1
  fi

  if ! validate_storage_archive "$storage_file"; then
    echo "Validasi keamanan arsip storage gagal. Restore dibatalkan." >&2
    exit 1
  fi

  if ! compose ps --status running --services 2>/dev/null | grep -qx "db"; then
    echo "Layanan db belum berjalan pada $COMPOSE_FILE" >&2
    exit 1
  fi

  local db_user="${POSTGRES_USER:-postgres}"
  local db_name="${POSTGRES_DB:-programmer_zaman_purba}"

  local staging_dir
  staging_dir="$(mktemp -d "${TMPDIR:-/tmp}/pzp-storage-restore.XXXXXX")"
  RESTORE_STAGING_DIR="$staging_dir"

  echo "Mengekstrak arsip storage ke direktori sementara ..."
  if ! tar -xzf "$storage_file" -C "$staging_dir" --no-same-owner --no-same-permissions -- storage; then
    echo "Gagal mengekstrak arsip storage ke direktori sementara." >&2
    exit 1
  fi

  if [[ ! -d "$staging_dir/storage" ]]; then
    echo "Arsip storage tidak berisi folder storage yang valid." >&2
    exit 1
  fi

  echo "Memulihkan database dari $db_file ..."
  gunzip -c "$db_file" | compose exec -T db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$db_name" >/dev/null

  local app_was_running="false"
  if compose ps --status running --services 2>/dev/null | grep -qx "app"; then
    app_was_running="true"
  fi

  echo "Memasang folder storage hasil restore ..."
  local target_dir="$ROOT_DIR/storage"
  local previous_dir="$ROOT_DIR/.storage-restore-old-$$"
  while [[ -e "$previous_dir" || -L "$previous_dir" ]]; do
    previous_dir="${previous_dir}-x"
  done

  if [[ -e "$target_dir" || -L "$target_dir" ]]; then
    if ! mv -- "$target_dir" "$previous_dir"; then
      echo "Gagal memindahkan folder storage lama sebelum restore." >&2
      exit 1
    fi
  fi

  if ! mv -- "$staging_dir/storage" "$target_dir"; then
    if [[ ( -e "$previous_dir" || -L "$previous_dir" ) && ! -e "$target_dir" && ! -L "$target_dir" ]]; then
      mv -- "$previous_dir" "$target_dir" || true
    fi
    echo "Gagal memindahkan folder storage hasil restore." >&2
    exit 1
  fi

  if [[ -e "$previous_dir" || -L "$previous_dir" ]]; then
    rm -rf -- "$previous_dir"
  fi

  if [[ "$app_was_running" == "true" ]]; then
    echo "Me-restart container app agar bind mount storage/ membaca inode baru ..."
    if ! compose restart app; then
      echo "Gagal me-restart container app setelah restore. Jalankan manual: docker compose -f \"$COMPOSE_FILE\" restart app" >&2
      exit 1
    fi
    if ! wait_for_app_healthy; then
      echo "Restore database dan storage selesai, tetapi container app belum sehat. Periksa 'docker compose -f \"$COMPOSE_FILE\" ps' dan log app." >&2
      exit 1
    fi
    echo "Container app sehat kembali setelah restart."
  else
    echo "Container app tidak sedang berjalan. Jalankan 'docker compose -f \"$COMPOSE_FILE\" up -d' agar storage hasil restore terbaca."
  fi

  echo "Restore selesai untuk timestamp $timestamp."
}

main() {
  local command="${1:-}"
  case "$command" in
    backup)
      do_backup
      ;;
    restore)
      do_restore "${2:-}" "${3:-}"
      ;;
    *)
      usage
      exit 1
      ;;
  esac
}

main "$@"
