import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const KIT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function expandHome(p) {
  if (!p || typeof p !== "string") return p;
  return p.startsWith("~/") ? path.join(os.homedir(), p.slice(2)) : p;
}

function loadConfigFile() {
  const candidates = [
    process.env.BROKER_CONFIG,
    path.join(process.cwd(), "broker.config.json"),
    path.join(KIT_ROOT, "broker.config.json"),
  ].filter(Boolean);

  for (const cfgPath of candidates) {
    if (fs.existsSync(cfgPath)) {
      const raw = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      const projectRoot = path.resolve(path.dirname(cfgPath), raw.projectRoot || ".");
      return { cfgPath, projectRoot, raw };
    }
  }

  const example = path.join(KIT_ROOT, "broker.config.example.json");
  if (fs.existsSync(example)) {
    const raw = JSON.parse(fs.readFileSync(example, "utf8"));
    return { cfgPath: example, projectRoot: KIT_ROOT, raw };
  }

  throw new Error("Missing broker.config.json — run: cp broker.config.example.json broker.config.json");
}

const { cfgPath, projectRoot, raw } = loadConfigFile();

export const CONFIG_PATH = cfgPath;
export const ROOT = projectRoot;
export const CONFIG = raw;

export const MANIFEST_PATH = path.resolve(ROOT, raw.manifestPath || "manifest.json");
export const OUT_DIR = path.resolve(ROOT, raw.outputDir || "output/codex-images");
export const ORPHAN_DIR = path.join(OUT_DIR, "_orphans");
export const REPORTS_DIR = path.resolve(ROOT, raw.reportsDir || "reports");
export const BROKER_STATE_PATH = path.join(REPORTS_DIR, "broker-state.json");
export const BROKER_LOG_PATH = path.join(REPORTS_DIR, "broker-log.jsonl");
export const KEEPER_LOG_PATH = path.join(REPORTS_DIR, "keeper-log.jsonl");
export const HEALTH_LOG_PATH = path.join(REPORTS_DIR, "health.jsonl");
export const COORDINATION_PATH = raw.coordinationPath
  ? path.resolve(ROOT, raw.coordinationPath)
  : null;
export const LOG_DIR = path.resolve(ROOT, raw.logDir || path.join(raw.reportsDir || "reports", "codex-logs"));
export const CODEX_GEN_DIR = expandHome(raw.codexGeneratedDir || "~/.codex/generated_images");
export const CODEX_BIN =
  raw.codexBin ||
  process.env.CODEX_BIN ||
  "/Applications/Codex.app/Contents/Resources/codex";
export const CC_BRAIN = path.resolve(ROOT, raw.codexWorkDir || ".");
export const PROGRESS_REPORT_PATH = raw.progressReportPath
  ? path.resolve(ROOT, raw.progressReportPath)
  : null;
export const BROKER_LOCK_PATH = path.join(REPORTS_DIR, "broker-mode.lock");
export const EXEC_LOCK_PATH = path.join(REPORTS_DIR, "codex-exec.lock");
export const BATCH_SIZE = raw.batchSize ?? 3;
export const LEGACY_PATTERNS = raw.legacyPatterns ?? [
  "codex-supervisor.mjs",
  "codex-dispatch.mjs",
  "codex-bridge.sh",
  "codex-watch.sh",
];

const FILE_HINTS = {
  front: "product front · warm white background · no text",
  detail: "material / structure close-up · no text",
  lifestyle: "outdoor usage · dog + human partial · no text",
  context: "pack / car / door context · no text",
};

export function isBrokerModeActive() {
  try {
    return fs.existsSync(BROKER_LOCK_PATH);
  } catch {
    return false;
  }
}

export function writeBrokerLock(meta = {}) {
  ensureDirs();
  fs.writeFileSync(
    BROKER_LOCK_PATH,
    JSON.stringify(
      {
        mode: "broker",
        config: CONFIG_PATH,
        since: new Date().toISOString(),
        codexExecOwner: "keeper-only",
        legacyPatterns: LEGACY_PATTERNS,
        ...meta,
      },
      null,
      2,
    ),
  );
}

