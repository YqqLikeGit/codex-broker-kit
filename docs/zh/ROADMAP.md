# 路线图

## v1.0（已发布）

- [x] `codex-broker` 捡 PNG + WebP/AVIF
- [x] `codex-keeper` 微批次派单 + 卡死恢复
- [x] `health-monitor` + 清理旧版监护脚本
- [x] `broker.config.json` + `manifest.json` 配置化
- [x] `npm start` / `status` / `recover` / `stop`

## v1.1（计划）

- [ ] 启动前检查 `codex` 是否可用
- [ ] `maxRestartsPerBatch` 超限则跳过该批
- [ ] `naming-aliases.json` 错名自动映射
- [ ] 从外部模板文件加载 prompt
- [ ] 补全 JSON Schema 或移除无效 `$schema`

## v1.2（计划）

- [ ] 自动生成给人看的 `next-task.md`
- [ ] 可选 `onBatchComplete` 钩子脚本
- [ ] CI 冒烟测试
- [ ]  bundled OpenClaw skill

欢迎 Issue / PR。
