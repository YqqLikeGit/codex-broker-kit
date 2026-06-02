# Roadmap

## v1.0 (released)

- [x] `codex-broker` PNG harvest + WebP/AVIF
- [x] `codex-keeper` micro-batch dispatch + stall recovery
- [x] `health-monitor` + legacy worker cleanup
- [x] Config-driven `broker.config.json` + `manifest.json`
- [x] `npm start` / `status` / `recover` / `stop`

## v1.1 (planned)

- [ ] Preflight: verify `codex` binary before launch
- [ ] `maxRestartsPerBatch` → skip batch with log entry
- [ ] `naming-aliases.json` for wrong Codex filenames
- [ ] Load prompt from external template file
- [ ] Remove invalid `$schema` reference or ship JSON schema

## v1.2 (planned)

- [ ] Auto-generate `next-task.md` for manual Codex.app users
- [ ] Optional `onBatchComplete` shell hook
- [ ] CI smoke test + GitHub Action
- [ ] OpenClaw `openai-codex-operator` skill bundled

Contributions welcome via issues and PRs.
