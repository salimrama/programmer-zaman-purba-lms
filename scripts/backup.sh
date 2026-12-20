#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
if [[ -z "${COMPOSE_FILE:-}" ]]; then
  if [[ -f "$ROOT_DIR/docker-compose.prod.yml" && "${USE_DEV_COMPOSE:-false}" != "true" ]]; then
    COMPOSE_FILE="$ROOT_DIR/docker-compose.prod.yml"
  else
    COMPOSE_FILE="$ROOT_DIR/docker-compose.yml"
  fi
fi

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

  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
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

do_backup() {
  require_command docker
  require_command gzip
  require_command tar
  load_env
  echo "Menggunakan file compose: $COMPOSE_FILE (jika menjalankan stack pengembangan lokal, gunakan USE_DEV_COMPOSE=true)."

  mkdir -p "$BACKUP_DIR"
  local timestamp
  timestamp="$(date +%Y%m%d-%H%M%S)"
  local db_file="$BACKUP_DIR/db-$timestamp.sql.gz"
  local storage_file="$BACKUP_DIR/storage-$timestamp.tar.gz"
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

  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$db_file" "$storage_file" > "$BACKUP_DIR/backup-$timestamp.sha256"
    chmod 600 "$BACKUP_DIR/backup-$timestamp.sha256"
  fi
  chmod 600 "$db_file" "$storage_file"

  echo "Backup selesai:"
  echo "  Database: $db_file"
  echo "  Storage : $storage_file"
  echo "  Timestamp: $timestamp"
}

do_restore() {
  local timestamp="${1:-}"
  local confirm="${2:-}"

  if [[ -z "$timestamp" ]]; then
    usage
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
  load_env
  echo "Menggunakan file compose: $COMPOSE_FILE (jika menjalankan stack pengembangan lokal, gunakan USE_DEV_COMPOSE=true)."

  local db_file="$BACKUP_DIR/db-$timestamp.sql.gz"
  local storage_file="$BACKUP_DIR/storage-$timestamp.tar.gz"

  if [[ ! -f "$db_file" || ! -f "$storage_file" ]]; then
    echo "Arsip backup tidak lengkap untuk timestamp $timestamp di $BACKUP_DIR" >&2
    exit 1
  fi

  if ! compose ps --status running --services 2>/dev/null | grep -qx "db"; then
    echo "Layanan db belum berjalan pada $COMPOSE_FILE" >&2
    exit 1
  fi

  local db_user="${POSTGRES_USER:-postgres}"
  local db_name="${POSTGRES_DB:-programmer_zaman_purba}"

  echo "Memulihkan database dari $db_file ..."
  gunzip -c "$db_file" | compose exec -T db psql -v ON_ERROR_STOP=1 -U "$db_user" -d "$db_name" >/dev/null

  echo "Memulihkan storage dari $storage_file ..."
  tar -xzf "$storage_file" -C "$ROOT_DIR"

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
