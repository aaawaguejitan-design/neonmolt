/* =========================================================
   霓虹虫潮 · UI 层
   HUD / 升级三选一 / 菜单 / 结算 / 提示
   ========================================================= */
(function (global) {
  'use strict';
  const N = global.N;
  const $ = (id) => document.getElementById(id);

  const UI = {
    el: {},
    game: null,
    _toastT: 0,
    _lastWeapons: '',

    init(game) {
      this.game = game;
      const e = this.el;
      ['xpfill', 'hpfill', 'hptxt', 'lvtxt', 'clock', 'kill', 'wslots', 'ov',
        'menu', 'levelup', 'pause', 'over', 'help', 'shop', 'shopList', 'shopGold',
        'cards', 'toast', 'odfill', 'odwrap', 'acttxt',
        'menuStats', 'overStats', 'overTitle', 'luSub', 'btnReroll',
        'achv', 'achvList', 'achvSub', 'codex', 'codexList', 'codexSub',
        'charShow', 'chars', 'charsList', 'charsSub',
        'joy', 'joyknob', 'btnPause', 'btnDive', 'btnSkill', 'stageSel',
        'tut', 'tutStep', 'tutText', 'tutBoss', 'tutSkip',
        'supply', 'supList', 'supSub', 'btnSupGo',
        'share', 'shareCv', 'btnShareSave', 'btnShareSend', 'shareTip',
        'daily', 'dailyMods', 'dailySub', 'dailyBest', 'btnDailyPlay',
        'rank', 'rankList', 'rankSub',
        'settings', 'setList', 'setSub', 'trackBox', 'privacy', 'privacyText'].forEach((k) => { e[k] = $(k); });

      // Boss 血条
      const bb = document.createElement('div');
      bb.id = 'bossbar';
      bb.style.cssText = 'position:absolute;left:24px;right:24px;top:calc(env(safe-area-inset-top,0px) + 88px);' +
        'display:none;flex-direction:column;gap:3px;z-index:12;';
      bb.innerHTML = '<div id="bossName" style="font-size:10px;letter-spacing:3px;color:#ff8a8a;' +
        'text-shadow:0 0 10px rgba(255,77,77,.8);text-align:center;"></div>' +
        '<div style="height:8px;background:rgba(0,0,0,.6);border:1px solid rgba(255,77,77,.45);position:relative;overflow:hidden;">' +
        '<div id="bossFill" style="position:absolute;inset:0;width:100%;background:linear-gradient(180deg,#ff6b6b,#8c0f1c);' +
        'box-shadow:0 0 12px rgba(255,77,77,.7) inset;transition:width .12s linear;"></div></div>';
      $('hud').appendChild(bb);
      e.bossbar = bb; e.bossName = $('bossName'); e.bossFill = $('bossFill');

      this.bind();
      N.Input.init(e.joy, e.joyknob);
    },

    bind() {
      const g = this.game;
      const tap = (el, fn) => {
        if (!el) return;
        let lock = 0;
        el.addEventListener('pointerdown', (ev) => {
          const now = performance.now();
          if (now - lock < 260) return;
          lock = now;
          ev.preventDefault();
          ev.stopPropagation();
          N.Audio.ui();
          fn();
        }, { passive: false });
      };

      tap($('btnPlay'), () => g.startRun(this.selStage || 0));
      tap($('btnPause'), () => g.togglePause());
      tap($('btnResume'), () => g.togglePause());
      tap($('btnQuit'), () => g.quitRun());
      tap($('btnAgain'), () => g.startRun(this.lastStage || 0, { daily: this._againDaily }));
      tap($('btnHome'), () => g.toMenu());
      tap($('btnShop'), () => this.showShop(N.Store.data));
      tap($('btnShopBack'), () => this.showMenu(N.Store.data));
      tap($('btnHelp'), () => this.showPane('help'));
      tap($('btnHelpBack'), () => this.showPane('menu'));
      tap($('btnReroll'), () => g.reroll());
      tap($('btnDive'), () => {
        if (this.el.btnDive.dataset.mode === 'next') g.nextStage(g.stage + 1);
        else g.continueEndless();
      });
      tap($('btnAchv'), () => this.showAchv(N.Store.data));
      tap($('btnAchvBack'), () => this.showMenu(N.Store.data));
      tap($('btnCodex'), () => this.showCodex(N.Store.data));
      tap($('btnCodexBack'), () => this.showMenu(N.Store.data));
      tap($('btnSkill'), () => { if (g.state === 'playing') g.fireOverdrive(); });
      tap($('btnChars'), () => this.showChars(N.Store.data));
      tap($('btnCharsBack'), () => this.showMenu(N.Store.data));

      /* ---- v3 新增 ---- */
      tap($('btnDaily'), () => this.showDaily(N.Store.data));
      tap($('btnDailyBack'), () => this.showMenu(N.Store.data));
      tap($('btnDailyPlay'), () => {
        this._againDaily = true;
        this.lastStage = this.selStage || 0;
        g.startRun(this.selStage || 0, { daily: true });
      });
      tap($('btnRank'), () => this.showRank(N.Store.data));
      tap($('btnRankBack'), () => this.showMenu(N.Store.data));
      tap($('btnSettings'), () => this.showSettings(N.Store.data));
      tap($('btnSetBack'), () => this.showMenu(N.Store.data));
      tap($('btnPrivacyBack'), () => this.showSettings(N.Store.data));
      tap($('btnShare'), () => this.openShare(g));
      tap($('btnShareClose'), () => this.showPane('over'));
      tap($('btnShareSave'), () => this.saveShare());
      tap($('btnShareSend'), () => this.sendShare());
      tap($('btnSupGo'), () => g.closeSupply());
      tap($('tutSkip'), () => g.tutFinish());
      tap($('btnTrack'), () => {
        N.Track.log('debug_mark', { at: Date.now() });
        this.renderTrack();
        this.toast(T('已记录一条测试事件'));
      });
      tap($('btnTrackClear'), () => { N.Track.reset(); this.renderTrack(); this.toast(T('埋点队列已清空')); });

      // 每日挑战默认从第一关开始
      this._againDaily = false;
    },

    showPane(name) {
      const e = this.el;
      ['menu', 'levelup', 'pause', 'over', 'help', 'shop', 'achv', 'codex', 'chars',
        'supply', 'share', 'daily', 'rank', 'settings', 'privacy'].forEach((k) => {
        if (!e[k]) return;
        e[k].style.display = k === name ? 'flex' : 'none';
      });
      if (name !== 'levelup') this.hideTutorial();
      if (name) e.ov.classList.add('show');
      else e.ov.classList.remove('show');
      const hud = document.getElementById('hud');
      if (hud) hud.style.display = (name === null || name === 'levelup' || name === 'pause') ? 'block' : 'none';
    },

    hideAll() { this.showPane(null); },

    /* ---------------- HUD ---------------- */
    update(g) {
      const e = this.el, p = g.player;

      const hpR = Math.max(0, p.hp / p.maxHp);
      e.hpfill.style.width = (hpR * 100) + '%';
      e.hptxt.textContent = Math.ceil(Math.max(0, p.hp)) + ' / ' + p.maxHp;
      e.hpfill.style.background = hpR < 0.3
        ? 'linear-gradient(180deg,#ff3b3b,#8c0f1c)' : 'linear-gradient(180deg,#ff6b6b,#c81e2b)';

      e.xpfill.style.width = Math.min(100, (p.xp / p.xpNext) * 100) + '%';
      e.lvtxt.textContent = 'LV ' + p.level;

      // 超载条
      if (e.btnSkill) {
        const ready = p.odT <= 0 && p.od >= 1;
        e.btnSkill.classList.toggle('ready', ready);
        e.btnSkill.style.setProperty('--od', Math.round((p.odT > 0 ? 1 : p.od) * 100) + '%');
        e.btnSkill.querySelector('.lbl').textContent = p.odT > 0 ? T('爆发中') : T('超载');
      }
      if (e.odfill) {
        const od = p.odT > 0 ? 1 : p.od;
        e.odfill.style.width = (od * 100) + '%';
        if (p.odT > 0) {
          e.odfill.style.background = 'linear-gradient(90deg,#fff3b0,#ffd23f)';
          e.odfill.style.boxShadow = '0 0 14px #ffd23f';
        } else {
          e.odfill.style.background = 'linear-gradient(90deg,#8a6a12,#ffd23f)';
          e.odfill.style.boxShadow = od > 0.75 ? '0 0 10px #ffd23f' : 'none';
        }
      }

      e.clock.textContent = N.fmtTime(g.time);
      e.kill.textContent = p.kills;

      if (e.acttxt) {
        if (g.endless) e.acttxt.textContent = T('无尽 · 威胁 ') + g.threat;
        else {
          const st = N.STAGES[g.stage] || N.STAGES[0];
          e.acttxt.textContent = st.short + T(' · 阶段') + (g.phase + 1);
          e.acttxt.style.color = st.color;
        }
      }

      const sig = p.weapons.map((w) => w.id + w.lv).join(',');
      if (sig !== this._lastWeapons) {
        this._lastWeapons = sig;
        this.renderWeapons(p);
      }

      const boss = g.bossRef;
      if (boss && !boss.dead) {
        e.bossbar.style.display = 'flex';
        e.bossName.textContent = boss.def.name + '  //  ' + Math.ceil(boss.hp) + ' / ' + Math.ceil(boss.maxHp);
        e.bossFill.style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + '%';
      } else {
        e.bossbar.style.display = 'none';
      }
    },

    renderWeapons(p) {
      const box = this.el.wslots;
      box.innerHTML = '';
      for (const w of p.weapons) {
        const def = N.WEAPONS[w.id];
        if (!def) continue;
        const row = document.createElement('div');
        row.className = 'wslot';
        if (def.evolved) {
          row.innerHTML = '<span style="color:' + def.color + ';font-size:11px;text-shadow:0 0 8px ' + def.color + '">' + def.icon + '</span>' +
            '<span style="font-size:8px;color:' + def.color + T(';letter-spacing:1px">进化</span>');
          box.appendChild(row);
          continue;
        }
        let pips = '';
        for (let i = 0; i < def.maxLv; i++) pips += '<i class="pip' + (i < w.lv ? ' on' : '') + '"></i>';
        row.innerHTML = '<span style="color:' + def.color + ';font-size:11px">' + def.icon + '</span>' +
          '<span class="pips">' + pips + '</span>';
        box.appendChild(row);
      }
      const keys = Object.keys(p.passives).filter((k) => p.passives[k] > 0);
      if (keys.length) {
        const row = document.createElement('div');
        row.className = 'wslot';
        row.style.marginTop = '2px';
        row.innerHTML = keys.map((k) => {
          const d = N.PASSIVES[k];
          return '<span style="color:' + d.color + ';font-size:10px">' + d.icon + '</span>' +
            '<span style="font-size:8px;color:#4a6670">' + p.passives[k] + '</span>';
        }).join('');
        box.appendChild(row);
      }
    },

    /* ---------------- 升级 ---------------- */
    showLevelUp(options, rerolls) {
      const box = this.el.cards;
      box.innerHTML = '';
      this.el.luSub.textContent = options.some((o) => o.golden) ? T('检测到可进化武器') : T('选择一项强化');
      options.forEach((opt, i) => {
        const card = document.createElement('div');
        card.className = 'card' + (opt.rare ? ' rare' : '') + (opt.golden ? ' golden' : '');
        const lvTxt = opt.kind === 'passive'
          ? 'LV ' + (opt.nextLv) + '/' + opt.maxLv
          : (opt.kind === 'evolve' ? T('进化') : (opt.nextLv === 1 ? 'NEW' : 'LV ' + opt.nextLv + '/' + opt.maxLv));
        card.innerHTML =
          '<div class="ico" style="color:' + opt.color + ';text-shadow:0 0 14px ' + opt.color + '99">' + opt.icon + '</div>' +
          '<div class="body"><div class="nm">' + opt.name + '<span class="lv">' + lvTxt + '</span></div>' +
          '<div class="ds">' + opt.desc + '</div></div>';
        card.addEventListener('pointerdown', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          N.Audio.ui();
          this.game.chooseUpgrade(i);
        }, { passive: false });
        box.appendChild(card);
      });
      const rb = this.el.btnReroll;
      rb.textContent = T('重 抽 (') + rerolls + ')';
      rb.style.opacity = rerolls > 0 ? '1' : '0.35';
      rb.style.pointerEvents = rerolls > 0 ? 'auto' : 'none';
      this.showPane('levelup');
    },

    /* ---------------- 菜单 ---------------- */
    showMenu(store) {
      const b = store.best;
      this.renderCharShow(store);
      this.renderStageSel(store);
      const today = N.dayStr();
      const dt = (store.daily || {})[today];
      this.el.menuStats.innerHTML =
        T('最高存活 <b>') + N.fmtTime(b.time) + '</b><br>' +
        T('最多击杀 <b>') + b.kills + '</b><br>' +
        T('通关次数 <b>') + (b.win || 0) + '</b><br>' +
        T('<span style="color:#ffb340">星币 ') + store.gold + '</span>' +
        T('<span style="color:#4a6670"> · 连续 ') + (store.streak || 1) + T(' 天</span>') +
        (dt ? T('<br><span style="color:#3ff2e0">今日挑战 ') +
          (dt.win ? N.fmtTime(dt.time) + T(' 通关') : T('未通关')) + '</span>' : '');
      this.showPane('menu');
    },

    /* ---------------- 关卡选择 ---------------- */
    renderStageSel(store) {
      const box = this.el.stageSel;
      if (!box) return;
      const maxStage = store.maxStage || 0;
      if (this.selStage === undefined || this.selStage > maxStage) this.selStage = Math.min(maxStage, N.STAGES.length - 1);
      box.innerHTML = '';
      for (const st of N.STAGES) {
        const lock = st.id > maxStage;
        const on = st.id === this.selStage;
        const el = document.createElement('div');
        el.className = 'st' + (on ? ' on' : '') + (lock ? ' lock' : '');
        el.textContent = lock ? '▨ ' + st.short : st.short;
        if (on) { el.style.background = st.color; el.style.borderColor = st.color; }
        else if (!lock) { el.style.color = st.color; el.style.borderColor = st.color + '55'; }
        if (!lock) {
          el.addEventListener('pointerdown', (ev) => {
            ev.preventDefault(); ev.stopPropagation();
            N.Audio.ui();
            this.selStage = st.id;
            this.renderStageSel(store);
          }, { passive: false });
        }
        box.appendChild(el);
      }
    },

    /* ---------------- 当前角色展示 ---------------- */
    renderCharShow(store) {
      const box = this.el.charShow;
      if (!box) return;
      const c = N.CHARS.find((x) => x.id === store.char) || N.CHARS[0];
      const love = store.love[c.id] || 0;
      const img = (global.CHAR_IMG || {})[c.id] || '';
      const tiers = N.bondMods(c.id, love).tiers.length;
      box.style.borderColor = c.color + '55';
      box.innerHTML =
        (img ? '<img src="' + img + '" alt="' + c.name + '">' : '') +
        '<div class="cinfo"><div class="cn" style="color:' + c.color + '">' + c.name +
        ' <span style="font-size:9px;color:#6a8288;letter-spacing:1px">' + c.code + '</span></div>' +
        '<div class="ct">' + c.title + T(' · 羁绊 ') + love + ' / 100' +
        (tiers ? T(' · <span style="color:#ffb340">已觉醒 ') + tiers + '</span>' : '') + '</div>' +
        '<div class="love"><i style="width:' + love + '%"></i></div></div>' +
        T('<div class="cbtn" data-act="chars">切换 ▸</div>');
      box.querySelector('[data-act=chars]').addEventListener('pointerdown', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        N.Audio.ui(); this.showChars(store);
      }, { passive: false });
    },

    /* ---------------- 战姬画廊 ---------------- */
    showChars(store) {
      const list = this.el.charsList;
      list.innerHTML = '';
      let unlocked = 0;
      for (const c of N.CHARS) {
        const have = !!store.chars[c.id];
        const sel = store.char === c.id;
        if (have) unlocked++;
        const card = document.createElement('div');
        card.className = 'charcard' + (sel ? ' sel' : '') + (have ? '' : ' lock');
        const img = (global.CHAR_IMG || {})[c.id] || '';
        let html = '';
        if (img) html += '<img src="' + img + '" alt="' + c.name + '">';
        html += '<div class="ovl"></div>';
        if (have) {
          const love = store.love[c.id] || 0;
          const bond = N.bondMods(c.id, love);
          const nextTier = (N.BOND[c.id] || []).find((x) => x.lv > love);
          html += '<div class="meta"><div class="nm" style="color:' + c.color + '">' + c.name + '</div>' +
            '<div class="ti">' + c.title + '</div>' +
            T('<div class="ti" style="color:#ffb340">羁绊 ') + love + T('/100 · 觉醒 ') + bond.tiers.length + '/3</div>' +
            (nextTier ? T('<div class="ti" style="color:#4a6670;font-size:8px">下一档 ') + nextTier.lv + '：' + nextTier.name + '</div>' : '') +
            '</div>';
          if (sel) html += '<div class="selmark" style="background:' + c.color + T('">出战中</div>');
        } else {
          html += '<div class="req">🔒<br>' + c.unlock.label + '</div>';
        }
        card.innerHTML = html;
        if (have && !sel) {
          card.addEventListener('pointerdown', (ev) => {
            ev.preventDefault(); ev.stopPropagation();
            N.Audio.ui();
            this.game.selectChar(c.id);
            this.showChars(store);
            this.toast(T('出战角色：') + c.name);
          }, { passive: false });
        }
        list.appendChild(card);
      }
      this.el.charsSub.textContent = T('已解锁 ') + unlocked + ' / ' + N.CHARS.length + T(' · 点击卡片切换');
      this.showPane('chars');
    },

    /* ---------------- 成就档案 ---------------- */
    showAchv(store) {
      const done = store.achv || {};
      const list = this.el.achvList;
      let cnt = 0;
      list.innerHTML = '';
      for (const a of N.ACHV) {
        const ok = !!done[a.id];
        if (ok) cnt++;
        const row = document.createElement('div');
        row.className = 'mitem' + (ok ? ' done' : '');
        row.innerHTML =
          '<div class="ico">' + a.icon + '</div>' +
          '<div class="body"><div class="nm">' + (ok ? a.name : '???') + '</div>' +
          '<div class="ds">' + a.desc + '</div></div>' +
          '<div class="rw">' + (ok ? '✓ +' + a.reward : '★ ' + a.reward) + '</div>';
        list.appendChild(row);
      }
      this.el.achvSub.textContent = cnt + ' / ' + N.ACHV.length + T(' 完成');
      this.showPane('achv');
    },

    /* ---------------- 敌人图鉴 ---------------- */
    showCodex(store) {
      const seen = store.codex || {};
      const list = this.el.codexList;
      list.innerHTML = '';
      let cnt = 0, total = 0;
      const add = (def) => {
        total++;
        const on = !!seen[def.id];
        if (on) cnt++;
        const cell = document.createElement('div');
        cell.className = 'citem' + (on ? ' on' : '');
        if (on) {
          const nm = document.createElement('div');
          nm.className = 'nm'; nm.textContent = def.name;
          cell.appendChild(nm);
          const sp = N.Sprites.get(def.id);
          if (sp) {
            const c = document.createElement('canvas');
            c.width = sp.c.width; c.height = sp.c.height;
            c.getContext('2d').drawImage(sp.c, 0, 0);
            cell.insertBefore(c, nm);
          }
        } else {
          cell.innerHTML = T('<div style="font-size:22px;color:#2a3a40">?</div><div class="nm">未记录</div>');
        }
        list.appendChild(cell);
      };
      for (const k in N.ENEMIES) add(N.ENEMIES[k]);
      this.el.codexSub.textContent = T('已记录 ') + cnt + ' / ' + total;
      this.showPane('codex');
    },

    /* ---------------- 改装站 ---------------- */
    showShop(store) {
      const list = this.el.shopList;
      this.el.shopGold.textContent = T('星币 ') + store.gold;
      list.innerHTML = '';
      let lastG = '';
      for (const id in N.META) {
        const m = N.META[id];
        if (m.g !== lastG) {
          lastG = m.g;
          const gh = document.createElement('div');
          gh.className = 'sgroup'; gh.textContent = '— ' + m.g + ' —';
          list.appendChild(gh);
        }
        const lv = (store.meta || {})[id] || 0;
        const maxed = lv >= m.max;
        const cost = maxed ? 0 : m.cost[lv];
        const afford = !maxed && store.gold >= cost;

        const row = document.createElement('div');
        row.className = 'sitem';
        let pips = '';
        for (let i = 0; i < m.max; i++) pips += '<i class="pip' + (i < lv ? ' on' : '') + '"></i>';

        row.innerHTML =
          '<div class="ico" style="color:' + (maxed ? '#4a6670' : '#3ff2e0') + '">' + m.icon + '</div>' +
          '<div class="body"><div class="nm">' + m.name +
            '<span style="font-size:9px;color:#4a6670;margin-left:6px">' + lv + '/' + m.max + '</span></div>' +
            '<div class="ds">' + m.desc + '</div>' +
            '<div class="pips">' + pips + '</div></div>' +
          '<div class="buy ' + (maxed ? 'max' : (afford ? '' : 'no')) + '">' +
            (maxed ? T('已满级') : '★ ' + cost) + '</div>';

        if (!maxed) {
          row.addEventListener('pointerdown', (ev) => {
            ev.preventDefault(); ev.stopPropagation();
            this.game.buyMeta(id);
          }, { passive: false });
        }
        list.appendChild(row);
      }
      this.showPane('shop');
    },

    /* ---------------- 新手引导 ---------------- */
    showTutorial(tut) {
      const e = this.el;
      if (!e.tut || !tut) return;
      const STEPS = [
        { k: T('移动'), t: T('按住屏幕任意位置拖动<br>机体跟随手指移动') },
        { k: T('自动攻击'), t: T('武器全自动开火<br>你只需要专注走位') },
        { k: T('拾取经验'), t: T('靠近青色核心会自动吸取<br>攒满即升级') },
        { k: T('三选一'), t: T('升级时暂停，选一张强化<br>优先把主武器点满') },
        { k: T('Boss 预告'), t: T('Boss 会降临本区<br>击破即通关 · 多杀可提前唤醒') },
      ];
      const s = STEPS[Math.min(tut.step, STEPS.length - 1)];
      e.tut.style.display = 'block';
      e.tut.className = 'tut' + (tut.step >= 3 ? ' low' : '');
      e.tutStep.textContent = '0' + (Math.min(tut.step, 4) + 1) + ' / 05';
      e.tutText.innerHTML = '<b>' + s.k + '</b><span>' + s.t + '</span>';
      e.tutBoss.innerHTML = '';
      if (tut.step === 4) {
        const st = N.STAGES[this.game.stage] || N.STAGES[0];
        const sp = N.Sprites.get(st.boss);
        if (sp) {
          const c = document.createElement('canvas');
          c.width = sp.c.width; c.height = sp.c.height;
          c.getContext('2d').drawImage(sp.c, 0, 0);
          e.tutBoss.appendChild(c);
        }
        const bd = N.ENEMIES[st.boss];
        const nm = document.createElement('div');
        nm.className = 'bname';
        nm.innerHTML = (bd ? bd.name : '') + T('<i>击破即通关</i>');
        e.tutBoss.appendChild(nm);
        e.tutBoss.style.display = 'flex';
      } else {
        e.tutBoss.style.display = 'none';
      }
    },

    hideTutorial() {
      if (this.el.tut) this.el.tut.style.display = 'none';
    },

    /* ---------------- 补给站 ---------------- */
    showSupply(g) {
      const list = this.el.supList;
      if (!list) return;
      const gold = g.gold;
      const left = Math.max(0, 2 - (g.supplyBuyCount || 0));
      this.el.supSub.innerHTML = T('星币 <b style="color:#ffb340">') + gold + T('</b> · 本次限购 2 项，还剩 <b style="color:#3ff2e0">') + left + T('</b> 项');
      list.innerHTML = '';
      for (const it of g.supplyItems) {
        const can = !it.bought && gold >= it.cost && left > 0;
        const row = document.createElement('div');
        row.className = 'supitem' + (it.bought ? ' bought' : '') + (!can && !it.bought ? ' no' : '');
        row.innerHTML =
          '<div class="ico" style="color:' + it.color + ';border-color:' + it.color + '55">' + it.icon + '</div>' +
          '<div class="body"><div class="nm">' + it.name +
          '<span class="lv">★ ' + it.cost + '</span></div>' +
          '<div class="ds">' + it.desc + '</div>' +
          '<div class="tip">' + it.tip + '</div></div>' +
          '<div class="buy">' + (it.bought ? T('已购') : (left <= 0 ? T('限购') : T('购买'))) + '</div>';
        if (!it.bought) {
          row.addEventListener('pointerdown', (ev) => {
            ev.preventDefault(); ev.stopPropagation();
            this.game.buySupply(it.id);
          }, { passive: false });
        }
        list.appendChild(row);
      }
      this.showPane('supply');
    },

    /* ---------------- 每日挑战 ---------------- */
    showDaily(store) {
      const info = N.Daily.info();
      const box = this.el.dailyMods;
      const best = store.daily[info.date] || null;
      this.el.dailySub.textContent = info.date + T(' · 全球同种子');
      box.innerHTML = '';
      for (const m of info.mods) {
        const row = document.createElement('div');
        row.className = 'mitem done';
        row.innerHTML =
          '<div class="ico" style="color:#3ff2e0">' + m.icon + '</div>' +
          '<div class="body"><div class="nm">' + m.name + '</div><div class="ds">' + m.desc + '</div></div>' +
          T('<div class="rw">今日词条</div>');
        box.appendChild(row);
      }
      const streak = store.streak || 0;
      this.el.dailyBest.innerHTML =
        T('<div class="row"><span>今日最佳</span><b>') + (best && best.win ? N.fmtTime(best.time) + T(' 通关') : T('未通关')) + '</b></div>' +
        T('<div class="row"><span>今日击杀</span><b>') + ((best && best.bestKills) || 0) + '</b></div>' +
        T('<div class="row"><span>挑战次数</span><b>') + ((best && best.tries) || 0) + '</b></div>' +
        T('<div class="row"><span>连续登录</span><b>') + streak + T(' 天</b></div>');
      this.showPane('daily');
    },

    /* ---------------- 排行榜 ---------------- */
    showRank(store) {
      const list = this.el.rankList;
      list.innerHTML = '';
      const addHead = (txt) => {
        const h = document.createElement('div');
        h.className = 'sgroup';
        h.textContent = '— ' + txt + ' —';
        list.appendChild(h);
      };
      addHead(T('无尽 · 深入时长'));
      const eb = store.endlessBest || [];
      if (!eb.length) {
        list.insertAdjacentHTML('beforeend',
          T('<div class="emptyrow">还没有无尽记录 · 通关后选择「继续深入」</div>'));
      } else {
        eb.slice(0, 10).forEach((r, i) => {
          const row = document.createElement('div');
          row.className = 'mitem done rankrow';
          row.innerHTML =
            '<div class="ico">' + (i < 3 ? ['①', '②', '③'][i] : (i + 1)) + '</div>' +
            '<div class="body"><div class="nm">' + N.fmtTime(r.time) + T(' · 威胁 ') + (r.threat || 0) + '</div>' +
            '<div class="ds">' + r.date + T(' · 击杀 ') + r.kills + ' · LV ' + r.level + '</div></div>' +
            '<div class="rw">' + ((N.CHARS.find((c) => c.id === r.char) || {}).name || '') + '</div>';
          list.appendChild(row);
        });
      }
      addHead(T('每日挑战 · 近 7 天'));
      const keys = Object.keys(store.daily || {}).sort().reverse().slice(0, 7);
      if (!keys.length) {
        list.insertAdjacentHTML('beforeend', T('<div class="emptyrow">还没有每日挑战记录</div>'));
      } else {
        for (const k of keys) {
          const r = store.daily[k];
          const row = document.createElement('div');
          row.className = 'mitem' + (r.win ? ' done' : '');
          row.innerHTML =
            '<div class="ico">' + (r.win ? '✓' : '·') + '</div>' +
            '<div class="body"><div class="nm">' + k + '</div>' +
            '<div class="ds">' + (r.win ? T('通关 ') + N.fmtTime(r.time) : T('未通关')) +
            T(' · 击杀 ') + (r.bestKills || 0) + '</div></div>' +
            '<div class="rw">' + (r.tries || 0) + T(' 次</div>');
          list.appendChild(row);
        }
      }
      this.el.rankSub.textContent = T('本地榜单 · 接入服务器后自动跨玩家');
      this.showPane('rank');

      // 异步拉取服务端跨玩家榜单；成功则替换「无尽」段并改副标题，失败保留本地
      if (N.Net && N.Net.base) {
        const listEl = this.el.rankList;
        const myStore = store;
        N.Net.fetchRank('endless').then((data) => {
          if (!data || !data.ok || !data.list || !data.list.length) return;
          // 找到「无尽 · 深入时长」标题与「每日挑战」标题之间的节点并替换
          const heads = Array.from(listEl.querySelectorAll('.sgroup'));
          const head = heads.find((h) => h.textContent.indexOf(T('无尽')) >= 0);
          if (!head) return;
          // 移除旧的无尽条目（head 之后、下一个 sgroup 之前）
          let node = head.nextSibling;
          while (node && !node.classList?.contains('sgroup')) {
            const next = node.nextSibling; node.remove(); node = next;
          }
          data.list.slice(0, 10).forEach((r, i) => {
            const row = document.createElement('div');
            row.className = 'mitem done rankrow';
            row.innerHTML =
              '<div class="ico">' + (i < 3 ? ['①', '②', '③'][i] : (i + 1)) + '</div>' +
              '<div class="body"><div class="nm">' + N.fmtTime(r.time) + T(' · 威胁 ') + (r.threat || 0) + '</div>' +
              '<div class="ds">' + (r.date || '') + T(' · 击杀 ') + (r.kills || 0) + ' · LV ' + (r.level || 0) + '</div></div>' +
              '<div class="rw">' + ((N.CHARS.find((c) => c.id === r.char) || {}).name || '') + '</div>';
            head.parentNode.insertBefore(row, node);
          });
          this.el.rankSub.textContent = N.I18N && N.I18N.lang === 'en'
            ? 'Global leaderboard · synced'
            : '跨玩家榜单 · 已同步';
        });
      }
    },

    /* ---------------- 设置 ---------------- */
    showPrivacy() {
      const el = document.getElementById('privacyText');
      if (el) {
        el.innerHTML = window.I18N && window.I18N.lang === 'en'
          ? '<b>We collect anonymous gameplay data only</b><br>' +
            'Events: launch, run start/end, death cause, card picks, supply purchases — used to improve gameplay.<br>' +
            'Scores: endless/daily records for the cross-player leaderboard.<br>' +
            'Technical: browser language, source channel, IP (for rate-limiting only).<br><br>' +
            'We do <b>not</b> collect names, emails, phone numbers, location, or payment info. ' +
            'We do <b>not</b> sell data. Use Settings → Clear to erase local telemetry.'
          : '<b>我们只收集匿名的游戏行为数据</b><br>' +
            '事件：启动、开局/结算、死亡原因、卡牌选择、补给购买——用于改进玩法。<br>' +
            '成绩：无尽/每日记录，用于跨玩家排行榜。<br>' +
            '技术：浏览器语言、来源渠道、IP（仅用于限流）。<br><br>' +
            '我们<b>不</b>收集姓名、邮箱、电话、位置或支付信息，<b>不</b>出售数据。可在设置中清空本地埋点。';
      }
      this.showPane('privacy');
    },

    showSettings(store) {
      const st = store.settings || {};
      const list = this.el.setList;
      list.innerHTML = '';
      const items = [
        { k: 'bgm', n: T('背景音乐'), d: T('程序化合成 BGM') },
        { k: 'sfx', n: T('音效'), d: T('射击 / 击杀 / 升级') },
        { k: 'haptics', n: T('震动反馈'), d: T('受伤、Boss、升级') },
      ];
      // 语言切换行（切换后重载以重建所有静态文案）
      const langRow = document.createElement('div');
      langRow.className = 'mitem done';
      langRow.innerHTML = '<div class="ico">🌐</div>' +
        '<div class="body"><div class="nm">Language / 语言</div><div class="ds">中文 / English</div></div>' +
        '<div class="rw" style="color:#3ff2e0">' + (window.I18N.lang === 'en' ? 'EN' : '中') + '</div>';
      langRow.addEventListener('pointerdown', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        window.I18N.toggle();
        location.reload();
      }, { passive: false });
      list.appendChild(langRow);
      // 隐私政策行
      const privRow = document.createElement('div');
      privRow.className = 'mitem done';
      privRow.innerHTML = '<div class="ico">📄</div>' +
        '<div class="body"><div class="nm">' + T('隐私政策') + '</div><div class="ds">' + T('数据收集说明') + '</div></div>' +
        '<div class="rw" style="color:#3ff2e0">›</div>';
      privRow.addEventListener('pointerdown', (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        this.showPrivacy();
      }, { passive: false });
      list.appendChild(privRow);
      for (const it of items) {
        const on = st[it.k] !== false;
        const row = document.createElement('div');
        row.className = 'mitem done';
        row.innerHTML = '<div class="ico">' + (on ? '◉' : '○') + '</div>' +
          '<div class="body"><div class="nm">' + it.n + '</div><div class="ds">' + it.d + '</div></div>' +
          '<div class="rw" style="color:' + (on ? '#3ff2e0' : '#4a6670') + '">' + (on ? T('开启') : T('关闭')) + '</div>';
        row.addEventListener('pointerdown', (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          st[it.k] = !on;
          store.settings = st;
          N.Audio.enabled = st.sfx !== false;
          N.Audio.bgmOn = st.bgm !== false;
          N.Haptics.enabled = st.haptics !== false;
          if (st.bgm === false) N.Audio.bgmStop(); else if (!N.Audio._bgm) N.Audio.bgmStart('menu');
          N.Store.save();
          this.showSettings(store);
        }, { passive: false });
        list.appendChild(row);
      }
      this.el.setSub.textContent = T('本地存档 · 无需账号');
      this.renderTrack();
      this.showPane('settings');
    },

    renderTrack() {
      const box = this.el.trackBox;
      if (!box) return;
      const s = N.Track.summary();
      box.innerHTML =
        T('<div class="row"><span>启动 / 次日留存</span><b>') + s.opens + ' / ' + s.d1 + '</b></div>' +
        T('<div class="row"><span>开局 / 关卡结束</span><b>') + s.runs + ' / ' + s.stageEnds + '</b></div>' +
        T('<div class="row"><span>平均关卡时长</span><b>') + N.fmtTime(s.avgStageTime) + '</b></div>' +
        T('<div class="row"><span>平均星币</span><b>') + s.avgGold + '</b></div>' +
        T('<div class="row"><span>死亡原因 TOP</span><b style="font-size:10px">') + (s.topDeath.join(' / ') || '—') + '</b></div>' +
        T('<div class="row"><span>热门卡牌 TOP</span><b style="font-size:10px">') + (s.topCards.join(' / ') || '—') + '</b></div>';
    },

    /* ---------------- 战绩图 ---------------- */
    openShare(g) {
      this._shareG = g;
      this.buildShareCard(g).then((cv) => {
        const host = this.el.shareCv;
        host.innerHTML = '';
        cv.style.width = '100%';
        cv.style.maxWidth = '340px';
        cv.style.display = 'block';
        host.appendChild(cv);
        this._shareCanvas = cv;
        this.el.shareTip.textContent = T('长按图片可直接保存 · 或点下方按钮');
        this.showPane('share');
      });
    },

    buildShareCard(g) {
      return new Promise((resolve) => {
        const W = 720, H = 1120;
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d');
        const store = N.Store.data;
        const win = !!g._won;
        const ch = N.CHARS.find((c) => c.id === store.char) || N.CHARS[0];
        const st = N.STAGES[g.stage] || N.STAGES[0];
        const mode = g.daily ? T('每日挑战') : (g.endless ? T('无尽深入') : T('常规清剿'));

        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#08131b');
        bg.addColorStop(0.5, '#050a10');
        bg.addColorStop(1, '#0b0714');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // 网格
        ctx.strokeStyle = 'rgba(63,242,224,.05)';
        ctx.lineWidth = 1;
        for (let x = 0; x <= W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y <= H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        // 角色色光
        const glow = ctx.createRadialGradient(540, 430, 30, 540, 430, 460);
        glow.addColorStop(0, ch.color + '3a');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        // 外框
        ctx.strokeStyle = 'rgba(63,242,224,.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(18, 18, W - 36, H - 36);
        ctx.strokeStyle = 'rgba(63,242,224,.12)';
        ctx.strokeRect(26, 26, W - 52, H - 52);

        const F = (sz, bold) => (bold ? '700 ' : '') + sz + 'px "SF Mono",Menlo,Consolas,"PingFang SC",monospace';
        const txt = (s, x, y, sz, color, bold, align) => {
          ctx.font = F(sz, bold);
          ctx.fillStyle = color;
          ctx.textAlign = align || 'left';
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(s, x, y);
        };

        // 头部
        txt('NEONMOLT', 56, 118, 52, '#eafffd', true);
        ctx.save();
        ctx.shadowColor = 'rgba(63,242,224,.8)';
        ctx.shadowBlur = 26;
        txt(T('霓虹虫潮 · NEONMOLT'), 58, 152, 16, '#3ff2e0', false);
        ctx.restore();
        txt(T('// 战 绩 档 案 //'), 58, 186, 13, '#5f7f86', false);

        // 模式徽章
        const badge = win ? T('肃 清') : T('损 毁');
        ctx.fillStyle = win ? 'rgba(63,242,224,.14)' : 'rgba(255,77,77,.14)';
        ctx.strokeStyle = win ? 'rgba(63,242,224,.7)' : 'rgba(255,77,77,.7)';
        ctx.lineWidth = 1.5;
        ctx.fillRect(540, 92, 124, 46);
        ctx.strokeRect(540, 92, 124, 46);
        txt(badge, 602, 123, 20, win ? '#3ff2e0' : '#ff6b6b', true, 'center');

        // 数据
        const rows = [
          [T('模 式'), mode],
          [T('关 卡'), st.name],
          [T('用 时'), N.fmtTime(g.time)],
          [T('击 杀'), String(g.player.kills)],
          [T('等 级'), 'LV ' + g.player.level],
          [T('击 破'), g.bossKilled + ' BOSS' + (g.endless ? T(' · 威胁 ') + (g.threat || 0) : '')],
        ];
        let y = 280;
        for (const r of rows) {
          txt(r[0], 58, y, 13, '#5f7f86', false);
          txt(r[1], 58, y + 40, 30, '#dff6f4', true);
          ctx.fillStyle = 'rgba(255,255,255,.07)';
          ctx.fillRect(58, y + 54, 300, 1);
          y += 96;
        }

        // 星币
        txt(T('星 币'), 58, y + 6, 13, '#5f7f86', false);
        txt('+' + g.gold, 58, y + 44, 26, '#ffb340', true);
        if (g.goldSpent) txt(T('补给消耗 ') + g.goldSpent, 58, y + 74, 12, '#8a6a12', false);

        // 立绘
        const img = (global.CHAR_IMG || {})[ch.id];
        const drawRest = () => {
          // 底部信息
          ctx.fillStyle = 'rgba(4,10,14,.85)';
          ctx.fillRect(0, H - 150, W, 150);
          txt(ch.name + ' · ' + ch.title, 58, H - 100, 22, ch.color, true);
          txt(ch.tagline, 58, H - 66, 13, '#8fb0b8', false);
          txt(N.dayStr() + '  ·  ' + (store.streak || 1) + T(' 天连续清剿'), W - 56, H - 66, 13, '#4a6670', false, 'right');
          txt(T('NEONMOLT / 割草 · 自动战斗'), W - 56, H - 100, 12, '#3d5a61', false, 'right');
          resolve(cv);
        };

        if (img) {
          const im = new Image();
          im.onload = () => {
            const maxH = 760, maxW = 380;
            const k = Math.min(maxW / im.width, maxH / im.height);
            const w = im.width * k, h = im.height * k;
            const x = 660 - w / 2, yy = H - 150 - h + 40;
            // 立绘边缘羽化：避免图片矩形边界割裂画面
            const tmp = document.createElement('canvas');
            tmp.width = W; tmp.height = H;
            const tg = tmp.getContext('2d');
            tg.drawImage(im, x, yy, w, h);
            tg.globalCompositeOperation = 'destination-in';
            const mask = (x0, y0, x1, y1) => {
              const gd = tg.createLinearGradient(x0, y0, x1, y1);
              gd.addColorStop(0, 'rgba(0,0,0,0)');
              gd.addColorStop(1, 'rgba(0,0,0,1)');
              tg.fillStyle = gd;
              tg.fillRect(x, yy, w, h);
            };
            mask(x, 0, x + w * 0.3, 0);
            mask(0, yy, 0, yy + h * 0.16);
            const gd3 = tg.createLinearGradient(0, yy + h * 0.6, 0, yy + h);
            gd3.addColorStop(0, 'rgba(0,0,0,1)');
            gd3.addColorStop(1, 'rgba(0,0,0,0)');
            tg.fillStyle = gd3;
            tg.fillRect(x, yy, w, h);
            ctx.drawImage(tmp, 0, 0);
            // 信息区压暗
            const fade = ctx.createLinearGradient(0, H - 300, 0, H - 140);
            fade.addColorStop(0, 'rgba(5,10,16,0)');
            fade.addColorStop(1, 'rgba(5,10,16,.92)');
            ctx.fillStyle = fade;
            ctx.fillRect(300, H - 300, W - 300, 200);
            drawRest();
          };
          im.onerror = drawRest;
          im.src = img;
        } else {
          drawRest();
        }
      });
    },

    saveShare() {
      const cv = this._shareCanvas;
      if (!cv) return;
      cv.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = T('NEONMOLT-战绩-') + N.dayStr() + '.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        this.toast(T('战绩图已保存'));
        N.Track.log('share_save', {});
      }, 'image/png');
    },

    sendShare() {
      const cv = this._shareCanvas;
      const g = this._shareG;
      if (!cv) return;
      const text = 'NEONMOLT · ' + (g._won ? T('通关') : T('阵亡')) + ' ' + N.fmtTime(g.time) +
        T(' · 击杀 ') + g.player.kills + ' · LV ' + g.player.level;
      cv.toBlob((blob) => {
        if (!blob) return;
        const file = new File([blob], 'neonmolt-record.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], text: text, title: 'NEONMOLT' })
            .then(() => N.Track.log('share_native', {}))
            .catch(() => {});
        } else if (navigator.share) {
          navigator.share({ text: text, title: 'NEONMOLT' }).catch(() => {});
        } else {
          this.copyText(text);
        }
      }, 'image/png');
    },

    copyText(text) {
      const done = () => this.toast(T('文案已复制 · 去粘贴分享吧'));
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => this.toast(text, 4000));
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { this.toast(text, 4000); }
        ta.remove();
      }
      N.Track.log('share_copy', {});
    },

    /* ---------------- 结算 ---------------- */
    showOver(g, win) {
      const b = N.Store.data.best;
      const cur = { time: g.time, kills: g.player.kills, level: g.player.level };
      const st = N.STAGES[g.stage] || N.STAGES[0];
      const rows = [
        [T('关卡'), g.daily ? T('每日 · ') + st.short : st.name, false],
        [T('用时'), N.fmtTime(cur.time), cur.time >= b.time],
        [T('击杀数量'), cur.kills, cur.kills >= b.kills],
        [T('最终等级'), 'LV ' + cur.level, cur.level >= b.level],
        [T('击破 Boss'), g.bossKilled + ' / 1', g.bossKilled >= 1],
        [T('获得星币'), '+' + g.gold, false],
      ];
      if (g.goldSpent) rows.push([T('补给消耗'), '-' + g.goldSpent, false]);
      if (g.endless) rows.splice(1, 0, [T('深入时长'), N.fmtTime(Math.max(0, g.time - N.RUN_TIME)), false]);
      this.el.overTitle.textContent = win ? (T('区 域 肃 清 · ') + st.short) : T('机 体 损 毁');
      this.el.overTitle.className = 'big' + (win ? ' win' : '');
      let html = rows.map((r) =>
        '<div class="row' + (r[2] ? ' hi' : '') + '"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'
      ).join('');
      if (g._rankInfo && g._rankInfo.type === 'endless') {
        html += T('<div class="achvnew" style="border-color:rgba(199,125,255,.4)"><span style="color:#c77dff">◆ 无 尽 榜 单</span>') +
          T('<b style="color:#e0b3ff">本地第 ') + g._rankInfo.rank + T(' 名 · 威胁等级 ') + (g.threat || 0) + '</b></div>';
      }
      if (g._newBond && g._newBond.length) {
        html += T('<div class="achvnew" style="border-color:rgba(255,61,139,.4)"><span style="color:#ff3d8b">◆ 羁 绊 觉 醒</span>') +
          g._newBond.map((x) => '<b style="color:#ffb6cf">' + x.name + ' · ' + x.desc + '</b>').join('') + '</div>';
      }
      if (g._newAchv && g._newAchv.length) {
        html += T('<div class="achvnew"><span>◆ 新 成 就</span>') +
          g._newAchv.map((a) => '<b>' + a.icon + ' ' + a.name + ' <i>+' + a.reward + '</i></b>').join('') + '</div>';
      }
      if (g._newChars && g._newChars.length) {
        html += T('<div class="achvnew" style="border-color:rgba(63,242,224,.35)"><span style="color:#3ff2e0">◆ 新 战 姬 解 锁</span>') +
          g._newChars.map((c) => '<b style="color:' + c.color + '">' + c.name + ' · ' + c.title + '</b>').join('') + '</div>';
      }
      this.el.overStats.innerHTML = html;
      // 关卡推进：通关且还有下一关 -> 显示"进入下一关"，否则显示无尽
      this.lastStage = g.stage;
      this._againDaily = !!g.daily;
      const hasNext = win && (g.stage + 1 < N.STAGES.length);
      this._hasNext = hasNext;
      const dive = this.el.btnDive;
      if (dive) {
        if (hasNext) {
          dive.style.display = 'block';
          dive.textContent = T('进 入 下 一 关 · ') + N.STAGES[g.stage + 1].short;
          dive.dataset.mode = 'next';
        } else if (win) {
          dive.style.display = 'block';
          dive.textContent = T('继 续 深 入 · 无 尽');
          dive.dataset.mode = 'endless';
        } else {
          dive.style.display = 'none';
        }
      }
      // 每日挑战结算时提示
      if (g.daily && win) this.toast(T('每日挑战完成 · 可在排行榜查看'), 2200);
      this.showPane('over');
    },

    /* ---------------- 提示 ---------------- */
    toast(msg, dur) {
      const t = this.el.toast;
      t.textContent = msg;
      t.style.opacity = '1';
      clearTimeout(this._toastT);
      this._toastT = setTimeout(() => { t.style.opacity = '0'; }, (dur || 1600));
    },
  };

  N.UI = UI;
})(window);
