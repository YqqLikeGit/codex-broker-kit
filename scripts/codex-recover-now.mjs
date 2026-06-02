#!/usr/bin/env node
/** Kill stale codex exec and spawn one fresh batch immediately. */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { spawn } from "node:child_process";
import {
  LOG_DIR,
  KEEPER_LOG_PATH,
  CODEX_BIN,
  BATCH_SIZE,
  loadManifest,
  loadBrokerState,
  saveBrokerState,
  getPendingFiles,
  buildPromptFromTemplate,
  appendJsonl,
  appendCoordinationMessage,
  writeExecLock,
  killLegacyCodexWorkers,
  codexExecArgs,
} from "./broker-shared.mjs";

function killAll() {
  killLegacyCodexWorkers();
  try {
    execSync('pkill -f "codex exec" 2>/dev/null || true');
  } catch {
    /* ignore */
  }
}

const manifest = loadManifest();
const state = loadBrokerState();
const pending = getPendingFiles(manifest, state);

if (pending.length === 0) {
  console.log("RECOVER: queue complete");
  process.exit(0);
}

killAll();
console.log("RECOVER: 15s cooldown...");
await new Promise((r) => setTimeout(r, 15_000));

const slice = pending.slice(0, BATCH_SIZE);
const batchId = slice[0].batch;
const prompt = buildPromptFromTemplate(slice);
fs.mkdirSync(LOG_DIR, { recursive: true });
fs.writeFileSync(path.join(LOG_DIR, `recover-${Date.now()}.txt`), prompt);

const child = spawn(CODEX_BIN, codexExecArgs(prompt), {
  detached: true,
  stdio: "ignore",
  env: { ...process.env, TERM: "xterm-256color" },
});
child.unref();
writeExecLock("recover", batchId);
state.keeper.lastLaunchAt = new Date().toISOString();
saveBrokerState(state);

const names = slice.map((p) => p.file).join(", ");
appendJsonl(KEEPER_LOG_PATH, { action: "recover-now", batch: batchId, files: names, pid: child.pid });
appendCoordinationMessage(`@recover launched ${batchId}: ${names}`);
console.log(`RECOVER pid=${child.pid} batch=${batchId}`);
