#!/usr/bin/env bash
set -euo pipefail
umask 077

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env}"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker-compose.yml}"
STATE_DIR="${TMPDIR:-/tmp}/programmer-zaman-purba-lms"
PID_FILE="$STATE_DIR/cloudflared.pid"
URL_FILE="$STATE_DIR/tunnel-url.txt"
LOG_FILE="$STATE_DIR/cloudflared.log"
LOCK_FILE="$STATE_DIR/mulai.lock"
LOCAL_URL="${LOCAL_URL:-http://localhost:3000}"

export PATH="$HOME/.local/bin:$PATH"

usage() {
  cat >&2 <<'EOF'
Pemakaian:
  ./scripts/mulai.sh [up] [--build]   Jalankan semua layanan + tunnel Cloudflare
  ./scripts/mulai.sh status           Tampilkan status container, tunnel, dan URL
  ./scripts/mulai.sh stop             Hentikan tunnel Cloudflare saja
  ./scripts/mulai.sh down             Hentikan tunnel dan semua container Docker

Opsi:
  --build     Bangun ulang image aplikasi sebelum dijalankan

Contoh:
  ./scripts/mulai.sh
  ./scripts/mulai.sh --build
  ./scripts/mulai.sh status
  ./scripts/mulai.sh down
EOF
}

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Perintah wajib tidak ditemukan: $1" >&2
    exit 1
  fi
}

acquire_lock() {
  require_command flock
  mkdir -p "$STATE_DIR"
  exec 9>"$LOCK_FILE"
  if ! flock -w 300 9; then
    echo "Proses lain masih menjalankan skrip ini (menunggu maksimal 300 detik). Coba lagi nanti." >&2
    exit 1
  fi
}

compose() {
  docker compose -f "$COMPOSE_FILE" "$@"
}

require_docker() {
  require_command docker
  if ! docker compose version >/dev/null 2>&1; then
    echo "Docker Compose v2 tidak tersedia. Pastikan plugin 'docker compose' terpasang." >&2
    exit 1
  fi
}

require_cloudflared() {
  if ! command -v cloudflared >/dev/null 2>&1; then
    echo "cloudflared tidak ditemukan di PATH." >&2
    echo "Pasang dari https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/" >&2
    exit 1
  fi
}

is_cloudflared_pid() {
  local pid="$1"
  [[ "$pid" =~ ^[0-9]+$ ]] || return 1
  local comm
  comm="$(ps -p "$pid" -o comm= 2>/dev/null | tr -d '[:space:]' || true)"
  [[ "$comm" == "cloudflared" ]]
}

is_our_cloudflared() {
  local pid="$1"
  is_cloudflared_pid "$pid" || return 1
  if [[ -r "/proc/$pid/cmdline" ]]; then
    local cmdline
    cmdline="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null || true)"
    if [[ "$cmdline" != *"--url $LOCAL_URL"* && "$cmdline" != *"--url=$LOCAL_URL"* ]]; then
      return 1
    fi
  fi
  return 0
}

tunnel_is_running() {
  if [[ -f "$PID_FILE" ]]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if is_our_cloudflared "$pid" && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

stop_tunnel() {
  local pid
  if [[ -f "$PID_FILE" ]]; then
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if is_our_cloudflared "$pid" && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      for _ in $(seq 1 10); do
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.5
      done
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
      echo "Tunnel lama dihentikan (PID $pid)."
    fi
    rm -f "$PID_FILE"
  fi

  # Bersihkan proses cloudflared yang mungkin tidak tercatat di PID file.
  while read -r pid; do
    [[ -n "$pid" ]] || continue
    is_our_cloudflared "$pid" || continue
    kill "$pid" 2>/dev/null || true
  done < <(pgrep -x cloudflared 2>/dev/null || true)
}

wait_local_ready() {
  local code=""
  for _ in $(seq 1 90); do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$LOCAL_URL/" || true)"
    if [[ "$code" == "200" ]]; then
      return 0
    fi
    sleep 2
  done
  echo "Aplikasi belum merespons 200 di $LOCAL_URL (kode terakhir: ${code:-000})." >&2
  return 1
}

wait_public_ready() {
  local url="$1"
  local code=""
  local success_streak=0
  for _ in $(seq 1 60); do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 12 "$url/" || true)"
    if [[ "$code" == "200" ]]; then
      success_streak=$((success_streak + 1))
      if [[ "$success_streak" -ge 2 ]]; then
        return 0
      fi
    else
      success_streak=0
    fi
    sleep 2
  done
  echo "Peringatan: URL publik belum stabil 200 (kode terakhir: ${code:-000}), tunnel tetap berjalan." >&2
  return 1
}

update_env_url() {
  local url="$1"
  if grep -q '^BETTER_AUTH_URL=' "$ENV_FILE"; then
    sed -i "s|^BETTER_AUTH_URL=.*|BETTER_AUTH_URL=\"$url\"|" "$ENV_FILE"
  else
    printf '\nBETTER_AUTH_URL="%s"\n' "$url" >> "$ENV_FILE"
  fi
  echo "BETTER_AUTH_URL di .env diperbarui ke $url"
}

