/* =========================================================
   霓虹虫潮 · 总装
   状态机 / 幕次 / 波次 / 精英 / 超载 / 场地事件 / 升级 / 无尽
   ========================================================= */
(function (global) {
  'use strict';
  const N = global.N;
  const { clamp, rnd, rndInt, pick, TAU, dist, dist2, weighted } = N;

  const FIXED = 1 / 60;
  const ACTS = [T('第一幕 · 锈带'), T('第二幕 · 孢子林'), T('第三幕 · 熔炉'), T('第四幕 · 深井'), T('第五幕 · 终焉')];

  class Game {
    constructor() {
      this.canvas = null;
      this.state = 'boot';
      this.time = 0;
      this.gold = 0;
      this.acc = 0;
      this.last = 0;
      this.frame = 0;

      this.enemies = [];
      this.bullets = [];
      this.ebullets = [];
      this.pickups = [];
      this.particles = [];
      this.texts = [];
      this.mines = [];
      this.beams = [];
      this.bossBeams = [];
      this.shocks = [];
      this.hazards = [];

      this._tmp = [];
      this._tmp2 = [];
      this.grid = new N.Grid(80);

      this.pendingLevels = 0;
      this.rerolls = 2;
      this.bossRef = null;
      this.bossKilled = 0;
      this.spawnAcc = 0;
      this.chestT = 0;
      this.eventT = 0;
      this.waveIdx = 0;
      this.act = 0;
      this.stage = 0;
      this.phase = 0;
      this.endless = false;
      this.threat = 0;
      this.nextEndlessBoss = 0;
      this.nextThreat = 0;
      this.bossFlags = [];

      this.store = N.Store.load();
      this.player = new N.Player();
      this.fx = new N.FX(this);

      /* ---- v3 新增状态 ---- */
      this.daily = null;         // 每日挑战配置
      this.dailyMul = null;      // 词条倍率
      this.supplyPending = 0;    // Boss 击破后延时开补给站
      this.supplyOpen = false;
      this.supplyItems = null;
      this.supplyBought = {};
      this.supplyBuyCount = 0;  // 本次补给站已购数量（限购 2 项）
      this.tut = null;           // 新手引导
      this.goldEarned = 0;       // 本局累计获得（消费前）
      this.goldSpent = 0;
      this.lastHitBy = null;     // 最后伤害来源（死亡归因）
      this._rngOrig = null;      // 每日挑战的种子随机
      this._rush = false;        // 是否提前唤醒 Boss
      this._cardSeq = 0;
      this._stageStart = 0;
      this.bond = null;

      this.poolEnemy = new N.Pool(() => new N.Enemy(), null, 120);
      this.poolBullet = new N.Pool(() => new N.Bullet(), null, 200);
      this.poolEBullet = new N.Pool(() => new N.EBullet(), null, 120);
      this.poolPickup = new N.Pool(() => new N.Pickup(), null, 150);
      this.poolParticle = new N.Pool(() => new N.Particle(), null, 400);
      this.poolText = new N.Pool(() => new N.FloatText(), null, 40);
    }

    /* ==================== 启动 ==================== */
    boot() {
      this.canvas = document.getElementById('cv');
      N.fitCanvas(this.canvas, 720, 1600);
      N.R.init(this.canvas);
      N.UI.init(this);

      const self = this;
      let rt = 0;
      const onResize = () => {
        clearTimeout(rt);
        rt = setTimeout(() => {
          N.fitCanvas(self.canvas, 720, 1600);
          N.R.resize();
        }, 120);
      };
      global.addEventListener('resize', onResize);
      global.addEventListener('orientationchange', onResize);
      if (global.visualViewport) {
        global.visualViewport.addEventListener('resize', onResize);
      }
      global.addEventListener('blur', () => { if (self.state === 'playing') self.togglePause(); });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && self.state === 'playing') self.togglePause();
      });

      const unlock = () => {
        N.Audio.init(); N.Audio.resume();
        if (N.Audio.bgmOn && !N.Audio._bgm) N.Audio.bgmStart('menu');
      };
      // 捕获阶段监听：按钮的 stopPropagation 不会拦住音频解锁
      global.addEventListener('pointerdown', unlock, { once: true, capture: true });
      global.addEventListener('touchstart', unlock, { once: true, capture: true });
      global.addEventListener('keydown', unlock, { once: true, capture: true });
      // iOS：切后台/来电后 AudioContext 进入 interrupted/suspended，
      // 需在用户手势里 resume（官方要求，常驻监听而非 once）
      const resumeAudio = () => { if (N.Audio.ctx && N.Audio.ctx.state !== 'running') N.Audio.resume(); };
      global.addEventListener('touchend', resumeAudio, { capture: true });
      global.addEventListener('click', resumeAudio, { capture: true });

      // 埋点 + 设置
      N.Track.init();
      N.Net.init();
      N.Track.session(this.store);
      const st = this.store.settings || {};
      N.Audio.enabled = st.sfx !== false;
      N.Audio.bgmOn = st.bgm !== false;
      N.Haptics.enabled = st.haptics !== false;
      N.Track.log('boot', {
        v: '3.0', day: N.dayStr(),
        first: this.store.firstDay, days: N.dayDiff(this.store.firstDay, N.dayStr()),
        plays: this.store.plays, dpr: N.DEV.dpr,
      });

      document.getElementById('boot').style.display = 'none';
      this.toMenu();

      this.last = performance.now();
      this._loop = this.loop.bind(this);
      requestAnimationFrame(this._loop);
    }

    toMenu() {
      this.state = 'menu';
      this._restoreRng();
      this.supplyOpen = false;
      this.tut = null;
      N.UI.hideTutorial();
      N.Audio.bgmMood('menu');
      N.UI.showMenu(this.store);
    }

    /* 每日挑战用种子随机替换 Math.random，保证同一天词条/卡池一致 */
    _seedRng(seed) {
      if (this._rngOrig) return;
      this._rngOrig = Math.random;
      Math.random = N.mulberry32(seed);
    }
    _restoreRng() {
      if (!this._rngOrig) return;
      Math.random = this._rngOrig;
      this._rngOrig = null;
    }

    /* 重置关卡场景（不清空玩家 build，供 nextStage 复用） */
    _resetStage(stage) {
      this.enemies.length = 0;
      this.bullets.length = 0;
      this.ebullets.length = 0;
      this.pickups.length = 0;
      this.particles.length = 0;
      this.texts.length = 0;
      this.mines.length = 0;
      this.beams.length = 0;
      this.bossBeams.length = 0;
      this.shocks.length = 0;
      this.hazards.length = 0;
      this.poolEnemy.clear(); this.poolBullet.clear(); this.poolEBullet.clear();
      this.poolPickup.clear(); this.poolParticle.clear(); this.poolText.clear();

      this.time = 0;
      this.gold = 0;
      this.acc = 0;
      this.spawnAcc = 0;
      this.chestT = 0;
      this.eventT = 0;
      this.waveIdx = 0;
      this.act = 0;
      this.stage = Math.max(0, Math.min(N.STAGES.length - 1, stage | 0));
      this.phase = 0;
      this.pendingLevels = 0;
      this.rerolls = 2 + ((this.store.meta || {}).reroll || 0);
      this.bossRef = null;
      this.bossKilled = 0;
      this.bossFlags = [false];
      this._rushWarn = false;
      this.winPending = 0;
      this.endless = false;
      this.threat = 0;
      this.nextEndlessBoss = 0;
      this.nextThreat = 0;
      this._upgradeOptions = null;

      N.R.camX = this.player.x; N.R.camY = this.player.y;
      N.R.flash = null;
      N.R.shakeT = 0;
    }

    /* 进入下一关：继承等级/武器/被动，仅重置场景 */
    nextStage(stage) {
      const p = this.player;
      N.Track.log('stage_next', { from: this.stage, to: stage, level: p.level, kills: p.kills });
      this._resetStage(stage);
      this.supplyBought = {};
      this.supplyBuyCount = 0;  // 本次补给站已购数量（限购 2 项）
      p.invuln = 2.0;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35);  // 补给 35%
      this.store.plays++;
      N.Store.save();
      N.UI.hideAll();
      N.UI.hideTutorial();
      N.UI.renderWeapons(p);
      this.state = 'playing';
      this.last = performance.now();
      N.Audio.resume();
      N.Audio.bgmMood('battle');
      const st = N.STAGES[this.stage];
      this.toast(T('进入 ') + st.name + T(' · 保持你的 build'), 2400);
      N.R.flash = { color: st.color, life: 0.4, max: 0.4 };
    }

    /* ==================== 开局 ==================== */
    startRun(stage, opts) {
      opts = opts || {};
      const p = this.player;
      p.reset();
      const meta = this.store.meta || {};
      const daily = opts.daily ? N.Daily.info() : null;
      this.daily = daily;
      this.dailyMul = daily ? N.Daily.mul(daily.mods) : null;
      if (daily) this._seedRng(daily.seed);
      else this._restoreRng();

      p.metaDmgMul = 1 + (meta.might || 0) * 0.06;
      p.metaSpdMul = 1 + (meta.haste || 0) * 0.04;
      p.metaCrit   = (meta.crit || 0) * 0.03;
      p.metaArmor  = (meta.armor || 0) * 0.03;
      p.metaRegen  = (meta.regen || 0) * 0.4;
      p.metaMagnet = 1 + (meta.magnet || 0) * 0.12;
      p.metaXp     = 1 + (meta.xp || 0) * 0.08;
      p.metaArea   = 1 + (meta.area || 0) * 0.06;
      p.metaProj   = meta.proj || 0;
      p.revives    = 1 + ((meta.revive || 0) > 0 ? 1 : 0);
      p.baseHp = 180 + (meta.vigor || 0) * 14;

      // 出战角色加成
      const ch = N.CHARS.find((c) => c.id === this.store.char) || N.CHARS[0];
      this.char = ch;
      const md = ch.mods;
      p.metaDmgMul *= 1 + (md.dmg || 0);
      p.metaSpdMul *= 1 + (md.spd || 0);
      p.metaCrit   += md.crit || 0;
      p.metaArmor  += md.armor || 0;
      p.metaRegen  += md.regen || 0;
      p.metaMagnet *= 1 + (md.magnet || 0);
      p.metaXp     *= 1 + (md.xp || 0);
      p.metaArea   *= 1 + (md.area || 0);
      p.baseHp = Math.round(p.baseHp * (1 + (md.hp || 0)));

      // 羁绊加成（好感度解锁）
      const love = this.store.love[ch.id] || 0;
      const bond = N.bondMods(ch.id, love);
      this.bond = bond;
      p.bond = bond;
      p.metaDmgMul *= 1 + bond.dmg;
      p.metaSpdMul *= 1 + bond.spd;
      p.metaCrit   += bond.crit;
      p.metaRegen  += bond.regen;
      p.metaMagnet *= 1 + bond.magnet;
      p.metaXp     *= 1 + bond.xp;
      p.metaArea   *= 1 + bond.area;
      p.metaProj   += bond.proj;
      p.baseHp = Math.round(p.baseHp * (1 + bond.hp));

      // 每日词条：玩家侧
      const dm = this.dailyMul;
      if (dm) {
        p.metaXp *= dm.xp;
        p.metaSpdMul *= dm.spd;
      }

      p.maxHp = p.baseHp; p.hp = p.baseHp;
      p.recalc();

      // 角色初始武器 + 初始被动
      p.addWeapon(ch.weapon);
      p.passives[ch.passive] = 1;
      p.recalc();
      // 预载核心：开局等级
      const lv = meta.startlv || 0;
      for (let i = 0; i < lv; i++) {
        p.level++;
        p.xpNext = N.xpNeed(p.level);
      }

      this._resetStage(stage);
      this.player.hp = this.player.maxHp;
      this.rerolls += bond.reroll || 0;
      this.goldEarned = 0;
      this.goldSpent = 0;
      this.lastHitBy = null;
      this._deathSrc = null;
      this._rush = false;
      this._rushWarn = false;
      this._cardSeq = 0;
      this._stageStart = 0;
      this.supplyBought = {};
      this.supplyBuyCount = 0;  // 本次补给站已购数量（限购 2 项）

      N.R.camX = p.x; N.R.camY = p.y;
      N.R.flash = null;
      N.R.shakeT = 0;

      this.store.plays++;
      this.store.runs = (this.store.runs || 0) + 1;
      N.Store.save();

      N.UI.hideAll();
      N.UI.renderWeapons(p);
      this.state = 'playing';
      N.Audio.resume();
      N.Audio.bgmMood('battle');
      N.Track.log('run_start', {
        stage: this.stage, char: ch.id, daily: daily ? daily.date : null,
        mods: daily ? daily.mods.map((m) => m.id).join(',') : null,
        bond: bond.tiers.length, love: love,
        meta: Object.keys(meta).map((k) => k + meta[k]).join(','),
      });
      if (daily) this.toast(T('每日挑战 · ') + daily.mods.map((m) => m.name).join(' / '), 2600);
      else this.toast(T('协议启动 · 清剿开始'));

      // 新手引导（仅首次）
      if (!this.store.tutDone) this.startTutorial();
    }


    quitRun() {
      this.finish(false);
    }

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        N.Input.reset();
        N.UI.showPane('pause');
      } else if (this.state === 'paused') {
        this.state = 'playing';
        N.UI.hideAll();
        this.last = performance.now();
      }
    }

    /* ==================== 主循环 ==================== */
    loop(ts) {
      requestAnimationFrame(this._loop);
      let dt = (ts - this.last) / 1000;
      this.last = ts;
      if (!isFinite(dt) || dt <= 0) dt = FIXED;
      dt = Math.min(dt, 0.1);

      if (this.state === 'playing') {
        this.acc += dt;
        let steps = 0;
        while (this.acc >= FIXED && steps < 5) {
          this.step(FIXED);
          this.acc -= FIXED;
          steps++;
          if (this.state !== 'playing') break;
        }
      }

      if (this.state !== 'boot' && this.state !== 'menu') {
        N.R.draw(this, dt);
      } else if (this.state === 'menu') {
        this.drawMenuBg(dt);
      }

      this._fpsAcc = (this._fpsAcc || 0) + 1;
      this._fpsT = (this._fpsT || 0) + dt;
      if (this._fpsT >= 2.5) {
        const fps = this._fpsAcc / this._fpsT;
        this._fpsAcc = 0; this._fpsT = 0;
        if (fps < 34 && N.DEV.dpr > 1.05) {
          N.DEV.dpr = 1;
          N.fitCanvas(this.canvas, 720, 1600);
          N.R.resize();
        }
      }

      this.frame++;
      if (this.frame % 3 === 0 && this.state !== 'menu') N.UI.update(this);
    }

    drawMenuBg(dt) {
      const R = N.R, ctx = R.ctx;
      R.t += dt;
      ctx.setTransform(R.S, 0, 0, R.S, 0, 0);
      ctx.fillStyle = '#070b11';
      ctx.fillRect(0, 0, R.W, R.H);
      R.camX += dt * 26;
      R.camY += dt * 14;
      const ox = R.W / 2 - R.camX, oy = R.H / 2 - R.camY;
      R.drawBackground(ctx, ox, oy, R.W, R.H);
      R.drawDecor(ctx, ox, oy, R.W, R.H);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    /* ==================== 单步逻辑 ==================== */
    step(dt) {
      const p = this.player;

      if (this.pendingLevels > 0 && this.state === 'playing') {
        this.openLevelUp();
        return;
      }

      this.time += dt;

      N.Input.update();
      // 空格手动释放超载（键盘）
      if (N.Input.keys[' ']) {
        if (!this._spaceHeld) { this._spaceHeld = true; this.fireOverdrive(); }
      } else this._spaceHeld = false;
      p.update(dt, this);
      this.updateTutorial(dt);

      this.updateAct();
      this.updateWaves(dt);

      this.grid.clear();
      const es = this.enemies;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (!e.dead) this.grid.insert(e);
      }

      for (let i = es.length - 1; i >= 0; i--) {
        const e = es[i];
        e.update(dt, this);
        if (e.dead) {
          es.splice(i, 1);
          this.poolEnemy.release(e);
        }
      }

      N.updateWeapons(this, dt);

      const bs = this.bullets;
      for (let i = bs.length - 1; i >= 0; i--) {
        const b = bs[i];
        b.update(dt, this);
        if (b.dead) { bs.splice(i, 1); this.poolBullet.release(b); }
      }
      const ebs = this.ebullets;
      for (let i = ebs.length - 1; i >= 0; i--) {
        const b = ebs[i];
        b.update(dt, this);
        if (b.dead) { ebs.splice(i, 1); this.poolEBullet.release(b); }
      }

      const ms = this.mines;
      // 先递减寿命并标记待爆，不在遍历中删除（explodeMine 内部会重构数组）
      const toBoom = [];
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        if (!m) continue;
        m.life -= dt;
        let boom = m.life <= 0;
        if (!boom) {
          const list = this.grid.query(m.x, m.y, m.r + 40, this._tmp);
          for (let k = 0; k < list.length; k++) {
            const e = list[k];
            if (e.dead) continue;
            const rr = m.r * 0.42 + e.r;
            if (dist2(m.x, m.y, e.x, e.y) <= rr * rr) { boom = true; break; }
          }
        }
        if (boom) toBoom.push(m);
      }
      if (toBoom.length) {
        // 先从数组移除所有待爆雷，再统一引爆（连锁只处理仍在数组中的雷）
        for (let i = ms.length - 1; i >= 0; i--) {
          if (toBoom.indexOf(ms[i]) >= 0) ms.splice(i, 1);
        }
        for (let i = 0; i < toBoom.length; i++) this.explodeMine(toBoom[i]);
      }

      for (let i = this.beams.length - 1; i >= 0; i--) {
        const b = this.beams[i];
        b.life -= dt;
        if (b.life <= 0) this.beams.splice(i, 1);
      }

      // Boss 光束
      for (let i = this.bossBeams.length - 1; i >= 0; i--) {
        const b = this.bossBeams[i];
        b.t += dt;
        if (b.t >= b.wind && !b.fired) {
          b.fired = true;
          const ex = b.x + Math.cos(b.ang) * 1400, ey = b.y + Math.sin(b.ang) * 1400;
          const d2 = this._segDist2(p.x, p.y, b.x, b.y, ex, ey);
          if (d2 < 46 * 46) p.takeDamage(b.dmg, this, 'bossBeam');
          this.shake(10, 0.3);
          N.Audio.noise(0.5, 0.2, 900, 0.6);
        }
        if (b.t > b.wind + b.dur) this.bossBeams.splice(i, 1);
      }

      // 冲击波（巨像震地等）
      for (let i = this.shocks.length - 1; i >= 0; i--) {
        const s = this.shocks[i];
        s.r += s.speed * dt;
        const dd = dist(s.x, s.y, p.x, p.y);
        if (!s.hit && Math.abs(dd - s.r) < 30) {
          if (p.takeDamage(s.dmg, this, 'shock')) s.hit = true;
        }
        if (s.r >= s.maxR) this.shocks.splice(i, 1);
      }

      // 场地事件
      this.updateHazards(dt);

      const ps = this.pickups;
      for (let i = ps.length - 1; i >= 0; i--) {
        const o = ps[i];
        o.update(dt, this);
        if (o.dead) { ps.splice(i, 1); this.poolPickup.release(o); }
      }

      const pts = this.particles;
      for (let i = pts.length - 1; i >= 0; i--) {
        const o = pts[i];
        o.update(dt);
        if (o.dead) { pts.splice(i, 1); this.poolParticle.release(o); }
      }
      const ts = this.texts;
      for (let i = ts.length - 1; i >= 0; i--) {
        const o = ts[i];
        o.update(dt);
        if (o.dead) { ts.splice(i, 1); this.poolText.release(o); }
      }

      this.chestT += dt;
      if (this.chestT >= 110) {
        this.chestT = 0;
        this.spawnChestNearby();
      }

      if (this.winPending > 0) {
        this.winPending -= dt;
        if (this.winPending <= 0) { this.finish(true); return; }
      }

      // Boss 击破 → 补给站（局内金币的消费口）
      if (this.supplyPending > 0) {
        this.supplyPending -= dt;
        if (this.supplyPending <= 0) { this.openSupply(); return; }
      }

      if (p.dead) {
        this._deathSrc = this.lastHitBy || 'unknown';
        this.finish(this.bossKilled >= 1 && !this.endless);
        return;
      }
    }

    _segDist2(px, py, ax, ay, bx, by) {
      const abx = bx - ax, aby = by - ay;
      const apx = px - ax, apy = py - ay;
      const len = abx * abx + aby * aby;
      let t = len > 0 ? (apx * abx + apy * aby) / len : 0;
      t = clamp(t, 0, 1);
      const cx = ax + abx * t, cy = ay + aby * t;
      return dist2(px, py, cx, cy);
    }

    /* ==================== 幕次 ==================== */
    updateAct() {
      const st = N.STAGES[this.stage];
      const seg = N.STAGE_TIME / 3;
      const idx = Math.min(2, Math.floor(this.time / seg));
      if (idx !== this.phase) {
        this.phase = idx;
        this.toast(T('阶段 ') + (idx + 1) + ' · ' + st.phaseNames[idx], 2000);
        N.R.flash = { color: st.color, life: 0.28, max: 0.28 };
        N.Audio.tone(160, 0.5, 'sine', 0.1, 320);
      }
    }

    /* ==================== 波次 ==================== */
    updateWaves(dt) {
      const t = this.time;
      const W = N.WAVES;
      while (this.waveIdx + 1 < W.length && t >= W[this.waveIdx + 1].t) this.waveIdx++;
      const cur = W[this.waveIdx];

      // 本关 Boss：第三阶段末尾登场；击杀数达标可提前唤醒（速通路线）
      const st = N.STAGES[this.stage];
      const bossAt = N.STAGE_TIME * 0.82;
      const rushNeed = 480 + this.stage * 120;
      const rush = t >= 150 && this.player.kills >= rushNeed;
      if (!this.bossFlags[0] && !this._rushWarn && t >= 150) {
        const left = rushNeed - this.player.kills;
        if (left > 0 && left <= 40) {
          this._rushWarn = true;
          this.toast(T('虫巢核心即将暴露 · 再击杀 ') + left + T(' 只可提前唤醒 Boss'), 2400);
        }
      }
      if (!this.bossFlags[0] && (t >= bossAt || rush)) {
        this.bossFlags[0] = true;
        this._rush = rush;
        this.spawnBoss(st.boss);
        this.toast(rush ? T('⚠ 虫巢核心暴露 · Boss 提前降临') : T('⚠ Boss 降临 · ') + st.short, 2200);
        N.R.flash = { color: '#ff4d4d', life: 0.35, max: 0.35 };
      }

      // 无尽：威胁等级与循环 Boss
      if (this.endless) {
        if (t >= this.nextEndlessBoss) {
          this.nextEndlessBoss = t + N.ENDLESS_BOSS_CD;
          this.spawnBoss(this.pickEndlessBoss(), true);
        }
        if (t >= this.nextThreat) {
          this.nextThreat = t + 90;
          this.threat++;
          this.toast(T('威胁等级 ') + this.threat + T(' · 虫群进化'), 1800);
          N.Audio.tone(120, 0.4, 'sawtooth', 0.12, 60);
        }
      }

      const cap = this.bossRef ? Math.floor(cur.cap * 0.55) : cur.cap;
      const hpR = this.player.hp / this.player.maxHp;
      const mercy = hpR < 0.3 ? 0.55 : (hpR < 0.5 ? 0.8 : 1);

      const stageMul = 1 + this.stage * 0.6;
      const dayMul = this.dailyMul ? this.dailyMul.rate : 1;
      if (this.enemies.length < cap) {
        this.spawnAcc += cur.rate * mercy * stageMul * dayMul * (this.endless ? 1 + this.threat * 0.12 : 1) * dt;
        while (this.spawnAcc >= 1) {
          this.spawnAcc -= 1;
          const type = this.pickFromPool(cur.pool);
          this.spawnEnemyAtEdge(type);
        }
      } else {
        this.spawnAcc = Math.min(this.spawnAcc, 2);
      }
    }

    pickEndlessBoss() {
      const ids = ['brood', 'reaper', 'weaver', 'colossus', 'omega'];
      let id = pick(ids);
      if (this._lastEndlessBoss === id) id = pick(ids);
      this._lastEndlessBoss = id;
      return id;
    }

    pickFromPool(pool) {
      let total = 0;
      for (let i = 0; i < pool.length; i++) total += pool[i][1];
      let r = Math.random() * total;
      for (let i = 0; i < pool.length; i++) {
        r -= pool[i][1];
        if (r <= 0) return pool[i][0];
      }
      return pool[0][0];
    }

    /* 精英数量上限：随时间放开，避免刷屏 */
    eliteBudget() {
      let n = 0;
      const es = this.enemies;
      for (let i = 0; i < es.length; i++) if (es[i].elite && !es[i].dead) n++;
      const cap = 1 + Math.floor(this.time / 210) + (this.endless ? this.threat : 0);
      return n < cap;
    }

    spawnEnemyAtEdge(type) {
      const p = this.player;
      const R0 = N.R;
      const hw = R0.W * 0.5 + 46;
      const hh = R0.H * 0.5 + 46;
      const moving = Math.hypot(p.vx, p.vy) > 20;
      let a;
      if (moving && Math.random() < 0.62) {
        a = Math.atan2(p.vy, p.vx) + rnd(-1.0, 1.0);
      } else {
        a = rnd(TAU);
      }
      const ca = Math.cos(a), sa = Math.sin(a);
      const tx = Math.abs(ca) < 1e-4 ? 1e9 : hw / Math.abs(ca);
      const ty = Math.abs(sa) < 1e-4 ? 1e9 : hh / Math.abs(sa);
      const t = Math.min(tx, ty);
      const eliteChance = N.eliteChance(this.time) * (this.dailyMul ? this.dailyMul.elite : 1);
      const elite = Math.random() < eliteChance && this.eliteBudget();
      return this.spawnEnemy(type, p.x + ca * t, p.y + sa * t, elite ? { elite: true } : null);
    }

    spawnEnemy(type, x, y, opts) {
      if (this.enemies.length > 230) return null;
      const e = this.poolEnemy.get();
      e.reset();
      e.init(type, x, y, this, opts);
      const dm = this.dailyMul;
      if (dm) {
        if (e.boss) { e.maxHp *= dm.bhp; e.dmg *= dm.bdmg; }
        else e.maxHp *= dm.ehp;
        e.speed *= dm.espd;
        e.hp = e.maxHp;
      }
      this.enemies.push(e);
      return e;
    }

    spawnBoss(id, scaled) {
      const p = this.player;
      const a = -Math.PI / 2 + rnd(-0.4, 0.4);
      const d = 520;
      const e = this.spawnEnemy(id, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
      if (!e) return;
      if (scaled) {
        const k = 1 + this.threat * 0.35;
        e.maxHp *= k; e.hp = e.maxHp;
        e.dmg *= 1 + this.threat * 0.1;
        e.xp *= 2;
        e.elite = true;
      }
      this.bossRef = e;
      this.player.invuln = Math.max(this.player.invuln, 1.8);
      this.player.heal(this.player.maxHp * 0.22);
      for (const o of this.enemies) {
        if (o === e || o.dead) continue;
        const dd = dist(o.x, o.y, this.player.x, this.player.y);
        if (dd < 320) {
          const ang = Math.atan2(o.y - this.player.y, o.x - this.player.x);
          o.kbx += Math.cos(ang) * 620; o.kby += Math.sin(ang) * 620;
        }
      }
      this.fx.shockwave(this.player.x, this.player.y, 340, '#ffffff');
      this.shake(14, 0.8);
      N.Audio.boss();
      N.Haptics.boss();
      N.Audio.bgmMood('boss');
      this.toast(T('⚠ 检测到高能反应：') + e.def.name, 2400);
      N.R.flash = { color: '#ff3d8b', life: 0.35, max: 0.35 };
    }

    /* ==================== 场地事件 ==================== */
    updateHazards(dt) {
      const hs = this.hazards;
      for (let i = hs.length - 1; i >= 0; i--) {
        const h = hs[i];
        h.t += dt;
        if (!h.landed && h.t >= h.delay) {
          h.landed = true;
          this.explodeAt(h.x, h.y, h.r, h.dmg, '#ffb340', false, true, h.dmg * 0.4);
          this.fx.shockwave(h.x, h.y, h.r * 1.5, '#ffb340');
          this.shake(9, 0.3);
          N.Audio.noise(0.4, 0.18, 400, 0.6, 'lowpass');
        }
        if (h.t > h.delay + 0.45) hs.splice(i, 1);
      }

      this.eventT += dt;
      if (this.time > 150 && this.eventT >= 68) {
        this.eventT = 0;
        this.triggerEvent();
      }
    }

    triggerEvent() {
      const p = this.player;
      if (Math.random() < 0.55) {
        const n = 5 + Math.min(4, Math.floor(this.time / 300));
        for (let i = 0; i < n; i++) {
          const a = rnd(TAU), d = rnd(90, 430);
          this.hazards.push({
            x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d,
            r: rnd(70, 105), t: 0, delay: 1.25 + i * 0.12,
            dmg: 260 * N.dmgScale(this.time), landed: false,
          });
        }
        this.toast(T('⚠ 轨道轰炸 · 请离开红圈'), 2000);
        N.Audio.tone(220, 0.5, 'sawtooth', 0.1, 90);
      } else {
        const n = 14 + Math.floor(this.time / 90);
        const a0 = rnd(TAU);
        for (let i = 0; i < n; i++) {
          const a = a0 + (i / n) * TAU;
          this.spawnEnemy('swarm', p.x + Math.cos(a) * 560, p.y + Math.sin(a) * 560);
        }
        this.toast(T('⚠ 虫群包抄'), 1600);
        N.Audio.tone(140, 0.35, 'square', 0.1, 70);
      }
    }

    /* ==================== 生成器 ==================== */
    spawnBullet(x, y, vx, vy, dmg, r, color) {
      if (this.bullets.length > 400) return { pierce: 0, life: 0, dead: true, hits: null, explode: 0 };
      const b = this.poolBullet.get();
      b.reset();
      b.x = x; b.y = y; b.vx = vx; b.vy = vy;
      b.dmg = dmg; b.r = r; b.color = color;
      b.hits = new Set();
      b.life = 1.6;
      this.bullets.push(b);
      return b;
    }

    spawnEBullet(x, y, vx, vy, dmg, r, color, src) {
      if (this.ebullets.length > 260) return null;
      const b = this.poolEBullet.get();
      b.reset();
      b.x = x; b.y = y; b.vx = vx; b.vy = vy;
      b.dmg = dmg; b.r = r; b.color = color;
      b.src = src || null;
      b.life = 7;
      this.ebullets.push(b);
      return b;
    }

    spawnMine(x, y, dmg, r, life, color, chain) {
      if (this.mines.length > 40) this.mines.shift();
      this.mines.push({ x, y, dmg, r, life, maxLife: life, color, chain: !!chain });
    }

    spawnShock(x, y, maxR, speed, dmg, color) {
      this.shocks.push({ x, y, r: 40, maxR, speed, dmg, color, hit: false });
    }

    /* 通用爆炸：enemyOnly 时只打敌人 */
    explodeAt(x, y, r, dmg, color, enemyOnly, damagePlayer, playerDmg, src) {
      const list = this.grid.query(x, y, r, this._tmp2);
      const p = this.player;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.dead || e.spawnT > 0) continue;
        const rr = r + e.r;
        if (dist2(x, y, e.x, e.y) <= rr * rr) {
          const crit = Math.random() < p.critChance;
          e.hurt(dmg * (crit ? p.critMul : 1), this, crit, true);
          const a = Math.atan2(e.y - y, e.x - x);
          e.kbx += Math.cos(a) * 220; e.kby += Math.sin(a) * 220;
        }
      }
      this.fx.explode(x, y, color, 14, r);
      if (damagePlayer) {
        const dd = dist(x, y, p.x, p.y);
        if (dd < r) p.takeDamage(playerDmg || dmg * 0.5, this, src || 'hazard');
      }
    }

    explodeMine(m) {
      // 用队列处理连锁殉爆，避免递归中改动数组导致的索引错乱
      const queue = [m];
      const done = new Set();
      while (queue.length) {
        const cur = queue.shift();
        if (!cur || done.has(cur)) continue;
        done.add(cur);

        const list = this.grid.query(cur.x, cur.y, cur.r + 40, this._tmp);
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          if (e.dead) continue;
          const rr = cur.r + e.r;
          if (dist2(cur.x, cur.y, e.x, e.y) <= rr * rr) {
            const crit = Math.random() < this.player.critChance;
            e.hurt(cur.dmg * (crit ? this.player.critMul : 1), this, crit);
            const a = Math.atan2(e.y - cur.y, e.x - cur.x);
            e.kbx += Math.cos(a) * 340; e.kby += Math.sin(a) * 340;
          }
        }
        // 性能：首爆完整特效，连锁雷轻量化，并限制总粒子数
        const first = done.size === 1;
        const light = !first && done.size > 4;
        if (!light) {
          this.fx.explode(cur.x, cur.y, cur.color, first ? 20 : 8, cur.r);
          this.fx.shockwave(cur.x, cur.y, cur.r * 1.5, cur.color);
        }
        this.shake(first ? 6 : 2.5, 0.16);
        if (first || done.size <= 4) {
          N.Audio.kill();
          N.Audio.noise(0.18, 0.12, 700, 0.7);
        }

        if (cur.chain) {
          const ms = this.mines;
          for (let i = ms.length - 1; i >= 0; i--) {
            const o = ms[i];
            if (o === cur || done.has(o)) continue;
            const rr = cur.r + o.r;
            if (dist2(o.x, o.y, cur.x, cur.y) < rr * rr) {
              ms.splice(i, 1);
              queue.push(o);
            }
          }
        }
      }
    }

    addBeam(x, y, ang, len, width, color) {
      this.beams.push({ x, y, ang, len, width, color, life: 0.28, max: 0.28 });
    }

    spawnBossBeam(boss, cfg, nx, ny) {
      const ang = Math.atan2(ny, nx);
      this.bossBeams.push({
        x: boss.x, y: boss.y, ang,
        t: 0, wind: cfg.wind, dur: cfg.dur,
        dmg: cfg.dmg * N.dmgScale(this.time),
        fired: false,
      });
      N.Audio.charge();
    }

    /* ==================== 掉落 ==================== */
    dropLoot(e) {
      const n = e.boss ? 16 : (e.elite ? 6 : 1);
      const total = e.xp;
      for (let i = 0; i < n; i++) {
        const a = rnd(TAU), sp = rnd(40, 160);
        this.spawnPickup('xp', e.x, e.y, total / n, Math.cos(a) * sp, Math.sin(a) * sp);
      }
      const goldChance = e.boss ? 1 : (e.elite ? 1 : 0.04);
      if (Math.random() < goldChance) {
        const g = e.boss ? rndInt(60, 120) : (e.elite ? rndInt(10, 20) : 1);
        const a = rnd(TAU), sp = rnd(30, 120);
        this.spawnPickup('gold', e.x, e.y, g, Math.cos(a) * sp, Math.sin(a) * sp);
      }
      if (this.player.hp / this.player.maxHp < 0.5 && Math.random() < (e.elite ? 0.4 : 0.022)) {
        this.spawnPickup('heal', e.x, e.y, 18, 0, 0);
      }
      if (e.boss) {
        this.spawnPickup('chest', e.x, e.y, 1, 0, 0);
        for (let i = 0; i < 3; i++) {
          const a = rnd(TAU), sp = rnd(60, 180);
          this.spawnPickup('gold', e.x, e.y, rndInt(10, 20), Math.cos(a) * sp, Math.sin(a) * sp);
        }
      } else if (e.elite && Math.random() < 0.35) {
        this.spawnPickup('chest', e.x, e.y, 1, 0, 0);
      }
    }

    spawnPickup(kind, x, y, value, vx, vy) {
      if (this.pickups.length > 420) return;
      const o = this.poolPickup.get();
      o.reset();
      o.x = x; o.y = y; o.vx = vx || 0; o.vy = vy || 0;
      o.kind = kind; o.value = value;
      o.r = kind === 'chest' ? 16 : 8;
      this.pickups.push(o);
    }

    spawnChestNearby() {
      const p = this.player;
      const a = rnd(TAU), d = rnd(160, 260);
      this.spawnPickup('chest', p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 1, 0, 0);
      this.toast(T('侦测到补给箱'));
    }

    openChest() {
      this.toast(T('补给箱开启：武器强化'), 1600);
      N.Audio.levelup();
      this.fx.shockwave(this.player.x, this.player.y, 180, '#ffd23f');
      const p = this.player;
      const ups = p.weapons.filter((w) => w.lv < N.WEAPONS[w.id].maxLv);
      if (ups.length) {
        const w = pick(ups);
        w.lv++;
        N.UI.renderWeapons(p);
        this.toast(N.WEAPONS[w.id].name + T(' 提升至 LV') + w.lv, 1800);
      } else {
        const up = p.gainXp(p.xpNext * 0.5, this);
        if (up > 0) this.requestLevelUp();
      }
      this.gold += rndInt(15, 30);
      this.goldEarned += 15;
    }

    /* ==================== 局内补给站（Boss 击破后） ==================== */
    openSupply() {
      this.supplyPending = 0;
      this.supplyOpen = true;
      this.supplyBuyCount = 0;  // 每次开窗重置限购计数
      this.state = 'supply';
      N.Input.reset();
      const prices = N.SUPPLY.map((s) => ({
        id: s.id, name: s.name, icon: s.icon, color: s.color, desc: s.desc, tip: s.tip,
        cost: s.cost[Math.min(s.cost.length - 1, this.stage)],
        bought: !!this.supplyBought[s.id],
      }));
      this.supplyItems = prices;
      N.Audio.bgmMood('menu');
      N.Audio.tone(660, 0.18, 'triangle', 0.1, 990);
      N.UI.showSupply(this);
      N.Track.log('supply_open', {
        stage: this.stage, gold: this.gold, t: Math.round(this.time),
        level: this.player.level, kills: this.player.kills,
      });
    }

    buySupply(id) {
      const it = this.supplyItems && this.supplyItems.find((x) => x.id === id);
      if (!it || it.bought) return false;
      if (this.supplyBuyCount >= 2) {
        this.toast(T('本次补给站限购 2 项'));
        N.Audio.tone(220, 0.12, 'square', 0.07, 140);
        return false;
      }
      if (this.gold < it.cost) {
        this.toast(T('星币不足 · 还差 ') + (it.cost - this.gold));
        N.Audio.tone(220, 0.12, 'square', 0.07, 140);
        N.Haptics.pulse(30);
        return false;
      }
      const p = this.player;
      this.gold -= it.cost;
      this.goldSpent += it.cost;
      it.bought = true;
      this.supplyBought[id] = true;
      this.supplyBuyCount++;
      N.Audio.tone(880, 0.1, 'triangle', 0.1, 1320);
      N.Haptics.tap();
      N.Track.log('supply_buy', {
        id: id, cost: it.cost, stage: this.stage,
        goldLeft: this.gold, t: Math.round(this.time),
      });

      if (id === 'repair') {
        p.heal(p.maxHp * 0.55);
        this.fx.shockwave(p.x, p.y, 200, '#7dffb0');
        this.toast(T('战地维修 · 生命回复 55%'));
      } else if (id === 'module') {
        // 立刻白嫖一次三选一，选完回到补给站
        this._backToSupply = true;
        this.pendingLevels++;
        this.openLevelUp();
        return true;
      } else if (id === 'reroll') {
        this.rerolls += 3;
        this.toast(T('重抽扩容 · 重抽 +3'));
      } else if (id === 'overload') {
        p.od = 1;
        p.invuln = Math.max(p.invuln, 3);
        this.toast(T('超载充能 · 已就绪'));
        N.Audio.charge();
      }
      N.UI.showSupply(this);
      return true;
    }

    closeSupply() {
      if (!this.supplyOpen) return;
      this.supplyOpen = false;
      this.state = 'playing';
      N.UI.hideAll();
      N.Audio.bgmMood('battle');
      N.Track.log('supply_close', {
        stage: this.stage, spent: this.goldSpent, gold: this.gold,
      });
      if (this.endless) { this.last = performance.now(); return; }
      this.finish(true);
    }

    /* ==================== 新手引导（仅首次） ==================== */
    startTutorial() {
      this.tut = { step: 0, t: 0, move: 0 };
      N.UI.showTutorial(this.tut);
      N.Track.log('tutorial_start', {});
    }

    updateTutorial(dt) {
      const T = this.tut;
      if (!T) return;
      T.t += dt;
      const p = this.player;
      T.move += Math.hypot(p.vx, p.vy) * dt;
      if (T.step === 0) {
        if (T.move > 260 || T.t > 9) this.tutNext();
      } else if (T.step === 1) {
        if (p.kills >= 1 || T.t > 7) this.tutNext();
      } else if (T.step === 2) {
        if (p.level >= 2 || T.t > 14) this.tutNext();
      } else if (T.step === 4) {
        if (T.t > 5) this.tutFinish();
      }
    }

    tutNext() {
      const T = this.tut;
      if (!T) return;
      T.step++;
      T.t = 0;
      if (T.step >= 5) { this.tutFinish(); return; }
      N.UI.showTutorial(T);
    }

    tutFinish() {
      if (!this.tut) return;
      this.tut = null;
      this.store.tutDone = true;
      N.Store.save();
      N.UI.hideTutorial();
      N.Track.log('tutorial_done', { t: Math.round(this.time), kills: this.player.kills });
    }

    /* ==================== 超载 ==================== */
    addOverdrive() {
      const p = this.player;
      if (p.odT > 0) return;
      const rate = N.WAVES[this.waveIdx] ? N.WAVES[this.waveIdx].rate : 8;
      const gain = (1 / (46 * Math.max(3, rate))) * (1 + ((this.bond && this.bond.odRate) || 0));
      const wasFull = p.od >= 1;
      p.addOd(gain);
      // 充满时给一次提示（不自动释放，等玩家主动开）
      if (!wasFull && p.od >= 1) {
        this.toast(T('◈ 超载就绪 · 点击技能释放'), 1600);
        N.Audio.tone(880, 0.12, 'triangle', 0.09, 1320);
      }
    }

    /* 玩家主动释放超载 */
    fireOverdrive() {
      const p = this.player;
      if (p.odT > 0) return false;
      if (p.od < 1) {
        this.toast(T('超载未就绪'), 900);
        N.Audio.tone(220, 0.1, 'square', 0.06, 160);
        return false;
      }
      this.triggerOverdrive();
      return true;
    }

    triggerOverdrive() {
      const p = this.player;
      p.od = 0;
      p.odT = 6.5;
      p.recalc();
      this.toast(T('◈ 超载爆发 · 火力全开'), 1800);
      this.fx.shockwave(p.x, p.y, 300, '#ffd23f');
      N.R.flash = { color: '#ffd23f', life: 0.25, max: 0.25 };
      this.shake(8, 0.3);
      N.Audio.tone(180, 0.5, 'sawtooth', 0.16, 720);
      N.Audio.tone(360, 0.5, 'square', 0.1, 1440);
      // 清开贴身杂兵
      this.explodeAt(p.x, p.y, 190, 90 * p.dmgMul, '#ffd23f', true, false);
    }

    onEnemyKilled(e) {
      this.player.kills++;
      if (this.bond && this.bond.lifesteal) this.player.heal(this.bond.lifesteal);
      if (!this.store.codex[e.type]) {
        this.store.codex[e.type] = true;
        this.gold += e.boss ? 60 : 12;
        this.goldEarned += e.boss ? 60 : 12;
      }
      this.addOverdrive();
      N.Haptics.kill();
      if (e.boss) {
        this.bossKilled++;
        this.bossRef = null;
        this.toast(T('目标已清除：') + e.def.name, 2200);
        this.shake(20, 0.9);
        N.Haptics.boss();
        N.R.flash = { color: '#ffffff', life: 0.3, max: 0.3 };
        this.store.seen.drone = true;
        N.Audio.bgmMood('battle');
        N.Track.log('boss_kill', {
          boss: e.type, t: Math.round(this.time), stage: this.stage,
          rush: this._rush, level: this.player.level, endless: this.endless,
        });
        if (!this.endless) {
          // 通关后先开补给站：把局内金币花掉，再进结算
          this.supplyPending = 1.5;
        }
      }
    }

    /* ==================== 升级 ==================== */
    requestLevelUp() {
      this.pendingLevels++;
      N.Audio.levelup();
      this.fx.shockwave(this.player.x, this.player.y, 220, '#3ff2e0');
      N.R.flash = { color: '#3ff2e0', life: 0.18, max: 0.18 };
    }

    openLevelUp() {
      this.state = 'levelup';
      N.Input.reset();
      this._upgradeOptions = this.makeOptions();
      N.UI.showLevelUp(this._upgradeOptions, this.rerolls);
      // 引导：第一次三选一
      if (this.tut && this.tut.step === 2) {
        this.tut.step = 3; this.tut.t = 0;
        N.UI.showTutorial(this.tut);
      }
    }

    makeOptions() {
      const p = this.player;
      const weaponPool = [];
      const passivePool = [];
      const evolvePool = [];

      // 进化优先
      for (const w of p.weapons) {
        const ev = N.EVOLVE[w.id];
        if (!ev) continue;
        const def = N.WEAPONS[w.id];
        if (w.lv < def.maxLv) continue;
        if ((p.passives[ev.req] || 0) < ev.reqLv) continue;
        const into = N.WEAPONS[ev.into];
        evolvePool.push({
          kind: 'evolve', id: ev.into, from: w.id, nextLv: 1, maxLv: 1,
          name: into.name, icon: into.icon, color: into.color,
          desc: into.desc, w: 80, rare: true, golden: true,
        });
      }

      for (const w of p.weapons) {
        const def = N.WEAPONS[w.id];
        if (!def || w.lv >= def.maxLv) continue;
        const next = def.lv[w.lv];
        weaponPool.push({
          kind: 'weapon', id: w.id, nextLv: w.lv + 1, maxLv: def.maxLv,
          name: def.name, icon: def.icon, color: def.color,
          desc: next.desc, w: 26,
        });
      }

      if (p.weapons.length < 6) {
        const slotW = p.weapons.length < 3 ? 18 : 11;
        for (const id in N.WEAPONS) {
          const def = N.WEAPONS[id];
          if (def.evolved) continue;
          if (def.hidden && !this.store.seen.drone) continue;
          if (p.hasWeapon(id)) continue;
          weaponPool.push({
            kind: 'weapon', id, nextLv: 1, maxLv: def.maxLv,
            name: def.name, icon: def.icon, color: def.color,
            desc: def.desc, w: slotW, rare: true,
          });
        }
      }

      const lowHp = p.hp / p.maxHp < 0.55;
      const SURVIVAL = { hp: 1, armor: 1, regen: 1, speed: 1 };
      for (const id in N.PASSIVES) {
        const def = N.PASSIVES[id];
        const lv = p.passives[id] || 0;
        if (lv >= def.maxLv) continue;
        let w = 10;
        if (lowHp && SURVIVAL[id]) w = 26;
        passivePool.push({
          kind: 'passive', id, nextLv: lv + 1, maxLv: def.maxLv,
          name: def.name, icon: def.icon, color: def.color,
          desc: def.desc + (lv > 0 ? T('（当前 ') + lv + T(' 级）') : ''),
          w,
        });
      }

      const out = [];
      const used = new Set();

      // 进化卡优先占位
      if (evolvePool.length) {
        const c = evolvePool[0];
        used.add(c.kind + c.id);
        out.push(c);
      }

      if (weaponPool.length) {
        const c = weighted(weaponPool, 'w');
        used.add(c.kind + c.id);
        out.push(c);
      }

      const all = weaponPool.concat(passivePool);
      let guard = 0;
      while (out.length < 3 && guard++ < 80) {
        const c = weighted(all, 'w');
        const key = c.kind + c.id;
        if (used.has(key)) continue;
        used.add(key);
        out.push(c);
      }

      while (out.length < 3) {
        out.push({
          kind: 'heal', id: 'heal', nextLv: 1, maxLv: 1,
          name: T('应急修复'), icon: '✚', color: '#7dffb0',
          desc: T('立即回复 40% 最大生命'), w: 1,
        });
      }
      return N.shuffle(out);
    }

    chooseUpgrade(i) {
      const opt = this._upgradeOptions && this._upgradeOptions[i];
      if (!opt) return;
      const p = this.player;

      if (opt.kind === 'weapon') {
        p.addWeapon(opt.id);
        if (opt.nextLv === 1) this.toast(T('获得新武器：') + opt.name);
      } else if (opt.kind === 'passive') {
        p.passives[opt.id] = (p.passives[opt.id] || 0) + 1;
        p.recalc();
      } else if (opt.kind === 'evolve') {
        const w = p.weapons.find((x) => x.id === opt.from);
        if (w) {
          w.id = opt.id;
          w.lv = 1;
          w.t = 0;
          w.hits = new Map();
          this.toast(T('★ 武器进化：') + opt.name, 2400);
          this.fx.shockwave(p.x, p.y, 320, opt.color);
          N.R.flash = { color: opt.color, life: 0.3, max: 0.3 };
          this.shake(10, 0.4);
          N.Audio.win();
        }
      } else if (opt.kind === 'heal') {
        p.heal(p.maxHp * 0.4);
      }

      p.heal(p.maxHp * 0.15);

      // 埋点：卡牌选择（用于分析 build 倾向）
      this._cardSeq++;
      N.Track.log('card', {
        kind: opt.kind, id: opt.id, name: opt.name, lv: opt.nextLv,
        seq: this._cardSeq, level: p.level, t: Math.round(this.time),
        stage: this.stage, daily: this.daily ? 1 : 0,
        golden: opt.golden ? 1 : 0,
      });
      N.Haptics.tap();

      this.pendingLevels--;
      this._upgradeOptions = null;
      N.UI.renderWeapons(p);
      N.Audio.tone(880, 0.1, 'triangle', 0.1, 1320);

      // 补给站买来的「军械补给」：选完回到补给站
      if (this._backToSupply && this.pendingLevels <= 0) {
        this._backToSupply = false;
        this.openSupply();
        return;
      }
      // 引导：第一次三选一完成 → 展示 Boss 预告
      if (this.tut && this.tut.step === 3) {
        this.tut.step = 4; this.tut.t = 0;
      }

      if (this.pendingLevels > 0) {
        this.state = 'playing';
      } else {
        this.state = 'playing';
        N.UI.hideAll();
        this.last = performance.now();
        if (this.tut && this.tut.step === 4) N.UI.showTutorial(this.tut);
      }
    }

    reroll() {
      if (this.rerolls <= 0) return;
      this.rerolls--;
      this._upgradeOptions = this.makeOptions();
      N.UI.showLevelUp(this._upgradeOptions, this.rerolls);
      N.Audio.tone(520, 0.12, 'square', 0.08, 880);
    }

    /* ==================== 工具 ==================== */
    shake(amp, dur) { N.R.shake(amp, dur); }
    toast(msg, dur) { N.UI.toast(msg, dur); }

    /* ==================== 改装站 ==================== */
    checkUnlocks() {
      const got = [];
      const st = this.store;
      for (const c of N.CHARS) {
        if (st.chars[c.id]) continue;
        const u = c.unlock;
        let ok = false;
        if (u.type === 'free') ok = true;
        else if (u.type === 'kills') ok = (st.best.kills || 0) >= u.need;
        else if (u.type === 'gold') ok = (st.totalGold = (st.totalGold || 0)) >= u.need;
        else if (u.type === 'achv') ok = !!st.achv[u.need];
        if (ok) { st.chars[c.id] = true; got.push(c); }
      }
      return got;
    }

    selectChar(id) {
      if (!this.store.chars[id]) return;
      this.store.char = id;
      N.Store.save();
      N.UI.showMenu(this.store);
    }

    buyMeta(id) {
      const m = N.META[id];
      if (!m) return;
      const cur = (this.store.meta || {})[id] || 0;
      if (cur >= m.max) return;
      const cost = m.cost[cur];
      if (this.store.gold < cost) {
        this.toast(T('星币不足'));
        N.Audio.tone(220, 0.12, 'square', 0.07, 140);
        return;
      }
      this.store.gold -= cost;
      this.store.meta[id] = cur + 1;
      N.Store.save();
      N.Audio.tone(880, 0.1, 'triangle', 0.1, 1320);
      N.UI.showShop(this.store);
    }

    /* ==================== 无尽模式 ==================== */
    continueEndless() {
      const p = this.player;
      this.endless = true;
      this.threat = 1;
      this.winPending = 0;
      this.time = Math.max(this.time, N.RUN_TIME);
      this.nextEndlessBoss = this.time + 45;
      this.nextThreat = this.time + 90;
      p.heal(p.maxHp * 0.6);
      p.invuln = 2.5;
      this.bossFlags = [true];
      this.state = 'playing';
      this.last = performance.now();
      N.UI.hideAll();
      this.toast(T('深入协议启动 · 威胁等级 1'), 2200);
      N.R.flash = { color: '#c77dff', life: 0.4, max: 0.4 };
      N.Audio.win();
      N.Audio.bgmMood('boss');
      N.Track.log('endless_start', {
        t: Math.round(this.time), level: p.level, kills: p.kills, stage: this.stage,
      });
    }

    /* ==================== 结算 ==================== */
    finish(win) {
      if (this.state === 'over') return;
      this.state = 'over';
      N.Input.reset();
      this._restoreRng();
      this.supplyOpen = false;

      const p = this.player;
      const b = this.store.best;
      if (p.kills > b.kills) b.kills = p.kills;
      if (p.level > b.level) b.level = p.level;
      if (this.time > (b.time || 0)) b.time = Math.round(this.time);
      if (win) {
        b.win = (b.win || 0) + 1;
        // 解锁下一关
        const next = this.stage + 1;
        if (next < N.STAGES.length && (this.store.maxStage || 0) < next) {
          this.store.maxStage = next;
        }
      }

      // 累计 Boss 击破（成就 boss5 用）
      this.store.bossTotal = (this.store.bossTotal || 0) + this.bossKilled;
      this._bossTotalAll = this.store.bossTotal;

      const goldBonus = 1 + ((this.store.meta || {}).fortune || 0) * 0.15 +
        ((this.bond && this.bond.gold) || 0) + (this.dailyMul ? this.dailyMul.gold - 1 : 0);
      const goldBefore = this.gold;
      this.gold = Math.round(this.gold * goldBonus);
      this._goldBonus = goldBonus;
      this._won = win;

      // 成就判定：首次完成发放奖励
      this._newAchv = [];
      for (const a of N.ACHV) {
        if (!this.store.achv[a.id] && a.check(this)) {
          this.store.achv[a.id] = true;
          this.store.gold += a.reward;
          this._newAchv.push(a);
        }
      }
      this.store.gold += this.gold;
      this.store.totalGold = (this.store.totalGold || 0) + this.gold;

      // 好感度：每局按表现增长，满 100 解锁羁绊奖励
      const cid = this.store.char;
      const curLove = this.store.love[cid] || 0;
      this.store.love[cid] = Math.min(100, curLove + 4 + Math.floor(this.player.kills / 2000));
      this._newBond = (N.BOND[cid] || []).filter((x) => x.lv > curLove && x.lv <= this.store.love[cid]);
      this._newChars = this.checkUnlocks();

      /* ---- 榜单 ---- */
      this._rankInfo = null;
      const rec = {
        date: N.dayStr(), time: Math.round(this.time), kills: p.kills, level: p.level,
        char: cid, win: win ? 1 : 0, threat: this.threat || 0, daily: this.daily ? 1 : 0,
      };
      if (this.endless) {
        const list = this.store.endlessBest;
        list.push(rec);
        list.sort((a, c) => (c.time - a.time) || (c.threat - a.threat));
        this.store.endlessBest = list.slice(0, 10);
        this._rankInfo = { type: 'endless', rank: this.store.endlessBest.indexOf(rec) + 1 };
      }
      if (this.daily) {
        const key = this.daily.date;
        const cur = this.store.daily[key] || { time: 0, kills: 0, level: 0, win: 0, tries: 0 };
        cur.tries = (cur.tries || 0) + 1;
        if (win && (!cur.win || this.time < cur.time)) {
          cur.time = Math.round(this.time); cur.win = 1;
          cur.kills = Math.max(cur.kills || 0, p.kills);
          cur.level = Math.max(cur.level || 0, p.level);
        }
        cur.bestKills = Math.max(cur.bestKills || 0, p.kills);
        this.store.daily[key] = cur;
        // 只保留最近 14 天
        const keys = Object.keys(this.store.daily).sort();
        while (keys.length > 14) delete this.store.daily[keys.shift()];
        this._rankInfo = { type: 'daily', best: cur };
      }

      N.Store.save();

      /* ---- 埋点 ---- */
      const stage = N.STAGES[this.stage] || N.STAGES[0];
      N.Track.log('stage_end', {
        stage: this.stage, name: stage.short, win: win ? 1 : 0,
        time: Math.round(this.time), kills: p.kills, level: p.level,
        boss: this.bossKilled, rush: this._rush ? 1 : 0,
        gold: this.gold, spent: this.goldSpent, daily: this.daily ? 1 : 0,
        endless: this.endless ? 1 : 0, threat: this.threat,
      });
      if (!win) {
        const srcId = this._deathSrc || this.lastHitBy || 'unknown';
        const srcDef = N.ENEMIES[srcId];
        const SRC_LABEL = {
          bossBeam: T('Boss 光束'), shock: T('冲击波'), hazard: T('轨道轰炸'),
          ebullet: T('虫群弹幕'), unknown: T('未知'),
        };
        N.Track.log('death', {
          reason: srcDef ? srcDef.name : (SRC_LABEL[srcId] || srcId),
          reasonId: srcId,
          stage: this.stage, time: Math.round(this.time), kills: p.kills,
          level: p.level, hp: Math.round(p.hp), endless: this.endless ? 1 : 0,
          threat: this.threat,
        });
      }
      N.Track.log('run_end', {
        win: win ? 1 : 0, gold: this.gold, spent: this.goldSpent,
        goldEarned: this.goldEarned, kills: p.kills, level: p.level,
        time: Math.round(this.time), daily: this.daily ? 1 : 0,
        endless: this.endless ? 1 : 0,
      });

      /* ---- 上报榜单成绩（仅无尽/每日，服务端校验；失败静默降级本地榜）---- */
      if ((this.endless || this.daily) && win) {
        N.Net.submitScore({
          endless: this.endless ? 1 : 0,
          daily: this.daily ? 1 : 0,
          date: this.daily ? this.daily.date : '',
          char: cid,
          time: Math.round(this.time),
          kills: p.kills, level: p.level, threat: this.threat || 0,
        });
      }

      if (win) { N.Audio.win(); N.Haptics.win(); N.Audio.bgmMood('menu'); }
      else { N.Audio.die(); N.Haptics.hurt(); N.Audio.bgmMood('menu'); }
      N.UI.el.toast.style.opacity = '0';
      N.UI.hideTutorial();

      N.UI.showOver(this, win);
    }
  }

  /* ==================== 启动 ==================== */
  const game = new Game();
  global.__game = game;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => game.boot());
  } else {
    game.boot();
  }
})(window);
