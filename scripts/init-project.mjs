#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.resolve(process.argv[2] || process.cwd());

function copyIfMissing(src, dest) {
  if (fs.existsSync(dest)) {
    console.log(`skip (exists): ${dest}`);
    return false;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  console.log(`created: ${dest}`);
  return true;
}

fs.mkdirSync(target, { recursive: true });
copyIfMissing(path.join(KIT, "broker.config.example.json"), path.join(target, "broker.config.json"));
copyIfMissing(path.join(KIT, "manifest.example.json"), path.join(target, "manifest.json"));

const cfgPath = path.join(target, "broker.config.json");
if (fs.existsSync(cfgPath)) {
  const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
  cfg.projectRoot = ".";
  cfg.outputDir = cfg.outputDir || "output/codex-images";
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
}

console.log(`
Initialized Codex Broker Kit in:
  ${target}

Next:
  cd "${target}"
  cp -n broker.config.example.json broker.config.json  # if needed
  npm install --prefix "${KIT}"  # or npm install in kit dir
  edit manifest.json + broker.config.json
  BROKER_CONFIG="${path.join(target, "broker.config.json")}" npm run start --prefix "${KIT}"
`);
