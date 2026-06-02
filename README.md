# Codex Broker Kit

**防 Codex 大批量任务卡死的经纪人模式编排器** — 微批次派单、PNG 自动捡图转 WebP、stall 检测与重启。

Battle-tested on an 83-image production pipeline (PawTrail DTC, May 2026).

[中文架构说明](docs/zh/ARCHITECTURE.md) · [恢复手册](docs/zh/RECOVER.md)

---

## Why this exists

| Problem | This kit |
|---------|----------|
| 80+ images in one Codex session → context overflow | **Micro-batches** (default 3 images) via `codex exec` |
| Codex renames / converts / reads whole repo | Codex **only emits PNG**; broker handles delivery |
| Stuck GUI thread, no new PNGs | **Keeper** restarts after 5 min stall or CPU idle |
| Duplicate supervisor scripts | **Health monitor** kills legacy workers |

OpenAI’s own compact / Goal Mode / App automations do **not** replace this **queue + harvest** pattern for bulk image generation.

---

## Quick start

```bash
git clone https://github.com/YqqLikeGit/codex-broker-kit.git
cd codex-broker-kit
npm install
cp broker.config.example.json broker.config.json
cp manifest.example.json manifest.json
# Edit manifest.json (your file queue) and broker.config.json (paths, prompt rules)
npm start
```

Check progress:

```bash
npm run status
```

Stuck? 

```bash
npm run recover
```

Stop:

```bash
npm run stop
```

### Use in another project

```bash
node scripts/init-project.mjs /path/to/your-repo
cd /path/to/your-repo
# edit broker.config.json + manifest.json
BROKER_CONFIG=/path/to/your-repo/broker.config.json npm start --prefix /path/to/codex-broker-kit
```

---

## Configuration

`broker.config.json` (see `broker.config.example.json`):

| Field | Meaning |
|-------|---------|
| `manifestPath` | JSON queue of batches and exact output filenames |
| `outputDir` | Where broker writes `.webp` |
| `codexGeneratedDir` | Usually `~/.codex/generated_images` |
| `batchSize` | Images per `codex exec` (default 3) |
| `stallMinutes` | Restart if no new PNG (default 5) |
| `prompt` | Short rules sent to Codex (keep tiny!) |

`manifest.json` — list batches:

```json
{
  "batches": [
    {
      "id": "S01",
      "files": ["scene-a.webp", "scene-b.webp"]
    }
  ]
}
```

---

## Components

| Script | Interval | Role |
|--------|----------|------|
| `scripts/codex-broker.mjs` | 15s | Scan PNG → sharp webp → output |
| `scripts/codex-keeper.mjs` | 20s | Dispatch + stall recovery |
| `scripts/health-monitor.mjs` | 2m | Process health, legacy cleanup |

Logs: `reports/broker-log.jsonl`, `reports/keeper-log.jsonl`

---

## Requirements

- **Node.js 20+**
- **OpenAI Codex CLI** ([Codex app](https://openai.com/codex) or `codex` on PATH)
- **sharp** (installed via `npm install`)

---

## Related official docs

- [Codex non-interactive mode](https://developers.openai.com/codex/noninteractive) (`codex exec`)
- Context compact issues: [openai/codex#14860](https://github.com/openai/codex/issues/14860)

Optional: increase `stream_idle_timeout_ms` in `~/.codex/config.toml` if streams disconnect.

---

## License

MIT © 2026 [YqqLikeGit](https://github.com/YqqLikeGit)
