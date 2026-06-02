#!/usr/bin/env node
import fs from "node:fs";
import { execSync } from "node:child_process";
import {
  HEALTH_LOG_PATH,
  CONFIG,
  loadManifest,
  getPendingFiles,
  countDelivered,
  readPid,
  appendJsonl,
  appendCoordinationMessage,
  ensureDirs,
  writePid,
  isBrokerModeActive,
  killLegacyCodexWorkers,
  countCodexExec,
  totalManifestCount,
} from "./broker-shared.mjs";

const INTERVAL_MS = CONFIG.healthIntervalMs ?? 120_000;
const CHECK_URL = CONFIG.healthCheckUrl;

function checkUrl() {
  if (!CHECK_URL) return null;
  try {
    execSync(`curl -sf -o /dev/null -w "%{http_code}" "${CHECK_URL}"`, { encoding: "utf8", timeout: 15000 });
    return 200;
  } catch {
    return 0;
  }
}

function detectLegacyWorkers() {
  try {
    const pattern = (CONFIG.legacyPatterns || []).join("|");
    if (!pattern) return [];
    const out = execSync(`pgrep -fl "${pattern}" 2>/dev/null || true`, { encoding: "utf8" });
    return out.trim().split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

function tick() {
  ensureDirs();
  const manifest = loadManifest();
  const delivered = countDelivered(manifest);
  const goal = totalManifestCount(manifest);
  const pending = getPendingFiles(manifest).length;
  const brokerPid = readPid("broker");
  const keeperPid = readPid("keeper");
  const execCount = countCodexExec();
  const legacy = detectLegacyWorkers();

  if (isBrokerModeActive() && legacy.length > 0) {
    killLegacyCodexWorkers();
    appendCoordinationMessage(`@health killed ${legacy.length} legacy worker(s)`);
  }

  const row = {
    action: "health",
    broker: brokerPid ? "up" : "down",
    keeper: keeperPid ? "up" : "down",
    codexExecCount: execCount,
    legacyWorkers: legacy.length,
    delivered,
    goal,
    pending,
    http: checkUrl(),
  };

  appendJsonl(HEALTH_LOG_PATH, row);
  if (!brokerPid) appendCoordinationMessage("@health broker down — run npm start");
  if (!keeperPid) appendCoordinationMessage("@health keeper down — run npm start");
  if (execCount > 1) appendCoordinationMessage(`@health warning: ${execCount} codex exec processes`);

  console.log(`HEALTH ${delivered}/${goal} pending=${pending} broker=${row.broker} keeper=${row.keeper}`);
}

function main() {
  writePid("health-monitor", process.pid);
  if (isBrokerModeActive()) killLegacyCodexWorkers();
  tick();
  setInterval(tick, INTERVAL_MS);
}

main();
