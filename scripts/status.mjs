#!/usr/bin/env node
import {
  CONFIG_PATH,
  MANIFEST_PATH,
  OUT_DIR,
  BROKER_LOG_PATH,
  loadManifest,
  loadBrokerState,
  getPendingFiles,
  countDelivered,
  totalManifestCount,
  readPid,
  isBrokerModeActive,
} from "./broker-shared.mjs";

const manifest = loadManifest();
const state = loadBrokerState();
const total = countDelivered(manifest);
const goal = totalManifestCount(manifest);
const pending = getPendingFiles(manifest, state);

console.log(`
Codex Broker Kit — status
  config:     ${CONFIG_PATH}
  manifest:   ${MANIFEST_PATH}
  output:     ${OUT_DIR}
  progress:   ${total}/${goal} (${Math.round((total / Math.max(goal, 1)) * 100)}%)
  pending:    ${pending.length}
  broker:     ${readPid("broker") || "stopped"}
  keeper:     ${readPid("keeper") || "stopped"}
  health:     ${readPid("health-monitor") || "stopped"}
  lock:       ${isBrokerModeActive() ? "active" : "off"}
  log:        ${BROKER_LOG_PATH}
`);
if (pending.length) {
  console.log("Next files:");
  for (const p of pending.slice(0, 6)) console.log(`  - ${p.file} (${p.batch})`);
}
