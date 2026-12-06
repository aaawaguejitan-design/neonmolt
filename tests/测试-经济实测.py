# -*- coding: utf-8 -*-
"""NEONMOLT 经济实测：纯逻辑 step 驱动，跳过渲染，快速跑完整一局"""
from playwright.sync_api import sync_playwright
import json, sys

URL = 'http://localhost:8899/霓虹虫潮.html'
RUNS = int(sys.argv[1]) if len(sys.argv) > 1 else 3

DRIVE = r"""
() => {
  const g = window.__game;
  const N = window.N;
  const FIXED = 1/60;
  g.store.tutDone = true;
  g.startRun(0, {});
  g.tut = null;

  let snap = null;
  const orig = g.openSupply.bind(g);
  g.openSupply = function () {
    orig();
    const costs = N.SUPPLY.map(s => s.cost[0]);
    const goldAtOpen = g.gold;
    // 真实尝试购买全部4项，统计实际成功数（验证限购）
    let bought = [];
    for (const it of g.supplyItems.slice()) {
      const before = g.supplyBuyCount || 0;
      const ok = g.buySupply(it.id);
      if (ok && (g.supplyBuyCount||0) > before) bought.push(it.id);
    }
    snap = { goldAtOpen, goldAfter:g.gold, goldEarned:g.goldEarned, costs,
             actuallyBought:bought.length, boughtIds:bought,
             time:Math.round(g.time), state:g.state,
             bossKills:g.bossKilled, kills:g.player?g.player.kills:null };
  };

  let steps = 0;
  const MAX = 60 * 420; // 最多 420 秒游戏时间
  while (steps < MAX) {
    if (g.supplyOpen) break;
    if (g.state === 'over' || g.state === 'menu') break;
    // 自动处理升级弹窗：选第一张卡
    if (g.pendingLevels > 0 && g._upgradeOptions) {
      g.chooseCard ? g.chooseCard(0) : null;
      if (!g.chooseCard) {
        // 直接清掉 pending
        g.pendingLevels = 0; g._upgradeOptions = null; g.state = 'playing';
      }
    }
    // 保持玩家存活（挂机无走位，避免中途死亡）
    g.player.hp = g.player.maxHp;
    g.player.invuln = 1;
    g.step(FIXED);
    steps++;
  }
  return { steps, time:Math.round(g.time), state:g.state,
           gold:g.gold, goldEarned:g.goldEarned,
           kills:g.player?g.player.kills:null, bossKills:g.bossKilled, snap };
}
"""

results = []
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True, args=['--no-sandbox'])
    for r in range(RUNS):
        pg = b.new_page(viewport={'width':390,'height':844})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
        pg.goto(URL, wait_until='load')
        pg.wait_for_function('!!window.__game', timeout=15000)
        out = pg.evaluate(DRIVE)
        rec = {'run': r+1, 'errors': errs, **out}
        results.append(rec)
        s = out.get('snap') or {}
        print(f"第{r+1}局: 时间={out['time']}s 星币={s.get('gold','?')} 累计={s.get('goldEarned','?')} "
              f"实买={s.get('actuallyBought','?')}项 价格={s.get('costs')} 击杀={s.get('kills')} "
              f"Boss={s.get('bossKills')} 错误={len(errs)}")
        pg.close()
    b.close()

print('\n=== 汇总 ===')
print(json.dumps(results, ensure_ascii=False, indent=2))
