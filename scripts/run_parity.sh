#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_PID=""
VITE_PID=""
cleanup() {
  kill "$VITE_PID" "$BACKEND_PID" 2>/dev/null || true
  wait "$VITE_PID" "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT

PARITY_PORT="${PARITY_PORT:-5174}"
cd "$ROOT/backend"
CORS_ORIGINS="[\"http://127.0.0.1:$PARITY_PORT\"]" ../.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8001 > /tmp/auto-fractal-backend.log 2>&1 &
BACKEND_PID=$!
cd "$ROOT/frontend"
VITE_API_BASE_URL=http://127.0.0.1:8001 ./node_modules/.bin/vite --host 127.0.0.1 --port "$PARITY_PORT" --strictPort > /tmp/auto-fractal-vite.log 2>&1 &
VITE_PID=$!

for _ in {1..50}; do
  if curl -fsS "http://127.0.0.1:$PARITY_PORT/" >/dev/null 2>&1 && curl -fsS http://127.0.0.1:8001/docs >/dev/null 2>&1; then
    break
  fi
  sleep 0.2
done
curl -fsS "http://127.0.0.1:$PARITY_PORT/" >/dev/null
curl -fsS http://127.0.0.1:8001/docs >/dev/null

PLAYWRIGHT_CLI_ENTRY="$(node -p "require('node:fs').realpathSync(process.argv[1])" "$(command -v playwright-cli)")"
DEFAULT_PLAYWRIGHT_NODE_PATH="$(dirname "$PLAYWRIGHT_CLI_ENTRY")/node_modules"
PARITY_FRONTEND_URL="http://127.0.0.1:$PARITY_PORT/" \
NODE_PATH="${PLAYWRIGHT_NODE_PATH:-$DEFAULT_PLAYWRIGHT_NODE_PATH}" \
  node "$ROOT/scripts/preview_export_parity.mjs"
cd "$ROOT"
uv run python scripts/compare_parity.py
