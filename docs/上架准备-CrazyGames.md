# NEONMOLT · CrazyGames 上架准备

> 结论先行：**竖屏可接受、包体远低于门槛，技术上能上。**
> 但有两件事接手方做不了、必须用户本人拍板：SDK 广告接入（涉及收款）、隐私政策联系方式。

---

## 一、上架前"三确认"——已联网查证（2026-12-04）

来源：CrazyGames 官方文档 https://docs.crazygames.com/requirements/technical/

| 交接单疑虑 | 官方结论 | 我们状态 |
|---|---|---|
| **竖屏是否被接受** | ✅ **接受**。官方原文："We allow vertical/portrait games to be published, especially if they are mobile friendly, either with displaying black bars or background images around on the sides." 但**桌面端需可横屏游玩**——竖屏将以两侧黑边/背景呈现。 | 游戏是固定 720 逻辑宽竖屏，桌面显示两侧黑边即可，符合要求。提交时把 supported orientation 设为 `portrait`。 |
| **广告 SDK** | Basic Launch **不允许广告**（即使集成也会被禁用）；Full Integration 才可用广告与存档 Data module。 | 见下方"SDK 集成决策"。 |
| **iframe 存档可靠性** | CrazyGames 在 iframe 运行；官方提供 **Data module** 用于存档（Full Integration）。Basic 可用 localStorage，但第三方 cookie 限制可能导致 Safari 丢失。 | 见下方"存档建议"。 |

**额外确认的技术门槛（均已满足）：**
- 初始下载 ≤50MB（移动首页 ≤20MB）：我们 **778 KB** ✅ 远超门槛
- 文件数 ≤1500：我们 10 个 JS + index.html ✅
- 相对路径：build.py 全内联，无外部资源 ✅
- `user-select:none` CSS：已有 ✅
- 隐私政策提示：**已加**（游戏内设置 → 隐私政策面板）✅
- iOS 音频切后台恢复：**已加**（touchend/click 常驻 resume 监听）✅

---

## 二、SDK 集成决策（需用户拍板）

| 方案 | 能做什么 | 代价 |
|---|---|---|
| **Basic Launch**（推荐先走这个） | 无需 SDK，直接上传 zip；可上架、可获流量分成 | 不能放广告；存档用 localStorage（Safari 可能丢） |
| **Full Integration** | 可加广告（复活/双倍结算）、Data module 存档、用户模块 | 需接入 CrazyGames SDK，工作量 +1~2 天 |

**建议**：先用 Basic Launch 上线拿到真实玩家和埋点数据（这才是交接单说的"最该回答的问题：有没有人玩"）。广告 SDK 等有流量后再补。

> 广告接入点（若后续做 Full）：复活（`finish(false)` 前弹激励视频）、双倍结算（`showOver` 时弹）。**不要在战斗中途弹**（交接单明确要求）。

---

## 三、存档建议

- Basic Launch 阶段：localStorage 足够（国内测试版已用此方案）。
- 若 Safari 丢档投诉增多：升级到 Full Integration + Data module。
- 真机必须实测：iOS Safari / 安卓低端机 / CrazyGames iframe 内跨会话是否保留存档（见"需用户做的事"）。

---

## 四、商店页素材缺口（交接单指出）

| 素材 | 状态 |
|---|---|
| 角色辨识卡（4 张 900×1350） | ✅ 已有 |
| 游戏截图（6 张：主菜单/Boss战/补给站/每日挑战/战绩分享/排行榜） | ✅ 已有（在上架素材包） |
| 胶囊图（capsule art） | ❌ 缺 |
| 预告片（trailer） | ❌ 缺 |
| 商店短描述 / AI 披露文案 | ✅ 已有（见 `霓虹虫潮-商店页文案与AI披露.md`） |

> 截图注意：三关只靠色调区分，挑选时优先用**补给站、每日挑战、战绩分享**这三张（最能体现玩法差异化），不要用容易和竞品撞脸的纯战斗画面。

---

## 五、上架操作步骤（用户本人执行）

1. 注册 CrazyGames 开发者账号：https://developer.crazygames.com
2. 上传 `霓虹虫潮-taptap.zip`（或单文件版），平台自动校验 HTML5 结构
3. 填 Game Info：标题 `NEONMOLT`、短描述/长描述（用商店页文案）
4. **自查 `NEONMOLT` 是否重名**（交接单要求；本轮未联网复查）
5. 配置 supported orientation = portrait
6. 提交审核，等通过
7. 通过后填埋点后端地址（见 `后端/部署说明.md`）并重新构建上传

---

## 六、需要用户本人做的事（接手方做不了）

1. 注册 CrazyGames / itch.io / Cloudflare / GitHub 免费账号
2. 决定 Basic vs Full Integration（广告 SDK 涉及收款信息）
3. **真机测试**：iOS Safari、安卓低端机、CrazyGames iframe 内 —— 存档是否跨会话保留、音频是否正常、性能是否流畅
4. 隐私政策里的联系邮箱（`后端/隐私政策.md` 里目前是占位 `your-email@example.com`）替换为真实邮箱
5. 上架前自查 NEONMOLT 各平台重名
