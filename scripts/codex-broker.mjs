#!/usr/bin/env node
/**
 * Broker: harvest PNG from ~/.codex/generated_images → webp (+ optional avif) → outputDir
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import {
  OUT_DIR,
  ORPHAN_DIR,
  BROKER_LOG_PATH,
  CONFIG,
  loadManifest,
  loadBrokerState,
  saveBrokerState,
  appendJsonl,
  scanNewPngs,
  getPendingFiles,
  syncDeliveredFromDisk,
  appendCoordinationMessage,
  ensureDirs,
  writePid,
  countDelivered,
  maybeReportProgress,
  totalManifestCount,
} from "./broker-shared.mjs";

const INTERVAL_MS = CONFIG.brokerIntervalMs ?? 15_000;
const WEBP_QUALITY = CONFIG.webpQuality ?? 85;
const RESIZE = CONFIG.imageResize || { width: 2400, height: 1600 };

async function convertToWebp(pngPath, webpPath) {
  await sharp(pngPath)
    .resize({ ...RESIZE, fit: "inside", withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toFile(webpPath);
}

async function convertToAvif(webpPath) {
  if (CONFIG.skipAvif) return;
  const avifPath = webpPath.replace(/\.webp$/i, ".avif");
  if (fs.existsSync(avifPath)) return;
  await sharp(webpPath)
    .resize({ width: 1920, withoutEnlargement: true })
    .avif({ quality: 50, effort: 4 })
    .toFile(avifPath);
}

async function tick() {
  const manifest = loadManifest();
  const state = loadBrokerState();
  syncDeliveredFromDisk(state, manifest);

  const processedSet = new Set(Object.keys(state.processedPngs));
  const pngs = scanNewPngs(processedSet).filter((p) => {
    if (!state.startedAt) return true;
    const startMs = Date.parse(state.startedAt);
    return p.mtime >= startMs - 5000;
  });
  const pending = getPendingFiles(manifest, state);
  const goal = totalManifestCount(manifest);

  for (const png of pngs) {
    state.processedPngs[png.hash] = { path: png.path, at: new Date().toISOString() };

    if (pending.length === 0) {
      const orphanName = `${path.basename(png.path, ".png")}-${png.hash.slice(0, 8)}.png`;
      const orphanDest = path.join(ORPHAN_DIR, orphanName);
      fs.copyFileSync(png.path, orphanDest);
      state.orphans.push({ png: png.path, orphan: orphanDest, at: new Date().toISOString() });
      appendJsonl(BROKER_LOG_PATH, { action: "orphan", png: png.path, dest: orphanDest });
      continue;
    }

    const next = pending.shift();
    const webpPath = path.join(OUT_DIR, next.file);

    try {
      await convertToWebp(png.path, webpPath);
      await convertToAvif(webpPath);
      state.delivered[next.file] = { png: png.path, hash: png.hash, batch: next.batch, at: new Date().toISOString() };
      appendJsonl(BROKER_LOG_PATH, { action: "delivered", file: next.file, png: png.path, batch: next.batch });
      appendCoordinationMessage(`@broker delivered ${next.batch} → ${next.file}`);
      console.log(`BROKER delivered ${next.file} ← ${png.path}`);
    } catch (err) {
      appendJsonl(BROKER_LOG_PATH, { action: "error", file: next.file, error: String(err) });
      console.error(`BROKER error ${next.file}:`, err);
    }
  }

  saveBrokerState(state);
  const total = countDelivered(manifest);
  maybeReportProgress(manifest, loadBrokerState());
  const pendingCount = getPendingFiles(manifest, state).length;
  if (pngs.length) {
    console.log(`BROKER tick: +${pngs.length} png · ${total}/${goal} · pending ${pendingCount}`);
  }
}

async function main() {
  ensureDirs();
  writePid("broker", process.pid);
  const state = loadBrokerState();
  if (!state.startedAt) {
    state.startedAt = new Date().toISOString();
    const existing = scanNewPngs(new Set());
    for (const p of existing) {
      state.processedPngs[p.hash] = { path: p.path, at: new Date().toISOString(), seeded: true };
    }
    saveBrokerState(state);
    console.log(`BROKER seeded ${existing.length} existing PNGs`);
  }
  console.log(`BROKER started pid=${process.pid}`);
  await tick();
  setInterval(() => tick().catch((e) => console.error("BROKER fatal:", e)), INTERVAL_MS);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
