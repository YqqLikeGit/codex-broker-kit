# 架构说明（中文）

## 问题从哪来

Codex 很适合多步编码和出图，但在 **一个对话里要太多张图** 时容易崩：

| 现象 | 常见原因 |
|------|----------|
| 界面一直「正在思考」 | 在等 image API、compact 失败、或流已断 |
| 5 分钟以上没有新文件 | `codex exec` 或 GUI 线程已僵死 |
| 文件名乱起 | Agent 自创 `sku-xxx-01` 而非你清单里的名字 |
| 上下文接近上限报错 | 远程 compact 超时（[issue #14860](https://github.com/openai/codex/issues/14860)） |

**典型案例：** 一次要 10 张鸡尾酒风格图，出到第 4 张后卡住 —— 不是电脑坏了，是 **会话任务过大**。

## 设计：经纪人模式（Broker Mode）

**原则：** Codex = **PNG 打印机**；命名、转格式、队列、重启 = **确定性脚本**。

### 数据流

1. 人或用 CI 维护 `manifest.json`：批次 ID、**精确**输出文件名、顺序。
2. **Keeper** 取下一批 pending（≤ `batchSize`），用 `broker.config.json` 拼 **短** prompt，后台 `codex exec`。
3. Codex 把 PNG 写到 `codexGeneratedDir`（默认 `~/.codex/generated_images`）。
4. **Broker** 每 15 秒扫描，按 hash 去重，`sharp` 转 WebP 写入 `outputDir`，更新 `broker-state.json`。
5. **Health** 检查 broker/keeper 进程；若旧版 `codex-supervisor` 被误启动则杀掉。

### Keeper 如何判断「卡死」

| 信号 | 动作 |
|------|------|
| 没有 `codex exec` 在跑 | 冷却后派新一批 |
| 运行超过 `stallMinutes` 且 launch 后无新 PNG | `pkill` → 冷却 → 新 exec |
| CPU 长期 &lt; 0.5% 且超过 `cpuDeadSeconds` | 同上（超高推理模型出图前会长时间空闲） |

生产环境曾出现 **22 个** 残留 `codex exec`，因此默认冷却 **15 秒** 且同时只保留单会话派单。

### 状态文件

| 文件 | 作用 |
|------|------|
| `reports/broker-state.json` | 已处理 PNG hash、已交付文件、keeper 启动时间 |
| `reports/broker-mode.lock` | 标记经纪人模式；旧脚本应退出 |
| `reports/broker-log.jsonl` | 只追加审计日志 |

### v1.0 刻意不做的

- 不替代 OpenAI 官方 compact
- 批次失败 N 次后自动跳过（计划中）
- Codex 错名 → 正名的 alias 表（计划中）
- 自动写「发给 Codex 的下一条」给人复制（见 RECOVER 模板）

## 生产验证

PawTrail 独立站：**83 张 WebP**，18 SKU × 4 视角 + 场景图，2026-05。Broker + keeper 跑完全队列，Owner **零** 手工协调。

## 和官方能力的关系

| 官方能力 | 本 kit |
|----------|--------|
| Context compact | 用微批次 **规避**，不修补 |
| `codex exec` 非交互 | Keeper **自动**调用 |
| Codex App Automations | 面向定时任务；不负责 PNG→清单文件名流水线 |
| Goal Mode | 偏目标跟踪；不负责捡图交付 |
