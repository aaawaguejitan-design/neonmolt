# -*- coding: utf-8 -*-
"""英文版验收：强制 en，检查菜单与整局是否有可见中文残留、0报错"""
from playwright.sync_api import sync_playwright
import re, json

URL = 'http://localhost:8899/霓虹虫潮.html'
CJK = re.compile(r'[\u4e00-\u9fff]')

def visible_cjk(pg):
    """提取可见元素中的中文（排除隐藏/脚本/style）"""
    return pg.evaluate("""() => {
      const out=[];
      const walk=(el)=>{
        if(!el) return;
        const cs=getComputedStyle(el);
        if(cs.display==='none'||cs.visibility==='hidden') return;
        if(el.children.length===0 && el.textContent){
          const t=el.textContent.trim();
          if(/[\\u4e00-\\u9fff]/.test(t)) out.push(t.slice(0,60));
        }
        for(const c of el.children) walk(c);
      };
      walk(document.body);
      return [...new Set(out)];
    }""")

with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width':390,'height':844})
    ctx.add_init_script("localStorage.setItem('neonmolt_lang','en');")
    pg = ctx.new_page()
    errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto(URL, wait_until='load')
    pg.wait_for_function('!!window.__game', timeout=15000)
    import time; time.sleep(1)
    print('lang=', pg.evaluate('window.I18N.lang'))
    print('title=', pg.title())
    # 菜单中文残留
    menu_cjk = visible_cjk(pg)
    print('菜单可见中文残留:', menu_cjk)
    pg.screenshot(path='/workspace/验证-英文菜单.png')

    # 逐个面板检查：设置/战姬/成就/图鉴/改装站/说明/每日/排行
    panels = {
      'btnSettings':'设置','btnChars':'战姬','btnAchv':'成就','btnCodex':'图鉴',
      'btnShop':'改装站','btnHelp':'说明','btnDaily':'每日','btnRank':'排行'
    }
    panel_cjk={}
    for btn,name in panels.items():
        try:
            pg.evaluate(f"document.getElementById('{btn}').click()")
            time.sleep(0.3)
            c=visible_cjk(pg)
            if c: panel_cjk[name]=c
            # 返回菜单
            pg.evaluate("window.__game.toMenu && window.__game.toMenu()")
            time.sleep(0.2)
        except Exception as e:
            panel_cjk[name]=['ERR:'+str(e)[:50]]
    print('各面板中文残留:', json.dumps(panel_cjk, ensure_ascii=False))
    print('错误数:', len(errs), errs[:5])
    b.close()
