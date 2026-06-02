#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LOG="$ROOT/reports"

for name in broker keeper health-monitor; do
  if [ -f "$LOG/${name}.pid" ]; then
    pid=$(cat "$LOG/${name}.pid" 2>/dev/null || true)
    if [ -n "$pid" ]; then kill "$pid" 2>/dev/null || true; fi
    rm -f "$LOG/${name}.pid"
  fi
done

pkill -f "codex exec" 2>/dev/null || true
rm -f "$LOG/broker-mode.lock" "$LOG/codex-exec.lock" 2>/dev/null || true
echo "Broker stack stopped."
