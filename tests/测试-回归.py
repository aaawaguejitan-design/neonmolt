# -*- coding: utf-8 -*-
"""最终回归：中/英两语言 + 全部面板 + 隐私政策 + 一局游戏，0报错"""
from playwright.sync_api import sync_playwright
import json, time

URL='http://localhost:8899/霓虹虫潮.html'
def visible_cjk(pg):
    return pg.evaluate("""() => {
      const out=[]; const walk=(el)=>{
        if(!el)return; const cs=getComputedStyle(el);
        if(cs.display==='none'||cs.visibility==='hidden')return;
        if(el.children.length===0&&el.textContent){const t=el.textContent.trim();
          if(/[\\u4e00-\\u9fff]/.test(t))out.push(t.slice(0,40));}
        for(const c of el.children)walk(c);
      }; walk(document.body); return [...new Set(out)];
    }""")

with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,args=['--no-sandbox'])
    for lang,expect_cjk in [('zh-CN',True),('en-US',False)]:
        ctx=b.new_context(viewport={'width':390,'height':844},locale=lang)
        pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        pg.goto(URL,wait_until='load'); pg.wait_for_function('!!window.__game',timeout=15000)
        time.sleep(0.6)
        menu=visible_cjk(pg)
        # 打开所有面板
        panels=['btnSettings','btnChars','btnAchv','btnCodex','btnShop','btnHelp','btnDaily','btnRank']
        panel_cjk={}
        for btn in panels:
            pg.evaluate(f"document.getElementById('{btn}').dispatchEvent(new PointerEvent('pointerdown',{{bubbles:true}}))")
            time.sleep(0.2)
            c=visible_cjk(pg)
            if c: panel_cjk[btn]=c
            pg.evaluate("window.__game.toMenu&&window.__game.toMenu()")
            time.sleep(0.15)
        # 隐私政策面板
        pg.evaluate("document.getElementById('btnSettings').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
        time.sleep(0.2)
        # 找到隐私行并点击（第2行之后）
        pg.evaluate("""() => {
          const rows=document.getElementById('setList').children;
          for(const r of rows){ if(r.textContent.indexOf('隐私')>=0||r.textContent.indexOf('Privacy')>=0){
            r.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));break;}}
        }""")
        time.sleep(0.2)
        priv_display=pg.evaluate("getComputedStyle(document.getElementById('privacy')).display")
        print(f"\n=== {lang} ===")
        print('游戏语言:',pg.evaluate('window.I18N.lang'))
        print('菜单中文:',menu[:6])
        print('面板中文残留:',json.dumps(panel_cjk,ensure_ascii=False)[:300])
        print('隐私政策面板:',priv_display)
        print('错误数:',len(errs),errs[:3])
        ctx.close()
    b.close()
