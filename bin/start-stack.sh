#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ ! -f "$ROOT/broker.config.json" ]; then
  cp "$ROOT/broker.config.example.json" "$ROOT/broker.config.json"
  echo "Created broker.config.json from example"
fi

if [ ! -f "$ROOT/manifest.json" ]; then
  cp "$ROOT/manifest.example.json" "$ROOT/manifest.json"
  echo "Created manifest.json from example"
fi

if [ ! -d "$ROOT/node_modules" ]; then
  npm install
fi

bash "$ROOT/bin/stop-legacy-codex.sh" 2>/dev/null || true

LOG="$ROOT/reports"
mkdir -p "$LOG"

for name in broker keeper health-monitor; do
  if [ -f "$LOG/${name}.pid" ]; then
    old=$(cat "$LOG/${name}.pid" 2>/dev/null || true)
    if [ -n "$old" ]; then kill "$old" 2>/dev/null || true; fi
  fi
done

sleep 1

node --input-type=module -e "import { writeBrokerLock } from './scripts/broker-shared.mjs'; writeBrokerLock({ startedBy: 'start-stack.sh' });"

nohup node "$ROOT/scripts/codex-broker.mjs" >> "$LOG/broker.stdout.log" 2>&1 &
nohup node "$ROOT/scripts/codex-keeper.mjs" >> "$LOG/keeper.stdout.log" 2>&1 &
nohup node "$ROOT/scripts/health-monitor.mjs" >> "$LOG/health.stdout.log" 2>&1 &

sleep 2
echo "Codex Broker stack started:"
for name in broker keeper health-monitor; do
  [ -f "$LOG/${name}.pid" ] && echo "  $name: $(cat "$LOG/${name}.pid")"
done
node "$ROOT/scripts/status.mjs"
