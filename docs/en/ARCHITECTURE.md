# Architecture (English)

## Problem statement

OpenAI Codex excels at multi-step coding and image generation, but **monolithic sessions** break down when you ask for dozens of assets in one thread:

| Symptom | Likely cause |
|---------|----------------|
| UI stuck on “Thinking…” | Waiting on image API, failed compact, or dead stream |
| No new files for 5+ minutes | Stale `codex exec` or GUI thread |
| Wrong filenames | Agent improvises names instead of your catalog |
| Context errors near 200k+ tokens | Remote compact timeout ([issue #14860](https://github.com/openai/codex/issues/14860)) |

## Design: Broker Mode

**Principle:** Codex is a **PNG printer**. Everything else is deterministic automation.

### Data flow

1. Human or CI edits `manifest.json` — ordered batches, **exact** output filenames.
2. **Keeper** picks the next pending files (≤ `batchSize`), builds a **short** prompt from `broker.config.json`, spawns detached `codex exec`.
3. Codex writes PNGs under `codexGeneratedDir` (default `~/.codex/generated_images`).
4. **Broker** polls every 15s, hashes PNGs to avoid duplicates, converts with `sharp`, writes WebP to `outputDir`, marks delivered in `broker-state.json`.
5. **Health monitor** ensures broker/keeper PIDs exist and kills legacy `codex-supervisor` / `codex-dispatch` if they respawn.

### Stall detection (keeper)

| Signal | Action |
|--------|--------|
| No `codex exec` running | Schedule launch after cooldown |
| Running > `stallMinutes` and no PNG newer than launch | `pkill codex exec` → cooldown → new exec |
| CPU &lt; 0.5% for > `cpuDeadSeconds` while exec alive | Same (reasoning models can idle before image API) |

Cooldown defaults to **15s** to avoid 22 duplicate `codex exec` processes (a failure mode we hit in production).

### State files

| File | Purpose |
|------|---------|
| `reports/broker-state.json` | Processed PNG hashes, delivered map, keeper launch times |
| `reports/broker-mode.lock` | Signals broker mode; legacy scripts should exit |
| `reports/broker-log.jsonl` | Append-only audit trail |

### What we intentionally do not do (v1.0)

- Replace OpenAI compact
- Auto-skip batches after N failures (planned)
- Rename alias table for wrong Codex filenames (planned)
- GUI “nudge” markdown for manual Codex.app users (use RECOVER.md templates)

## Production reference

Built for PawTrail DTC: **83 WebP** assets, 18 SKUs × 4 angles + scenes, May 2026. Broker + keeper completed the queue with Owner **zero** manual coordination.
