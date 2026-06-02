# Codex 卡住时恢复（中文）

## 已跑 broker 栈（推荐）

```bash
npm run recover
```

会清理僵死的 `codex exec`，等待 15 秒，再启动 **一批** 新任务。

## 手动：Codex 应用 / GUI

1. 点 **停止**。
2. **新开对话**（工作目录可不变）。
3. 粘贴：

```
忽略上文。你可能在大批量出图上卡住了。

只完成清单里接下来的 2～3 张。只调用 GPT-image。
不要扫仓库、不要转格式、不要改名。
本微批次做完立刻停止。
```

4. 只给 **下一批** 的文件名和风格要点，不要再次粘贴「一共 10 张」的全文需求。

## 重启整条流水线

```bash
npm run stop
npm start
npm run status
```

## 可选：调 Codex CLI 超时

`~/.codex/config.toml`：

```toml
stream_idle_timeout_ms = 900000
```

缓解长任务断流；**不能替代**微批次。

## 看日志

```bash
tail -20 reports/keeper-log.jsonl
tail -20 reports/broker-log.jsonl
```

关注 `launch`、`cooldown`、`delivered`、`stuck`。

## 10 张图怎么拆批（鸡尾酒示例）

| 批次 | 张数 |
|------|------|
| STYLES01 | 3 |
| STYLES02 | 3 |
| STYLES03 | 3 |
| STYLES04 | 1 |

参考：[manifest.example-cocktail.json](../../manifest.example-cocktail.json)