export function readExecLock() {
  try {
    return JSON.parse(fs.readFileSync(EXEC_LOCK_PATH, "utf8"));
  } catch {
    return null;
  }
}

export function writeExecLock(holder, batch) {
  ensureDirs();
  fs.writeFileSync(
    EXEC_LOCK_PATH,
    JSON.stringify({ holder, batch, pid: process.pid, at: new Date().toISOString() }),
  );
}

export function clearExecLock() {
  try {
    fs.unlinkSync(EXEC_LOCK_PATH);
  } catch {
    /* ignore */
  }
}

export function countCodexExec() {
  try {
    const out = execSync('pgrep -c -f "codex exec" 2>/dev/null || echo 0', { encoding: "utf8" });
    return Number(out.trim()) || 0;
  } catch {
    return 0;
  }
}

export function killLegacyCodexWorkers() {
  let killed = 0;
  for (const pat of LEGACY_PATTERNS) {
    try {
      execSync(`pkill -f "${pat}" 2>/dev/null || true`);
      killed++;
    } catch {
      /* ignore */
    }
  }
  return killed;
}

export function ensureDirs() {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(ORPHAN_DIR, { recursive: true });
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

export function loadManifest() {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
}

export function loadBrokerState() {
  ensureDirs();
  try {
    return JSON.parse(fs.readFileSync(BROKER_STATE_PATH, "utf8"));
  } catch {
    return {
      processedPngs: {},
      delivered: {},
      orphans: [],
      keeper: { restarts: {}, lastRestartAt: null, activeBatch: null },
    };
  }
}

export function saveBrokerState(state) {
  ensureDirs();
  fs.writeFileSync(BROKER_STATE_PATH, JSON.stringify(state, null, 2));
}

export function appendJsonl(filePath, obj) {
  ensureDirs();
  fs.appendFileSync(filePath, `${JSON.stringify({ ts: new Date().toISOString(), ...obj })}\n`);
}

export function allManifestFiles(manifest) {
  const files = [...(manifest.done?.hero || [])];
  for (const batch of manifest.batches) files.push(...batch.files);
  return files;
}

export function totalManifestCount(manifest) {
  return allManifestFiles(manifest).length;
}

export function fileExistsInOutput(name) {
  return fs.existsSync(path.join(OUT_DIR, name));
}

export function getPendingFiles(manifest, state = null) {
  const skipped = new Set(state?.keeper?.skippedBatches || []);
  const pending = [];
  for (const batch of manifest.batches) {
    if (skipped.has(batch.id)) continue;
    for (const file of batch.files) {
      if (!fileExistsInOutput(file) && !state?.delivered?.[file]?.skipped) {
        pending.push({ batch: batch.id, file, slug: batch.slug });
      }
    }
  }
  return pending;
}

export function syncDeliveredFromDisk(state, manifest) {
  for (const name of allManifestFiles(manifest)) {
    if (fileExistsInOutput(name) && !state.delivered[name]) {
      state.delivered[name] = { source: "pre-existing", at: new Date().toISOString() };
    }
  }
  return state;
}

export function describeFile(filename) {
  if (filename.startsWith("sku-")) {
    const type = filename.match(/-(front|detail|lifestyle|context)\.webp$/)?.[1] || "front";
    const base = filename.replace(/^sku-|-(front|detail|lifestyle|context)\.webp$/g, "");
    return `${base.replace(/-/g, " ")} · ${FILE_HINTS[type]}`;
  }
  if (filename.startsWith("scene-")) {
    return filename.replace(/^scene-|-\d+\.webp$|\.webp$/g, "").replace(/-/g, " ");
  }
  return filename.replace(/\.webp$/, "").replace(/-/g, " ");
}

export function hashFile(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function scanNewPngs(processedSet) {
  if (!fs.existsSync(CODEX_GEN_DIR)) return [];
  const found = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith(".png")) {
        const stat = fs.statSync(full);
        const hash = hashFile(full);
        if (!processedSet.has(hash)) found.push({ path: full, mtime: stat.mtimeMs, hash });
      }
    }
  }

  walk(CODEX_GEN_DIR);
  return found.sort((a, b) => a.mtime - b.mtime);
}

