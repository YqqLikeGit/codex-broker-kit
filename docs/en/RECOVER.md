# Recovery guide (English)

## Automatic (broker stack running)

```bash
npm run recover
```

This kills stale `codex exec` processes, waits 15 seconds, and launches **one** fresh micro-batch.

## Manual — Codex.app / GUI

1. Click **Stop** on the stuck run.
2. **New thread** (same folder is fine).
3. Paste:

```
Ignore previous context. You may have stalled on a large batch.

Complete ONLY the next 2–3 images from my list. Call GPT-image only.
Do not scan the repo, convert formats, or rename files.
Stop immediately when this micro-batch is done.
```

4. Provide **only** the next filenames and style notes— not the full 10-image brief again.

## Manual — restart the stack

```bash
npm run stop
npm start
npm run status
```

## Optional Codex CLI tuning

In `~/.codex/config.toml`:

```toml
stream_idle_timeout_ms = 900000
```

Helps stream disconnects during long runs; does not replace micro-batching.

## Inspect logs

```bash
tail -20 reports/keeper-log.jsonl
tail -20 reports/broker-log.jsonl
```

Look for `launch`, `cooldown`, `delivered`, `stuck`.
