# 架构说明

## 问题

OpenAI Codex 在**大批量、长上下文**任务（例如一次生成 80+ 张图）时容易：

- 上下文窗口撑满后 **compact 失败**
- GUI 线程假死、无新产出
- Agent 误读整份 COORDINATION，越跑越卡

## 解法：经纪人模式（Broker Mode）

```
┌─────────────┐     PNG      ┌──────────────┐    webp/avif   ┌────────────┐
│ Codex       │ ──────────► │ codex-broker │ ─────────────► │ outputDir  │
│ (只出图)    │  ~/.codex/  │  15s 扫描    │   按 manifest  │            │
└─────────────┘             └──────────────┘                └────────────┘
       ▲
       │ codex exec 微批次 prompt (≤3 张)
┌──────────────┐
│ codex-keeper │  5min 无 PNG / CPU 假死 → 杀进程 + 冷却重启
└──────────────┘
```

### 角色分工

| 组件 | 职责 |
|------|------|
| **manifest.json** | 队列真相源：批次 ID、精确文件名、顺序 |
| **broker** | 捡 PNG、sharp 转 webp、写入 outputDir、记日志 |
| **keeper** | 派单 `codex exec`、检测 stall、保证**单会话** |
| **health-monitor** | broker/keeper 存活、清理旧 supervisor 进程 |

### 微批次纪律

- 每批默认 **3 张**（`batchSize`）
- 单会话最多 **6 张**（manifest `rule` 文案约束）
- Codex **禁止**自己命名、转格式、写协调板

## 与官方能力的关系

本 kit **不替代** OpenAI 的 context compact，而是通过**任务拆分**避免触发 compact。配合：

- 卡住时 **New thread**（见 `RECOVER.md`）
- `~/.codex/config.toml` 可调 `stream_idle_timeout_ms`（社区 workaround）

## 生产验证

源自 PawTrail 独立站 83 张视觉流水线（2026-05），broker + keeper 跑通全队列。
