# Codex 卡住时恢复

## 自动恢复（推荐）

```bash
npm run recover
# 或
node scripts/codex-recover-now.mjs
```

会：清理旧 `codex exec` → 等待 15s → 启动**一批**新任务。

## 手动：新对话（GUI）

在 Codex App 中 **New thread**，粘贴：

```
忽略旧上下文。你之前可能在超大任务上卡住了。

现在只做 manifest 里当前批次（最多 3–6 张）。
只调用 GPT-image 出 PNG，落在 ~/.codex/generated_images/。
不要扫描仓库、不要转 webp、不要写协调板。做完就停。
```

批次明细以 `manifest.json` 为准。

## 检查流水线

```bash
npm run status
tail -f reports/keeper-log.jsonl
tail -f reports/broker-log.jsonl
```

## 重启栈

```bash
npm run stop
npm start
```
