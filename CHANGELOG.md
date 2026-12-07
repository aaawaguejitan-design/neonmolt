# 更新记录

## v1.0.0 · 2026-12-05 —— 首个公开版

### 修复
- **新手引导崩溃**：`neon-swarm/src/ui.js` 里 `showTutorial(T)` 的参数名遮蔽了全局翻译函数 `T()`，开局就抛 `TypeError: T is not a function`，5 步引导完全显示不出来。参数改名 `tut`，完整实跑 120 步（30 秒游戏时间）0 报错、0 警告。
- 分享战绩图文件名 `neonswarm.png` → `neonmolt-record.png`。

### 新增
- **中英双语**：全工程文案走 `i18n.js`；为兼容老存档，`localStorage` key 与埋点前缀保留 `neonswarm_*`。
- **商店封面 ×3**（16:9 / 2:3 / 1:1），满足 CrazyGames 强制要求。
- **预告片 ×2**（横版 1920×1080 / 竖版 1080×1620）。
- **跨玩家排行榜后端**：Cloudflare Worker + D1（`events` / `ranks` 两张表），按 IP 限流 + 成绩合理性校验；未部署时自动降级为纯本地模式。

### 已知限制
- CrazyGames 广告 SDK（Full Integration）尚未接入，当前是 **Basic Launch** 形态：无广告、localStorage 存档。
- 排行榜与埋点需要自行部署后端才生效（见 `backend/部署说明.md`）。

## 下载

- 单文件网页：仓库根目录 `index.html`（≈1.2 MB，离线可玩）
- TapTap 上传包：`dist/霓虹虫潮-taptap.zip`
