#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."

kill_port() {
  local port=$1
  for _ in {1..5}; do
    local pids
    pids=$(lsof -ti tcp:"$port" 2>/dev/null || true)
    if [ -z "$pids" ]; then
      return 0
    fi
    echo "端口 $port 已被占用，正在释放：$pids"
    for pid in $pids; do
      local ppid
      ppid=$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ' || true)
      kill -9 "$pid" 2>/dev/null || true
      if [ -n "$ppid" ] && [ "$ppid" -ne 1 ] && [ "$ppid" -ne $$ ]; then
        kill -9 "$ppid" 2>/dev/null || true
      fi
    done
    sleep 0.5
  done
  if lsof -ti tcp:"$port" >/dev/null 2>&1; then
    echo "警告：无法释放端口 $port，请手动检查"
    return 1
  fi
}

kill_port 8000
kill_port 5173

pnpm dlx concurrently \
  --names "backend,frontend" \
  --prefix-colors "cyan,green" \
  --kill-others \
  "cd backend && uv run uvicorn main:app --reload --port 8000" \
  "cd frontend && pnpm dev"
