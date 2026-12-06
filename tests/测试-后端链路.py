# -*- coding: utf-8 -*-
"""端到端：前端 -> mock 后端，验证埋点上报/成绩写入/榜单拉取"""
from playwright.sync_api import sync_playwright
import time, json, urllib.request

BASE='http://127.0.0.1:8791'

def get(path):
    return json.load(urllib.request.urlopen(BASE+path))

DRIVE=r"""
() => {
  const g=window.__game, N=window.N, FIXED=1/60;
  N.Net.base='http://127.0.0.1:8791';
  N.Track.endpoint='http://127.0.0.1:8791/collect';
  N.Track.channel='local';
  N.Net.init(); N.Net.probe();
  g.store.tutDone=true;
  g.startRun(0,{}); g.tut=null;
  g.endless=true;   // 无尽模式才写榜
  let steps=0; const MAX=60*380;
  while(steps<MAX){
    if(g.state==='over') break;
    if(g.pendingLevels>0&&g._upgradeOptions){g.pendingLevels=0;g._upgradeOptions=null;g.state='playing';}
    g.player.hp=g.player.maxHp; g.player.invuln=1;
    g.step(FIXED); steps++;
    // 跑到 60 秒后主动结算（模拟无尽一局结束）
    if(steps>60*60){ g.finish(true); break; }
  }
  return {state:g.state, time:Math.round(g.time), endless:g.endless,
          rankInfo:g._rankInfo, netAvail:N.Net.available};
}
"""
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':390,'height':844})
    errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('http://localhost:8899/霓虹虫潮.html',wait_until='load')
    pg.wait_for_function('!!window.__game',timeout=15000)
    out=pg.evaluate(DRIVE)
    time.sleep(1.5)  # 等异步上报完成
    print('前端结果:',json.dumps(out,ensure_ascii=False))
    print('错误数:',len(errs),errs[:3])
    b.close()

print('\n=== 后端收到的数据 ===')
ev=get('/health')
print('health:',ev)
rank=get('/rank?mode=endless')
print('无尽榜单条数:',len(rank['list']))
if rank['list']: print('榜首:',json.dumps(rank['list'][0],ensure_ascii=False))
# 直接查 collect 计数（通过 mock 暴露的调试端点不可用，用榜单间接验证）
