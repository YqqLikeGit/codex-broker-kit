# Codex Broker Kit

> 完整中英文说明请阅读主文档：**[README.md](README.md)**（含 English + 中文全文、FAQ、快速开始）。

## 快速链接

| 文档 | 说明 |
|------|------|
| [README.md](README.md) | **主文档**（中英双语） |
| [docs/zh/ARCHITECTURE.md](docs/zh/ARCHITECTURE.md) | 架构 |
| [docs/zh/RECOVER.md](docs/zh/RECOVER.md) | 卡住恢复 |
| [docs/zh/ROADMAP.md](docs/zh/ROADMAP.md) | 路线图 |
| [manifest.example-cocktail.json](manifest.example-cocktail.json) | 10 张风格图拆 4 批示例 |

## 一句话

Codex 只出 PNG，broker 自动捡图转 WebP，keeper 每批 3 张并卡死重启 —— 解决「一次要 10/80 张图就一直在思考」。

## 安装

```bash
git clone https://github.com/YqqLikeGit/codex-broker-kit.git
cd codex-broker-kit && npm install
cp broker.config.example.json broker.config.json
cp manifest.example.json manifest.json
npm start
```

仓库：https://github.com/YqqLikeGit/codex-broker-kit
