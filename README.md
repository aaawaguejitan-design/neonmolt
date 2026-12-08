# 霓虹虫潮 · NEONMOLT

> 霓虹风格的生存射击（survivor-like）：一根摇杆走位躲虫潮，武器自动开火，升级三选一、羁绊与武器进化，外加无尽和每日挑战。纯 Canvas 前端，单文件离线可跑；附带 Cloudflare Worker + D1 的排行榜后端。

**▶ 在线试玩：<https://aaawaguejitan-design.github.io/neonmolt/>**

A neon survivor-like browser game built with vanilla JS + Canvas, with an optional Cloudflare Workers + D1 leaderboard backend. Single-file build, zh/en i18n, 5 Playwright tests.

## 实机演示

![实机演示（3 秒循环，完整版见 Release）](assets/real-play/neonmolt-preview.webp)

18 秒实机录屏（1080×2400，30fps，带音效）：见 [v1.0.0 Release](https://github.com/aaawaguejitan-design/neonmolt/releases/tag/v1.0.0) 的 `neonmolt-gameplay-1080x2400.mp4`。

## 玩法

- 一根摇杆走位，武器自动攻击；击杀掉经验，靠近自动拾取
- 升级 → **三选一卡牌**：扩散矩阵、多重弹匣、电弧链、伴飞无人机、磁力场、等离子束……
- 武器满级触发**进化**；角色与卡牌之间有**羁绊**，喂好感度解锁专属被动
- 补给站用星币买强化；结算统计最高存活、最多击杀、通关次数
- **无尽模式**：威胁等级逐段递增；**每日挑战**：固定种子，全服同题
- 4 个可操作角色（零 / 绯 / 澪 / 金），中英双语，战绩可生成分享图

## 技术要点

- **原生 JS + Canvas**，零框架、零运行时依赖；`build.py` 把 10 个模块内联成一个 HTML（≈1.2 MB），可直接离线打开或 iframe 嵌入
- 分层清楚：`core.js`（循环/实体/网络/存储）· `data.js`（数值/卡牌/角色）· `render.js` · `ui.js` · `i18n.js`
- 存档与设置走 localStorage；埋点事件先本地排队，再用 `sendBeacon` 批量上报
- **后端**：Cloudflare Worker + D1（`events` / `ranks` 两张表），CORS 开放、按 IP 限流、对成绩做合理性校验（防作弊）；**没配后端时自动降级成纯本地模式**，不影响游玩
- 隐私：只收匿名行为与成绩数据，不收姓名 / 邮箱 / 设备标识（见 [`backend/隐私政策.md`](backend/隐私政策.md)）
- **5 个 Playwright 自动化测试**：回归（中英双语 + 全面板 + 实跑一局）、英文整局、经济实测、后端链路（前端 → mock 后端）、英文版静态检查

## 目录

```
index.html              单文件构建（Pages 入口）
霓虹虫潮.html             同一份构建产物（测试脚本按这个文件名取）
build.py                内联构建 + TapTap 打包
neon-swarm/             源码（index.html + src/*.js）
backend/worker/         Cloudflare Worker + D1 schema
backend/mock_server.py  本地 mock 后端
backend/部署说明.md      从 0 到线上排行榜
tests/                  5 个 Playwright 测试
docs/上架准备-CrazyGames.md   竖屏/包体/SDK 决策/素材清单
assets/covers/          商店封面（16:9 / 2:3 / 1:1）
assets/trailers/        横竖两条预告片
dist/                   TapTap 上传包
```

## 本地运行

```bash
python3 -m http.server 8899
# 打开 http://localhost:8899/

# 重新构建单文件
python3 build.py
```

后端（可选）：部署 Cloudflare Worker + D1，详见 [`backend/部署说明.md`](backend/部署说明.md)。

## 测试

```bash
pip install playwright && playwright install chromium
python3 -m http.server 8899 &     # 在仓库根目录起服务，提供 霓虹虫潮.html
python3 tests/测试-回归.py
python3 tests/测试-经济实测.py
```

## 说明

- CrazyGames 广告 SDK（Full Integration）尚未接入，当前是 **Basic Launch** 形态：无广告、localStorage 存档；上架判断与素材清单见 [`docs/上架准备-CrazyGames.md`](docs/上架准备-CrazyGames.md)
- 角色立绘与商店素材为个人创作，转载 / 商用前请先确认授权

## 更新记录

- **v1.0.0（2026-12-05）首个公开版**：修新手引导崩溃、补商店封面与预告片、中英双语、Cloudflare Worker + D1 排行榜。详见 [CHANGELOG.md](CHANGELOG.md)。

## 更多作品

[BOM Master](https://github.com/aaawaguejitan-design/bom-master) ·
[方块叠叠乐](https://github.com/aaawaguejitan-design/block-stack) ·
[货柜消除大师](https://github.com/aaawaguejitan-design/container-match) ·
[赛博角斗场](https://github.com/aaawaguejitan-design/cyber-arena) ·
[三十岁之前](https://github.com/aaawaguejitan-design/slg-before-thirty) ·
[焊王争霸](https://github.com/aaawaguejitan-design/pcb-solder-sim) ·
[文档双语工坊](https://github.com/aaawaguejitan-design/lingua-doc) ·
[对话实时翻译](https://github.com/aaawaguejitan-design/lingua-talk)