start_tunnel() {
  require_cloudflared
  mkdir -p "$STATE_DIR"

  local attempt pid url
  for attempt in 1 2 3; do
    : > "$LOG_FILE"

    nohup setsid cloudflared tunnel --url "$LOCAL_URL" --protocol http2 --edge-ip-version 4 --no-autoupdate 9>&- > "$LOG_FILE" 2>&1 &
    pid=$!
    echo "$pid" > "$PID_FILE"

    url=""
    for _ in $(seq 1 60); do
      if ! kill -0 "$pid" 2>/dev/null; then
        break
      fi
      url="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG_FILE" | head -n1 || true)"
      if [[ -n "$url" ]]; then
        break
      fi
      sleep 1
    done

    if [[ -n "$url" ]]; then
      printf '%s\n' "$url" > "$URL_FILE"
      TUNNEL_URL="$url"
      TUNNEL_PID="$pid"
      return 0
    fi

    echo "Percobaan $attempt/3 gagal membuat tunnel Cloudflare. Cuplikan log:" >&2
    tail -n 5 "$LOG_FILE" >&2
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      sleep 1
      kill -9 "$pid" 2>/dev/null || true
    fi
    rm -f "$PID_FILE"
    if [[ "$attempt" -lt 3 ]]; then
      echo "Mencoba lagi dalam 5 detik..." >&2
      sleep 5
    fi
  done

  echo "Gagal membuat tunnel Cloudflare setelah 3 percobaan." >&2
  exit 1
}

do_up() {
  local do_build="$1"

  require_docker
  require_command curl
  require_cloudflared

  if [[ ! -f "$COMPOSE_FILE" ]]; then
    echo "File compose tidak ditemukan: $COMPOSE_FILE" >&2
    exit 1
  fi
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "File environment tidak ditemukan: $ENV_FILE" >&2
    exit 1
  fi

  echo "Menjalankan layanan Docker (app, db, mailpit)..."
  if [[ "$do_build" == "true" ]]; then
    compose up -d --build
  else
    compose up -d
  fi

  echo "Menunggu aplikasi siap di $LOCAL_URL ..."
  wait_local_ready

  echo "Menyiapkan tunnel Cloudflare..."
  stop_tunnel
  start_tunnel

  update_env_url "$TUNNEL_URL"

  echo "Membuat ulang container app agar memakai URL publik terbaru..."
  compose up -d --force-recreate --no-deps app

  echo "Menunggu aplikasi siap setelah container dibuat ulang..."
  wait_local_ready

  echo "Memverifikasi URL publik..."
  local public_ok="true"
  if ! wait_public_ready "$TUNNEL_URL"; then
    public_ok="false"
  fi

  local public_code
  public_code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$TUNNEL_URL/" || true)"
  if [[ "$public_code" != "200" ]]; then
    public_ok="false"
  fi

  echo
  echo "============================================"
  if [[ "$public_ok" == "true" ]]; then
    echo "Aplikasi berjalan dan terhubung ke Cloudflare"
  else
    echo "Aplikasi berjalan, tetapi URL publik belum terverifikasi stabil"
  fi
  echo "  Lokal      : $LOCAL_URL"
  echo "  Publik     : $TUNNEL_URL"
  echo "  HTTP publik: ${public_code:-000}"
  echo "  PID tunnel : $TUNNEL_PID"
  echo "  Log tunnel : $LOG_FILE"
  echo "============================================"
  echo "Status : ./scripts/mulai.sh status"
  echo "Stop   : ./scripts/mulai.sh stop"
  echo "Matikan semua: ./scripts/mulai.sh down"

  if [[ "$public_ok" != "true" ]]; then
    echo "Periksa log tunnel untuk detail: $LOG_FILE" >&2
    exit 1
  fi
}

do_status() {
  require_docker
  echo "=== Container Docker ==="
  compose ps || true

  echo
  echo "=== Tunnel Cloudflare ==="
  if tunnel_is_running; then
    local pid url
    pid="$(cat "$PID_FILE")"
    url="$(cat "$URL_FILE" 2>/dev/null || true)"
    echo "Status : berjalan (PID $pid)"
    echo "URL    : ${url:-(belum tercatat)}"
    if [[ -n "$url" ]]; then
      local code
      code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$url/" || true)"
      echo "HTTP   : ${code:-000}"
    fi
  else
    echo "Status : tidak berjalan"
  fi

  local local_code
  local_code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$LOCAL_URL/" || true)"
  echo "Lokal  : $LOCAL_URL (HTTP ${local_code:-000})"
}

do_stop() {
  stop_tunnel
  echo "Tunnel Cloudflare dihentikan."
}

do_down() {
  require_docker
  stop_tunnel
  echo "Menghentikan semua container Docker..."
  compose down
  echo "Semua layanan dan tunnel sudah dihentikan."
}

main() {
  local command="up"
  local do_build="false"

  for arg in "$@"; do
    case "$arg" in
      up|start)
        command="up"
        ;;
      status)
        command="status"
        ;;
      stop)
        command="stop"
        ;;
      down)
        command="down"
        ;;
      --build)
        do_build="true"
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        echo "Argumen tidak dikenal: $arg" >&2
        usage
        exit 1
        ;;
    esac
  done

  if [[ "$command" != "status" ]]; then
    acquire_lock
  fi

  case "$command" in
    up)
      do_up "$do_build"
      ;;
    status)
      do_status
      ;;
    stop)
      do_stop
      ;;
    down)
      do_down
      ;;
  esac
}

main "$@"
