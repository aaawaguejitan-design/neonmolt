# -*- coding: utf-8 -*-
"""英文版整局验收：强制 en，跑完整一局，采集动态中文残留 + 报错"""
from playwright.sync_api import sync_playwright
import json

URL='http://localhost:8899/霓虹虫潮.html'
DRIVE=r"""
() => {
  const g=window.__game, N=window.N, FIXED=1/60;
  g.store.tutDone=true; g.startRun(0,{}); g.tut=null;
  const found=new Set();
  const origToast=g.toast.bind(g);
  g.toast=function(msg){ found.add(String(msg).slice(0,60)); origToast(msg); };
  let steps=0; const MAX=60*380;
  while(steps<MAX){
    if(g.supplyOpen) break;
    if(g.state==='over'||g.state==='menu') break;
    if(g.pendingLevels>0 && g._upgradeOptions){ g.pendingLevels=0; g._upgradeOptions=null; g.state='playing'; }
    g.player.hp=g.player.maxHp; g.player.invuln=1;
    g.step(FIXED); steps++;
  }
  return {time:Math.round(g.time), state:g.state, kills:g.player.g kills,
          toasts:[...found], lang:window.I18N.lang};
}
""".replace('g.player.g kills','g.player?g.player.kills:null')
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844})
    ctx.add_init_script("localStorage.setItem('neonmolt_lang','en');")
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto(URL,wait_until='load'); pg.wait_for_function('!!window.__game',timeout=15000)
    out=pg.evaluate(DRIVE)
    cjk=[t for t in out['toasts'] if any('\u4e00'<=c<='\u9fff' for c in t)]
    print('lang=',out['lang'],'time=',out['time'],'state=',out['state'],'kills=',out['kills'])
    print('toast总数:',len(out['toasts']),'含中文:',cjk)
    print('错误数:',len(errs),errs[:5])
    b.close()
