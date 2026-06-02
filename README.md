# Codex Broker Kit

<p align="center">
  <strong>Broker-mode orchestration for OpenAI Codex bulk image generation</strong><br>
  <strong>OpenAI Codex 大批量出图 · 防卡死经纪人模式编排器</strong>
</p>

<p align="center">
  <a href="#english">English</a> ·
  <a href="#中文">中文</a> ·
  <a href="docs/en/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/zh/ARCHITECTURE.md">架构</a>
</p>

---

Production-tested on an **83-image** e-commerce pipeline (May 2026).  
曾在 **83 张** 电商视觉流水线上跑通全队列。

| | |
|---|---|
| **Problem 问题** | Codex stalls on large batches (context overflow, “Thinking…” forever, no new PNGs) |
| **Solution 解法** | Codex only emits PNG → **broker** harvests & converts → **keeper** micro-batches & auto-restart |
| **License** | MIT |

---

<a id="english"></a>

## English

### What is this?

**Codex Broker Kit** is a small Node.js orchestration layer around the [OpenAI Codex](https://openai.com/codex) CLI / app. It solves a pattern we hit repeatedly in production:

> You ask Codex to generate **many images in one chat** (10, 40, 80+).  
> After a few images, the UI shows **“Thinking…” for minutes**, compact may fail, and the thread never finishes.

This kit does **not** patch Codex internals. It changes **how you run the job**:

1. **Micro-batches** — keeper launches `codex exec` with **3 images per run** (configurable).
2. **Separation of concerns** — Codex only calls GPT-image and drops PNGs under `~/.codex/generated_images/`.
3. **Broker delivery** — a daemon renames, converts to WebP/AVIF, and writes to your `outputDir` per `manifest.json`.
4. **Stall recovery** — if no new PNG for 5 minutes (or CPU looks dead), keeper kills `codex exec`, cools down, and spawns a **fresh** session.

### Who is it for?

| Good fit | Not ideal for |
|----------|----------------|
| Bulk product / scene image generation | Single-file code fixes |
| DTC sites, catalogs, design exploration (e.g. 10 style variants) | One-off screenshots |
| Teams running Codex overnight | Replacing Codex’s built-in compact / Goal Mode |

### Typical failure you’ve seen

Your friend asks Codex for **10 cocktail style images in one thread**. Four appear, then **“Thinking…” for 5+ minutes**. That is exactly the failure mode this kit prevents—by never asking for 10 in one session.

### Architecture (30 seconds)

```
manifest.json          broker.config.json
      │                        │
      ▼                        ▼
┌──────────┐   PNG    ┌─────────────┐   webp    ┌───────────┐
│  Codex   │ ───────► │ codex-broker│ ────────► │ outputDir │
│ (images) │ ~/.codex │  every 15s  │  manifest │           │
└──────────┘          └─────────────┘           └───────────┘
      ▲
      │ codex exec, ≤ batchSize images
┌─────────────┐
│ codex-keeper│  stall? → pkill → cooldown → new exec
└─────────────┘
```

Details: [docs/en/ARCHITECTURE.md](docs/en/ARCHITECTURE.md)

### Requirements

- **macOS** (tested; paths default to Codex.app bundle)
- **Node.js 20+**
- **OpenAI Codex** CLI (`codex --version`) or Codex.app
- **npm** → installs `sharp` for image conversion

### Quick start

```bash
git clone https://github.com/YqqLikeGit/codex-broker-kit.git
cd codex-broker-kit
npm install

cp broker.config.example.json broker.config.json
cp manifest.example.json manifest.json

# Edit manifest.json: your exact output filenames, batch by batch
# Edit broker.config.json: paths, prompt rules, batchSize

npm start          # broker + keeper + health-monitor (background)
npm run status     # progress
npm run recover    # manual restart if stuck
npm run stop       # stop all daemons
```

### manifest.json (queue)

The manifest is the **source of truth**. Each file name must match what your site/build expects.

```json
{
  "rule": "ONE batch per Codex session. Max 6 files. Then stop.",
  "batches": [
    {
      "id": "STYLES01",
      "files": [
        "cocktail-style-01-white.webp",
        "cocktail-style-02-grey.webp",
        "cocktail-style-03-dark.webp"
      ]
    }
  ]
}
```

**Example:** 10 cocktail styles → split into **4 batches** (3+3+3+1), not one Codex message.

### broker.config.json (highlights)

| Field | Description |
|-------|-------------|
| `outputDir` | Final WebP/AVIF destination |
| `codexGeneratedDir` | Usually `~/.codex/generated_images` |
| `batchSize` | Images per `codex exec` (default **3**) |
| `stallMinutes` | Restart if no new PNG (default **5**) |
| `cpuDeadSeconds` | Low CPU + long runtime → treat as stuck (default **180**) |
| `prompt` | **Short** rules only—large prompts recreate the context problem |
| `coordinationPath` | Optional: append rows to a team `COORDINATION.md` |
| `progressReportPath` | Optional: write a progress markdown for humans |

Full example: [broker.config.example.json](broker.config.example.json)

### Components

| Process | Interval | Role |
|---------|----------|------|
| `codex-broker.mjs` | 15s | Scan new PNGs → resize → WebP (+ optional AVIF) → assign next pending filename |
| `codex-keeper.mjs` | 20s | Dispatch `codex exec`, enforce single session, detect stall |
| `health-monitor.mjs` | 2m | Broker/keeper alive; kill legacy supervisor scripts |
| `codex-recover-now.mjs` | CLI | Immediate kill + relaunch one batch |

Logs: `reports/broker-log.jsonl`, `reports/keeper-log.jsonl`

### Use inside another repo

```bash
git clone https://github.com/YqqLikeGit/codex-broker-kit.git ~/tools/codex-broker-kit
node ~/tools/codex-broker-kit/scripts/init-project.mjs /path/to/your-site
# Creates broker.config.json + manifest.json in your site
cd /path/to/your-site
# edit configs, then:
BROKER_CONFIG=/path/to/your-site/broker.config.json npm start --prefix ~/tools/codex-broker-kit
```

### When Codex GUI still stalls (without this kit)

1. **Stop** the run, **New thread**, do not resend the full history.
2. Ask for **at most 2–3 images**, then stop.
3. Optional `~/.codex/config.toml`: `stream_idle_timeout_ms = 900000` ([community workaround](https://github.com/openai/codex/issues/14860)).

Recovery guide: [docs/en/RECOVER.md](docs/en/RECOVER.md) · [docs/zh/RECOVER.md](docs/zh/RECOVER.md)

### FAQ

**Q: Is this an official OpenAI product?**  
A: No. Community orchestration; MIT license.

**Q: Does it fix compact / context errors inside Codex?**  
A: It **avoids** them by keeping each `codex exec` prompt small and restarting stale processes.

**Q: Windows / Linux?**  
A: Primarily macOS today. Linux may work if `codex` path and `~/.codex/generated_images` match. PRs welcome.

**Q: v1.0 vs “perfect”?**  
A: v1.0 ships the **production core** (broker + keeper + health). Naming aliases, GUI nudge files, and project-specific integrate hooks are roadmap items—see [docs/en/ROADMAP.md](docs/en/ROADMAP.md).

### Related links

- [Codex non-interactive mode](https://developers.openai.com/codex/noninteractive) (`codex exec`)
- [openai/codex#14860](https://github.com/openai/codex/issues/14860) — compact / stream timeout discussion

### License

MIT © 2026 [YqqLikeGit](https://github.com/YqqLikeGit)

---

<a id="中文"></a>

## 中文

### 这是什么？

**Codex Broker Kit** 是一套围绕 [OpenAI Codex](https://openai.com/codex) 的轻量 **Node.js 编排工具**，解决我们在生产里反复遇到的情况：

> 在一个对话里让 Codex **连续出很多张图**（10 张、40 张、80+ 张）。  
> 往往出到第 3～5 张后，界面长时间 **「正在思考」**，上下文压缩可能失败，线程再也跑不完。

本工具 **不修改** Codex 内核，而是改 **任务怎么拆**：

1. **微批次** — keeper 每次用 `codex exec` 只派 **3 张图**（可配置）。
2. **职责分离** — Codex **只负责出 PNG**，落在 `~/.codex/generated_images/`。
3. **经纪人捡图** — broker 按 `manifest.json` **精确文件名** 转 WebP/AVIF 写到 `outputDir`。
4. **卡死恢复** — **5 分钟**无新 PNG（或 CPU 长期接近 0）→ 杀掉 `codex exec` → 冷却 → **新会话**再派单。

### 适合谁？

| 适合 | 不太需要 |
|------|----------|
| 电商 / 场景 / SKU 批量出图 | 改一两个代码文件 |
| 一次要多种风格样张（如 10 款鸡尾酒图） | 偶尔一张图 |
| 通宵跑图、要少盯盘 | 替代 Codex 官方 compact |

### 你朋友那种「5 分钟还在思考」

一次对话要 **10 张风格图**，出了 4 张后卡住 —— 就是典型场景。  
正确做法是 **manifest 拆 4 批**（例如 3+3+3+1），而不是一条消息「给我 10 张」。

### 架构（30 秒看懂）

```
manifest.json          broker.config.json
      │                        │
      ▼                        ▼
┌──────────┐   PNG    ┌─────────────┐   webp    ┌───────────┐
│  Codex   │ ───────► │ codex-broker│ ────────► │ outputDir │
│ 只出图   │ ~/.codex │  每 15 秒   │ 按清单命名 │           │
└──────────┘          └─────────────┘           └───────────┘
      ▲
      │ codex exec，每批 ≤ batchSize 张
┌─────────────┐
│ codex-keeper│  卡住 → 杀进程 → 冷却 → 新 exec
└─────────────┘
```

详细说明：[docs/zh/ARCHITECTURE.md](docs/zh/ARCHITECTURE.md)

### 环境要求

- **macOS**（当前主要测试环境；默认 Codex.app 路径）
- **Node.js 20+**
- 已安装 **OpenAI Codex**（`codex --version` 或 Codex 应用）
- **npm install** 会安装 `sharp` 做图片转换

### 快速开始

```bash
git clone https://github.com/YqqLikeGit/codex-broker-kit.git
cd codex-broker-kit
npm install

cp broker.config.example.json broker.config.json
cp manifest.example.json manifest.json

# 编辑 manifest.json：每张图的精确输出文件名、分批
# 编辑 broker.config.json：路径、出图规范、每批张数

npm start          # 后台启动 broker + keeper + health
npm run status     # 查看进度
npm run recover    # 卡住时手动恢复
npm run stop       # 停止全部守护进程
```

### manifest.json（任务队列）

清单是 **唯一真相源**。文件名必须和网站/工程里引用的一致。

```json
{
  "rule": "每个 Codex 会话只做一个批次，最多 6 张，做完就停",
  "batches": [
    {
      "id": "STYLES01",
      "files": [
        "cocktail-style-01-white.webp",
        "cocktail-style-02-grey.webp",
        "cocktail-style-03-dark.webp"
      ]
    }
  ]
}
```

**举例：** 10 种鸡尾酒风格 → 拆 **4 个 batch**（3+3+3+1），不要一条对话要 10 张。

### broker.config.json（常用项）

| 字段 | 说明 |
|------|------|
| `outputDir` | 最终 WebP/AVIF 输出目录 |
| `codexGeneratedDir` | 一般为 `~/.codex/generated_images` |
| `batchSize` | 每次 `codex exec` 派几张（默认 **3**） |
| `stallMinutes` | 多少分钟无新 PNG 则重启（默认 **5**） |
| `cpuDeadSeconds` | 长时间低 CPU 视为假死（默认 **180**） |
| `prompt` | 发给 Codex 的 **短** 规范，太长会重蹈上下文覆辙 |
| `coordinationPath` | 可选：往团队 `COORDINATION.md` 写一行日志 |
| `progressReportPath` | 可选：写给人看的进度 Markdown |

完整示例：[broker.config.example.json](broker.config.example.json)

### 组件说明

| 进程 | 周期 | 作用 |
|------|------|------|
| `codex-broker.mjs` | 15s | 扫描新 PNG → 缩放 → WebP（可选 AVIF）→ 按 pending 队列命名落盘 |
| `codex-keeper.mjs` | 20s | 派发 `codex exec`、保证单会话、检测卡死并重启 |
| `health-monitor.mjs` | 2m | 看 broker/keeper 是否存活；清理旧版 supervisor |
| `codex-recover-now.mjs` | 命令行 | 立即杀进程并重新派一批 |

日志：`reports/broker-log.jsonl`、`reports/keeper-log.jsonl`

### 接到你自己的项目

```bash
git clone https://github.com/YqqLikeGit/codex-broker-kit.git ~/tools/codex-broker-kit
node ~/tools/codex-broker-kit/scripts/init-project.mjs /path/to/你的项目
cd /path/to/你的项目
# 改好 broker.config.json、manifest.json 后：
BROKER_CONFIG=/path/to/你的项目/broker.config.json npm start --prefix ~/tools/codex-broker-kit
```

### 没用本工具时，GUI 仍卡住了怎么办？

1. 点 **停止**，**新开对话**，不要带全文历史。
2. 每次只说 **最多 2～3 张**，做完就停。
3. 可在 `~/.codex/config.toml` 加 `stream_idle_timeout_ms = 900000`（[社区方案](https://github.com/openai/codex/issues/14860)）。

恢复手册：[docs/zh/RECOVER.md](docs/zh/RECOVER.md) · [docs/en/RECOVER.md](docs/en/RECOVER.md)

### 常见问题

**问：是 OpenAI 官方的吗？**  
答：不是，社区编排工具，MIT 协议。

**问：能修 Codex 内部的 compact 失败吗？**  
答：通过 **小 prompt + 重启进程** 尽量 **避免** 触发，而不是改内核。

**问：Windows 能用吗？**  
答：当前以 macOS 为主；Linux 若路径一致可试，欢迎 PR。

**问：叫「完美版」吗？**  
答：v1.0 是 **生产验证过的 broker+keeper 核心**；错名映射、自动写「下一条任务」等见 [路线图](docs/zh/ROADMAP.md)。

### 相关链接

- [Codex 非交互模式](https://developers.openai.com/codex/noninteractive)
- [openai/codex#14860](https://github.com/openai/codex/issues/14860) — 上下文压缩 / 断流讨论

### 许可

MIT © 2026 [YqqLikeGit](https://github.com/YqqLikeGit)
