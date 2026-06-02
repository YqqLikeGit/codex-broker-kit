#!/bin/bash
# Stop pre-broker supervisor/dispatch workers (safe to run anytime)
set -euo pipefail

echo "Stopping legacy Codex workers..."
pkill -f "codex-supervisor.mjs" 2>/dev/null || true
pkill -f "codex-dispatch.mjs" 2>/dev/null || true
pkill -f "codex-bridge.sh" 2>/dev/null || true
pkill -f "codex-watch.sh" 2>/dev/null || true
echo "Done."