export function appendCoordinationMessage(line) {
  if (!COORDINATION_PATH || !fs.existsSync(COORDINATION_PATH)) return;
  let text = fs.readFileSync(COORDINATION_PATH, "utf8");
  const marker = "## Messages";
  const idx = text.indexOf(marker);
  if (idx === -1) return;
  const insertAt = text.indexOf("\n", idx) + 1;
  const row = `| ${new Date().toISOString().slice(0, 16).replace("T", " ")} | ${line} |\n`;
  text = text.slice(0, insertAt) + row + text.slice(insertAt);
  fs.writeFileSync(COORDINATION_PATH, text);
}

export function buildDirectPrompt(files) {
  const p = CONFIG.prompt || {};
  const lines = [
    `【${p.title || "Codex visual batch"}】`,
    "",
    p.discipline || "PNG only. Broker handles delivery.",
    "",
    ...(p.visualRules || []).map((r) => `- ${r}`),
  ];
  if (p.referenceHint) lines.push(`- ${p.referenceHint}`);
  lines.push("", `Batch ${files.length} images — stop immediately when done:`);
  for (const f of files) {
    lines.push(`- ${f.file.replace(/\.webp$/, "")} — ${describeFile(f.file)}`);
  }
  lines.push("", `Save PNG under ${CODEX_GEN_DIR}`);
  return lines.join("\n");
}

export function buildPromptFromTemplate(files) {
  return buildDirectPrompt(files.slice(0, BATCH_SIZE));
}

export function execProcessInfo() {
  try {
    const out = execSync('pgrep -f "codex exec" 2>/dev/null | head -1', { encoding: "utf8" }).trim();
    if (!out) return null;
    const pid = Number(out);
    const ps = execSync(`ps -p ${pid} -o %cpu=,etime=,state= 2>/dev/null`, { encoding: "utf8" }).trim();
    const [cpu, etime, state] = ps.split(/\s+/);
    return { pid, cpu: parseFloat(cpu) || 0, etime, state };
  } catch {
    return null;
  }
}

export function countDelivered(manifest) {
  return allManifestFiles(manifest).filter((f) => fileExistsInOutput(f)).length;
}

export function writePid(name, pid) {
  ensureDirs();
  fs.writeFileSync(path.join(REPORTS_DIR, `${name}.pid`), String(pid));
}

export function readPid(name) {
  try {
    const pid = Number(fs.readFileSync(path.join(REPORTS_DIR, `${name}.pid`), "utf8"));
    if (!pid) return null;
    process.kill(pid, 0);
    return pid;
  } catch {
    return null;
  }
}

export function maybeReportProgress(manifest, state) {
  if (!PROGRESS_REPORT_PATH) return;
  const total = countDelivered(manifest);
  const goal = totalManifestCount(manifest);
  const every = CONFIG.progressReportEvery ?? 5;
  const lastReport = state.lastReportAt || 0;
  if (total - lastReport < every && total !== goal) return;

  state.lastReportAt = total;
  saveBrokerState(state);

  const body = `# Codex broker progress

Updated: ${new Date().toISOString()}

| Progress | ${total}/${goal} |
| Pending | ${getPendingFiles(manifest, state).length} |

Logs: \`${BROKER_LOG_PATH}\`
`;

  fs.mkdirSync(path.dirname(PROGRESS_REPORT_PATH), { recursive: true });
  fs.writeFileSync(PROGRESS_REPORT_PATH, body);
  appendCoordinationMessage(`@broker progress ${total}/${goal}`);
}

export function codexExecArgs(prompt) {
  const sandbox = CONFIG.codexSandbox || "danger-full-access";
  return [
    "exec",
    "-C",
    CC_BRAIN,
    "--add-dir",
    OUT_DIR,
    "--add-dir",
    ROOT,
    "--skip-git-repo-check",
    "-s",
    sandbox,
    "--dangerously-bypass-approvals-and-sandbox",
    prompt,
  ];
}
