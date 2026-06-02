#!/usr/bin/env node
/**
 * Keeper: dispatch micro-batches via codex exec; detect stall; restart with cooldown.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, execSync } from "node:child_process";
import {
  ROOT,
  OUT_DIR,
  LOG_DIR,
  KEEPER_LOG_PATH,
  CODEX_BIN,
  CONFIG,
  BATCH_SIZE,
  loadManifest,
  loadBrokerState,
  saveBrokerState,
  appendJsonl,
  getPendingFiles,
  buildDirectPrompt,
  ensureDirs,
  writePid,
  scanNewPngs,
  writeExecLock,
  killLegacyCodexWorkers,
  isBrokerModeActive,
  execProcessInfo,
  codexExecArgs,
} from "./broker-shared.mjs";

const INTERVAL_MS = CONFIG.keeperIntervalMs ?? 20_000;
const STALL_MS = (CONFIG.stallMinutes ?? 5) * 60_000;
const COOLDOWN_MS = (CONFIG.cooldownSeconds ?? 15) * 1000;
const CPU_DEAD_SEC = CONFIG.cpuDeadSeconds ?? 180;

let cooldownTimer = null;

function killExecOnly() {
  try {
    execSync('pkill -f "codex exec" 2>/dev/null || true');
  } catch {
    /* ignore */
  }
}

function latestPngSince(sinceMs) {
  const all = scanNewPngs(new Set());
  const recent = all.filter((p) => p.mtime >= sinceMs);
  return recent.length ? Math.max(...recent.map((p) => p.mtime)) : 0;
}

function launchCodex(slice, batchId, reason) {
  const prompt = buildDirectPrompt(slice);
  const logOut = path.join(LOG_DIR, `exec-${batchId}-${Date.now()}.log`);
  const logFd = fs.openSync(logOut, "a");
  fs.writeSync(logFd, `# keeper ${batchId} ${new Date().toISOString()} reason=${reason}\n\n`);

  const child = spawn(CODEX_BIN, codexExecArgs(prompt), {
    detached: true,
    stdio: ["ignore", logFd, logFd],
    env: { ...process.env, TERM: "xterm-256color" },
  });
  child.unref();
  fs.closeSync(logFd);

  const state = loadBrokerState();
  state.keeper.lastLaunchAt = new Date().toISOString();
  state.keeper.lastLaunchPid = child.pid;
  state.keeper.activeBatch = batchId;
  saveBrokerState(state);
  writeExecLock("keeper", batchId);

  const names = slice.map((p) => p.file).join(", ");
  appendJsonl(KEEPER_LOG_PATH, { action: "launch", batch: batchId, files: names, reason, pid: child.pid, log: logOut });
  console.log(`KEEPER launch pid=${child.pid} batch=${batchId} reason=${reason}`);
}

function scheduleLaunch(slice, batchId, reason) {
  if (cooldownTimer) return;
  killExecOnly();
  appendJsonl(KEEPER_LOG_PATH, { action: "cooldown", seconds: COOLDOWN_MS / 1000, reason });
  cooldownTimer = setTimeout(() => {
    cooldownTimer = null;
    const fresh = getPendingFiles(loadManifest(), loadBrokerState()).slice(0, BATCH_SIZE);
    if (fresh.length) launchCodex(fresh, fresh[0].batch, reason);
  }, COOLDOWN_MS);
}

function tick() {
  if (isBrokerModeActive()) killLegacyCodexWorkers();

  const manifest = loadManifest();
  const state = loadBrokerState();
  if (state.keeper.skippedBatches?.length) {
    state.keeper.skippedBatches = state.keeper.skippedBatches.filter((id) => {
      const b = manifest.batches.find((x) => x.id === id);
      return b && b.files.some((f) => !fs.existsSync(path.join(OUT_DIR, f)));
    });
    if (state.keeper.skippedBatches.length === 0) delete state.keeper.skippedBatches;
    saveBrokerState(state);
  }

  const pending = getPendingFiles(manifest, state);
  if (pending.length === 0) {
    console.log("KEEPER idle: queue complete");
    return;
  }

  const info = execProcessInfo();
  const launchAt = state.keeper.lastLaunchAt ? Date.parse(state.keeper.lastLaunchAt) : 0;
  const pngSince = launchAt ? latestPngSince(launchAt) : 0;

  if (!info) {
    scheduleLaunch(pending.slice(0, BATCH_SIZE), pending[0].batch, "no-exec");
    return;
  }

  const runningSec = launchAt ? (Date.now() - launchAt) / 1000 : 999;
  const noPngSinceLaunch = launchAt > 0 && (pngSince === 0 || pngSince < launchAt);
  const cpuDead = info.cpu < 0.5 && runningSec > CPU_DEAD_SEC;
  const stalled = runningSec > STALL_MS / 1000 && noPngSinceLaunch;

  if (cpuDead || stalled) {
    console.log(`KEEPER stuck: pid=${info.pid} cpu=${info.cpu}% stall=${stalled}`);
    scheduleLaunch(pending.slice(0, BATCH_SIZE), pending[0].batch, cpuDead ? "cpu-dead" : "no-png-stall");
    return;
  }

  console.log(`KEEPER ok: pid=${info.pid} pending=${pending.length} run=${Math.round(runningSec)}s`);
}

function main() {
  ensureDirs();
  writePid("keeper", process.pid);
  console.log(`KEEPER started pid=${process.pid}`);
  tick();
  setInterval(tick, INTERVAL_MS);
}

main();
