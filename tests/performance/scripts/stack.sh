#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
LOG_DIR="$ROOT_DIR/tests/performance/reports/logs"
PID_FILE="$ROOT_DIR/tests/performance/reports/.bench-pids"

SERVICES=(
  "api-gateway:4000"
  "url-service:4001"
  "redirect-service:4002"
  "user-service:4003"
  "analytics-service:4004"
)

CHILD_PIDS=()

stop_services() {
  echo "Stopping any processes listening on ports 4000-4004..."
  if [ -f "$PID_FILE" ]; then
    while read -r pid; do
      if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
        kill -TERM "$pid" 2>/dev/null || true
      fi
    done < "$PID_FILE"
    rm -f "$PID_FILE"
  fi

  for entry in "${SERVICES[@]}"; do
    local port="${entry##*:}"
    local pids
    pids=$(lsof -ti :"$port" -sTCP:LISTEN 2>/dev/null || true)
    if [ -n "$pids" ]; then
      for pid in $pids; do
        local ppid pcmd
        ppid=$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ' || true)
        pcmd=$(ps -o command= -p "${ppid:-0}" 2>/dev/null || true)
        if echo "$pcmd" | grep -qE "tsx|npm"; then
          kill -TERM "$ppid" 2>/dev/null || true
        fi
        kill -TERM "$pid" 2>/dev/null || true
      done
    fi
  done

  # Allow up to 4s for graceful Kafka LeaveGroup & MySQL pool close (track PIDs, not just TCP ports)
  for _ in 1 2 3 4 5 6 7 8; do
    local any_alive=0
    for entry in "${SERVICES[@]}"; do
      local port="${entry##*:}"
      if [ -n "$(lsof -ti :"$port" -sTCP:LISTEN 2>/dev/null || true)" ]; then
        any_alive=1
        break
      fi
    done
    if [ "$any_alive" -eq 0 ]; then
      break
    fi
    sleep 0.5
  done

  # Clean any orphaned dist/server.js processes whose HTTP port closed before workers exited
  pkill -9 -f "$ROOT_DIR/apps/.*/dist/server.js" 2>/dev/null || true

  for entry in "${SERVICES[@]}"; do
    local port="${entry##*:}"
    local rem
    rem=$(lsof -ti :"$port" -sTCP:LISTEN 2>/dev/null || true)
    if [ -n "$rem" ]; then
      kill -9 $rem 2>/dev/null || true
    fi
  done
}

wait_for_ready() {
  local name="$1"
  local port="$2"
  local attempts=0
  until curl -fsS "http://127.0.0.1:${port}/ready" >/dev/null 2>&1; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 80 ]; then
      echo "[FAIL] $name on port $port did not become ready in time."
      curl -sS "http://127.0.0.1:${port}/ready" || true
      echo ""
      return 1
    fi
    sleep 0.5
  done
  echo "[READY] $name (port $port)"
}

start_stack() {
  local mode="$1"
  local fg="${2:-}"
  local rate_limit="${RATE_LIMIT_ENABLED:-false}"
  if [ "$mode" = "dev" ]; then
    rate_limit="${RATE_LIMIT_ENABLED:-true}"
  fi

  stop_services
  mkdir -p "$LOG_DIR"
  : > "$PID_FILE"
  CHILD_PIDS=()

  echo "Starting $mode services (RATE_LIMIT_ENABLED=$rate_limit)..."
  for entry in "${SERVICES[@]}"; do
    local name="${entry%%:*}"
    local svc_dir="$ROOT_DIR/apps/$name"
    local log_file="$LOG_DIR/$name.log"

    if [ "$mode" = "bench" ] && [ ! -f "$svc_dir/dist/server.js" ]; then
      echo "Missing $svc_dir/dist/server.js — run 'npm run build' first."
      exit 1
    fi

    (
      cd "$svc_dir"
      if [ "$mode" = "bench" ]; then
        if [ "$name" = "api-gateway" ]; then
          exec env NODE_ENV=production RATE_LIMIT_ENABLED="$rate_limit" node dist/server.js
        else
          exec env NODE_ENV=production node dist/server.js
        fi
      else
        if [ "$name" = "api-gateway" ]; then
          exec env NODE_ENV=development RATE_LIMIT_ENABLED="$rate_limit" "$ROOT_DIR/node_modules/.bin/tsx" watch src/server.ts
        else
          exec env NODE_ENV=development "$ROOT_DIR/node_modules/.bin/tsx" watch src/server.ts
        fi
      fi
    ) >"$log_file" 2>&1 &
    local pid=$!
    CHILD_PIDS+=("$pid")
    echo "$pid" >> "$PID_FILE"
  done

  for entry in "${SERVICES[@]}"; do
    local name="${entry%%:*}"
    local port="${entry##*:}"
    wait_for_ready "$name" "$port"
  done

  if [ "$fg" = "--fg" ]; then
    trap 'stop_services; exit 0' SIGINT SIGTERM EXIT
    wait "${CHILD_PIDS[@]}"
  fi
}

case "${1:-status}" in
  bench)
    start_stack "bench" "${2:-}"
    ;;
  dev)
    start_stack "dev" "${2:-}"
    ;;
  stop)
    stop_services
    ;;
  status)
    for entry in "${SERVICES[@]}"; do
      name="${entry%%:*}"
      port="${entry##*:}"
      if curl -fsS "http://127.0.0.1:${port}/ready" >/dev/null 2>&1; then
        echo "[UP]   $name ($port)"
      else
        echo "[DOWN] $name ($port)"
      fi
    done
    ;;
  *)
    echo "Usage: $0 {bench|dev|stop|status} [--fg]"
    exit 1
    ;;
esac
