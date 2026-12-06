/* =========================================================
   霓虹虫潮 · 实体层
   玩家 / 敌人 / 投射物 / 掉落 / 粒子 / 空间哈希
   ========================================================= */
(function (global) {
  'use strict';
  const N = global.N;
  const { clamp, rnd, rndInt, TAU, angTo, angLerp, dist, dist2 } = N;

  let UID = 1;

  /* ===================== 空间哈希 ===================== */
  class Grid {
    constructor(cell) {
      this.cell = cell || 80;
      this.map = new Map();
      this._stamp = 0;
    }
    clear() { this.map.clear(); }
    _k(cx, cy) { return cx * 1048576 + cy; }
    insert(e) {
      const c = this.cell;
      const cx = Math.floor(e.x / c), cy = Math.floor(e.y / c);
      const k = this._k(cx, cy);
      let a = this.map.get(k);
      if (!a) { a = []; this.map.set(k, a); }
      a.push(e);
    }
    query(x, y, r, out) {
      out.length = 0;
      const c = this.cell;
      const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
      const y0 = Math.floor((y - r) / c), y1 = Math.floor((y + r) / c);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const a = this.map.get(this._k(cx, cy));
          if (a) for (let i = 0; i < a.length; i++) out.push(a[i]);
        }
      }
      return out;
    }
  }

  /* ===================== 玩家 ===================== */
  class Player {
    constructor() {
      this.reset();
    }
    reset() {
      this.x = 0; this.y = 0;
      this.vx = 0; this.vy = 0;
      this.r = 26;
      this.face = -Math.PI / 2;
      this.baseSpeed = 242;
      this.baseHp = 180;
      this.speed = 242;
      this.metaDmgMul = 1;
      this.metaSpdMul = 1;
      this.metaCrit = 0;
      this.metaArmor = 0;
      this.metaRegen = 0;
      this.metaMagnet = 1;
      this.metaXp = 1;
      this.metaArea = 1;
      this.metaProj = 0;

      this.maxHp = 180; this.hp = 180;
      this.level = 1; this.xp = 0; this.xpNext = N.xpNeed(1);
      this.kills = 0;
      this.hitsTaken = 0;

      this.dmgMul = 1; this.atkSpdMul = 1;
      this.critChance = 0.05; this.critMul = 1.9;
      this.armor = 0; this.regen = 0;
      this.magnetR = 130; this.areaMul = 1;
      this.projAdd = 0; this.xpMul = 1;

      this.weapons = [];
      this.passives = {};
      this.invuln = 0;
      this.hurtFlash = 0;
      this.dead = false;
      this.revives = 0;

      this.orbitAng = 0;
      this.charge = 0;
      this.trail = [];
      this.bob = 0;

      // 超载
      this.od = 0;        // 0..1 蓄能
      this.odT = 0;       // 爆发剩余时间
      this.odTotal = 0;
    }

    addWeapon(id) {
      const w = this.weapons.find((x) => x.id === id);
      if (w) { w.lv = Math.min(N.WEAPONS[id].maxLv, w.lv + 1); return w; }
      const nw = { id, lv: 1, t: 0, ang: 0, hits: new Map() };
      this.weapons.push(nw);
      return nw;
    }
    hasWeapon(id) { return !!this.weapons.find((x) => x.id === id); }
    weaponLv(id) { const w = this.weapons.find((x) => x.id === id); return w ? w.lv : 0; }

    recalc() {
      const p = this.passives;
      const L = (k) => p[k] || 0;
      const odOn = this.odT > 0;
      this.dmgMul = (this.metaDmgMul || 1) * (1 + L('damage') * N.PASSIVES.damage.per) * (odOn ? 1.4 : 1);
      this.atkSpdMul = (this.metaSpdMul || 1) * (1 + L('atkspd') * N.PASSIVES.atkspd.per) * (odOn ? 1.9 : 1);
      this.critChance = 0.05 + this.metaCrit + L('crit') * N.PASSIVES.crit.per;
      this.armor = Math.min(0.6, this.metaArmor + L('armor') * N.PASSIVES.armor.per);
      this.regen = this.metaRegen + L('regen') * N.PASSIVES.regen.per;
      this.magnetR = 130 * this.metaMagnet * (1 + L('magnet') * N.PASSIVES.magnet.per);
      this.areaMul = this.metaArea * (1 + L('area') * N.PASSIVES.area.per);
      this.projAdd = this.metaProj + L('proj');
      this.xpMul = this.metaXp * (1 + L('xp') * N.PASSIVES.xp.per);

      const newMax = Math.round(this.baseHp * (1 + L('hp') * N.PASSIVES.hp.per));
      if (newMax > this.maxHp) this.hp += newMax - this.maxHp;
      this.maxHp = newMax;
      this.speed = this.baseSpeed * (1 + L('speed') * N.PASSIVES.speed.per) * (odOn ? 1.12 : 1);
    }

    /* 超载蓄能：返回 true 表示刚好充满 */
    addOd(v) {
      if (this.odT > 0) return false;
      this.od = Math.min(1, this.od + v);
      return this.od >= 1;
    }

    takeDamage(dmg, game, src) {
      if (this.invuln > 0 || this.dead) return false;
      if (src) game.lastHitBy = src;
      const desperate = this.hp / this.maxHp < 0.3 ? 0.7 : 1;
      const dayMul = game.dailyMul ? game.dailyMul.dmgTaken : 1;
      const real = Math.max(1, dmg * (1 - this.armor) * desperate * dayMul);
      this.hp -= real;
      this.hitsTaken++;
      this.invuln = 0.75;
      this.hurtFlash = 1;
      N.Audio.hurt();
      N.Haptics.hurt();
      game.shake(6, 0.18);
      game.fx.hitSpark(this.x, this.y, '#ff4d4d', 8);
      const es = game.enemies;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.dead) continue;
        const dx = e.x - this.x, dy = e.y - this.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 175) {
          const k = (175 - d) / 175;
          e.kbx += (dx / d) * 520 * k;
          e.kby += (dy / d) * 520 * k;
        }
      }
      game.fx.shockwave(this.x, this.y, 150, '#ff4d4d');
      if (this.hp <= 0) {
        if (this.revives > 0) {
          this.revives--;
          this.hp = this.maxHp * 0.6;
          this.invuln = 2.2;
          game.fx.shockwave(this.x, this.y, 260, '#3ff2e0');
          game.toast(T('备用机体启动'));
          N.Audio.charge();
        } else {
          this.hp = 0; this.dead = true;
        }
      }
      return true;
    }

    heal(v) { this.hp = Math.min(this.maxHp, this.hp + v); }

    gainXp(v, game) {
      this.xp += v * this.xpMul;
      let up = 0;
      while (this.xp >= this.xpNext) {
        this.xp -= this.xpNext;
        this.level++;
        this.xpNext = N.xpNeed(this.level);
        up++;
        if (up > 6) { this.xp = 0; break; }
      }
      return up;
    }

    update(dt, game) {
      const inp = N.Input;
      let dx = inp.x, dy = inp.y;
      const mag = inp.mag || 0;
      const spd = this.speed * mag;
      this.vx = dx * spd;
      this.vy = dy * spd;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (!isFinite(this.x) || !isFinite(this.y)) { this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; }

      if (mag > 0.05) this.face = N.angLerp(this.face, Math.atan2(dy, dx), Math.min(1, dt * 16));

      this.bob += dt * (mag > 0.05 ? 14 : 4);
      if (this.invuln > 0) this.invuln -= dt;
      if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 3);
      if (this.regen > 0 && this.hp < this.maxHp) this.heal(this.regen * dt);

      // 超载倒计时
      if (this.odT > 0) {
        this.odT -= dt;
        if (this.odT <= 0) {
          this.odT = 0;
          this.recalc();
          game.toast(T('超载结束'));
        }
      }

      this.trail.push(this.x, this.y);
      if (this.trail.length > 16) this.trail.splice(0, 2);

      this.orbitAng += dt * 3.0;
    }
  }

  /* ===================== 敌人 ===================== */
  class Enemy {
    constructor() { this.reset(); }
    reset() {
      this.uid = UID++;
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
      this.hp = 1; this.maxHp = 1;
      this.speed = 60; this.dmg = 5; this.r = 12;
      this.xp = 1; this.def = null;
      this.ang = 0; this.spin = 0;
      this.flash = 0; this.kbx = 0; this.kby = 0;
      this.dead = false;
      this.t = 0;
      this.st = 'move';
      this.stT = 0;
      this.shootT = rnd(0.5, 2);
      this.skillT = {};
      this.elite = false;
      this.affix = null;
      this.boss = false;
      this.scale = 1;
      this.spawnT = 0.35;
      this.hpBar = 0;
      this.slow = 0;
      this.armorVal = 0;
      this.spiralA = 0;
      this.spiralT = 0;
    }

    init(typeId, x, y, game, opts) {
      const d = N.ENEMIES[typeId];
      this.type = typeId; this.def = d;
      this.x = x; this.y = y;
      this.r = d.r; this.speed = d.speed;
      this.boss = !!d.boss;
      // 关卡偏移：第2关相当于第1关结束时的强度
      const stOff = (game.stage || 0) * N.STAGE_TIME;
      const tScale = game.time + stOff;
      const hs = this.boss ? (1 + (game.stage || 0) * 0.7) : N.hpScale(tScale);
      this.maxHp = d.hp * hs;
      this.dmg = d.dmg * N.dmgScale(tScale);
      this.xp = d.xp;
      this.ang = rnd(TAU);
      this.spin = d.spin || 0;
      this.spawnT = 0.35;
      this.armorVal = d.armor || 0;
      if (this.boss) { this.spawnT = 1.0; this.scale = 1; }

      // 精英
      if (opts && opts.elite && !this.boss) {
        this.elite = true;
        const keys = Object.keys(N.AFFIXES);
        this.affix = opts.affix || keys[(Math.random() * keys.length) | 0];
        this.maxHp *= 2.3;
        this.dmg *= 1.15;
        this.xp *= 4;
        this.r *= 1.12;
        if (this.affix === 'rage') this.speed *= 1.45;
        if (this.affix === 'armor') { this.armorVal = Math.max(this.armorVal, 0.5); this.maxHp *= 1.25; }
        this.spawnT = 0.5;
      }
      this.hp = this.maxHp;
      return this;
    }

    hurt(dmg, game, crit, quiet, soft) {
      let real = dmg;
      if (this.armorVal) real *= 1 - this.armorVal;
      this.hp -= real;
      this.flash = Math.max(this.flash, soft ? 0.32 : 1);
      this.hpBar = 1.6;
      if (!quiet) game.fx.damageText(this.x, this.y - this.r - 6, Math.round(real), crit);
      if (crit) game.fx.hitSpark(this.x, this.y, '#ffd23f', 5);
      if (this.hp <= 0 && !this.dead) this.die(game);
      return real;
    }

    die(game) {
      this.dead = true;
      game.onEnemyKilled(this);
      N.Audio.kill();
      const col = this.def.color;
      game.fx.explode(this.x, this.y, col, this.boss ? 40 : (this.elite ? 18 : 9), this.r);
      if (this.boss) {
        game.shake(16, 0.6);
        game.fx.shockwave(this.x, this.y, 420, col);
      } else if (this.elite) {
        game.shake(5, 0.2);
        game.fx.shockwave(this.x, this.y, 130, col);
      }

      // 分裂（天赋）
      if (this.def.split) {
        const s = this.def.split;
        for (let i = 0; i < s.n; i++) {
          const a = (i / s.n) * TAU + rnd(0.5);
          game.spawnEnemy(s.into, this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r);
        }
      }
      // 词缀：爆裂 / 分裂
      if (this.affix === 'volatile') {
        game.explodeAt(this.x, this.y, 128, this.dmg * 1.6, '#ffd23f', false, true);
      } else if (this.affix === 'split') {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + rnd(0.4);
          game.spawnEnemy('spawnling', this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r);
        }
      }
      game.dropLoot(this);
    }

    update(dt, game) {
      this.t += dt;
      if (this.spawnT > 0) this.spawnT -= dt;
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 7);
      if (this.hpBar > 0) this.hpBar -= dt;
      if (this.slow > 0) this.slow = Math.max(0, this.slow - dt * 0.7);

      const p = game.player;
      const dx = p.x - this.x, dy = p.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;

      if (this.spawnT > 0) {
        this.ang = angLerp(this.ang, Math.atan2(ny, nx) + Math.PI / 2, Math.min(1, dt * 4));
        return;
      }

      // 朝向玩家（贴图正面为 -Y）
      const faceTarget = Math.atan2(ny, nx) + Math.PI / 2;
      this.ang = angLerp(this.ang, faceTarget, Math.min(1, dt * (this.boss ? 2.2 : 6)));

      const def = this.def;
      const spd = this.speed * (1 - this.slow);

      if (this.boss) { this._bossAI(dt, game, nx, ny, d, spd); }
      else if (def.bomb) { this._bombAI(dt, game, nx, ny, d, spd); }
      else if (def.charge) { this._chargeAI(dt, game, nx, ny, d, spd); }
      else if (def.shoot) { this._shootAI(dt, game, nx, ny, d, spd); }
      else {
        this.x += nx * spd * dt;
        this.y += ny * spd * dt;
      }

      // 击退
      if (this.kbx || this.kby) {
        this.x += this.kbx * dt;
        this.y += this.kby * dt;
        const damp = Math.pow(0.001, dt);
        this.kbx *= damp; this.kby *= damp;
        if (Math.abs(this.kbx) < 1) this.kbx = 0;
        if (Math.abs(this.kby) < 1) this.kby = 0;
      }

      // 接触伤害
      const rr = this.r + p.r;
      if (dist2(this.x, this.y, p.x, p.y) < rr * rr) {
        if (p.takeDamage(this.dmg, game, this.type)) {
          this.kbx = -nx * 220; this.kby = -ny * 220;
        }
      }
    }

    _bombAI(dt, game, nx, ny, d, spd) {
      const b = this.def.bomb;
      if (this.st === 'fuse') {
        this.stT -= dt;
        if (Math.random() < 0.5) game.fx.hitSpark(this.x, this.y, '#ffd23f', 2);
        if (this.stT <= 0) {
          game.explodeAt(this.x, this.y, b.radius, b.dmg * N.dmgScale(game.time), '#ffd23f', false, true, null, this.type);
          this.die(game);
        }
        return;
      }
      this.x += nx * spd * dt;
      this.y += ny * spd * dt;
      if (d < b.range) { this.st = 'fuse'; this.stT = b.fuse; N.Audio.charge(); }
    }

    _chargeAI(dt, game, nx, ny, d, spd) {
      const c = this.def.charge;
      this.stT -= dt;
      if (this.st === 'move') {
        this.x += nx * spd * dt;
        this.y += ny * spd * dt;
        if (d < c.range && this.stT <= 0) { this.st = 'wind'; this.stT = c.wind; }
      } else if (this.st === 'wind') {
        this.x -= nx * 26 * dt; this.y -= ny * 26 * dt;
        if (this.stT <= 0) {
          this.st = 'dash'; this.stT = c.dur;
          this._cdx = nx; this._cdy = ny;
          N.Audio.hit();
        }
      } else if (this.st === 'dash') {
        this.x += this._cdx * c.spd * dt;
        this.y += this._cdy * c.spd * dt;
        game.fx.trailDot(this.x, this.y, this.def.color, this.r * 0.8);
        if (this.stT <= 0) { this.st = 'move'; this.stT = c.cd; }
      } else {
        this.x += nx * spd * 0.4 * dt;
        this.y += ny * spd * 0.4 * dt;
        if (this.stT <= 0) this.st = 'move';
      }
    }

    _shootAI(dt, game, nx, ny, d, spd) {
      const s = this.def.shoot;
      const ideal = s.range * 0.62;
      let mv = 0;
      if (d > ideal + 30) mv = 1;
      else if (d < ideal - 60) mv = -0.7;
      const strafe = Math.sin(this.t * 1.6) * 0.6;
      this.x += (nx * mv + -ny * strafe) * spd * dt;
      this.y += (ny * mv + nx * strafe) * spd * dt;

      this.shootT -= dt * (this.affix === 'rage' ? 1.4 : 1);
      if (this.shootT <= 0 && d < s.range) {
        this.shootT = s.cd;
        const cnt = s.count + (this.elite ? 1 : 0);
        for (let i = 0; i < cnt; i++) {
          const a = Math.atan2(ny, nx) + (i - (cnt - 1) / 2) * 0.18;
          game.spawnEBullet(this.x, this.y, Math.cos(a) * s.speed, Math.sin(a) * s.speed, s.dmg * N.dmgScale(game.time), 7, this.def.color, this.type);
        }
        N.Audio.tone(300, 0.1, 'sawtooth', 0.05, 180);
      }
    }

    _bossAI(dt, game, nx, ny, d, spd) {
      const def = this.def;

      // 螺旋弹幕状态优先
      if (this.spiralT > 0) {
        this.spiralT -= dt;
        this.spiralA += dt * 2.6;
        this._spiralAcc = (this._spiralAcc || 0) - dt;
        const cfg = def.spiral;
        if (this._spiralAcc <= 0) {
          this._spiralAcc = cfg.rate;
          for (let k = 0; k < cfg.arms; k++) {
            const a = this.spiralA + (k / cfg.arms) * TAU;
            game.spawnEBullet(this.x + Math.cos(a) * this.r * 0.7, this.y + Math.sin(a) * this.r * 0.7,
              Math.cos(a) * cfg.speed, Math.sin(a) * cfg.speed, cfg.dmg * N.dmgScale(game.time), 8, def.color, this.type);
          }
          N.Audio.tone(520, 0.06, 'square', 0.04, 340);
        }
      }

      // 缓慢逼近（螺旋/蓄力时站桩）
      if (this.st !== 'dash' && this.spiralT <= 0) {
        this.x += nx * spd * 0.85 * dt;
        this.y += ny * spd * 0.85 * dt;
      }

      for (const sk of def.skills) {
        this.skillT[sk] = (this.skillT[sk] || rnd(1, 3)) - dt;
        if (this.skillT[sk] > 0) continue;
        const cfg = def[sk];
        if (!cfg) continue;

        if (sk === 'summon') {
          this.skillT[sk] = cfg.cd;
          for (let i = 0; i < cfg.n; i++) {
            const a = (i / cfg.n) * TAU + rnd(0.6);
            game.spawnEnemy(cfg.type, this.x + Math.cos(a) * (this.r + 30), this.y + Math.sin(a) * (this.r + 30));
          }
          game.fx.shockwave(this.x, this.y, this.r * 2.4, def.color);
          N.Audio.tone(180, 0.3, 'sawtooth', 0.1, 90);
        } else if (sk === 'ring') {
          this.skillT[sk] = cfg.cd;
          for (let i = 0; i < cfg.n; i++) {
            const a = (i / cfg.n) * TAU + this.t * 0.5;
            game.spawnEBullet(this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r,
              Math.cos(a) * cfg.speed, Math.sin(a) * cfg.speed, cfg.dmg * N.dmgScale(game.time), 9, def.color, this.type);
          }
          game.fx.shockwave(this.x, this.y, this.r * 1.8, '#ffffff');
          N.Audio.tone(420, 0.25, 'square', 0.09, 200);
        } else if (sk === 'dash' || sk === 'charge') {
          if (this.st !== 'dash') {
            this.skillT[sk] = cfg.cd + cfg.dur;
            this.st = 'dash'; this.stT = cfg.dur;
            this._cdx = nx; this._cdy = ny;
            game.fx.shockwave(this.x, this.y, this.r * 2, '#ffffff');
            N.Audio.charge();
          }
        } else if (sk === 'beam') {
          this.skillT[sk] = cfg.cd;
          game.spawnBossBeam(this, cfg, nx, ny);
        } else if (sk === 'spiral') {
          this.skillT[sk] = cfg.cd + cfg.dur;
          this.spiralT = cfg.dur;
          this._spiralAcc = 0;
          game.fx.shockwave(this.x, this.y, this.r * 2.2, def.color);
          N.Audio.tone(300, 0.4, 'sawtooth', 0.1, 700);
        } else if (sk === 'blink') {
          this.skillT[sk] = cfg.cd;
          const a = rnd(TAU), dist0 = rnd(240, 360);
          game.fx.shockwave(this.x, this.y, this.r * 1.6, def.color);
          this.x = game.player.x + Math.cos(a) * dist0;
          this.y = game.player.y + Math.sin(a) * dist0;
          game.fx.shockwave(this.x, this.y, this.r * 1.6, def.color);
          N.Audio.tone(900, 0.16, 'sine', 0.08, 200);
        } else if (sk === 'slam') {
          this.skillT[sk] = cfg.cd;
          game.spawnShock(this.x, this.y, cfg.r, cfg.speed, cfg.dmg * N.dmgScale(game.time), def.color);
          game.fx.shockwave(this.x, this.y, this.r * 2.6, '#ffffff');
          game.shake(12, 0.4);
          N.Audio.tone(70, 0.5, 'sawtooth', 0.18, 40);
          N.Audio.noise(0.4, 0.16, 300, 0.6, 'lowpass');
        }
      }

      if (this.st === 'dash') {
        this.stT -= dt;
        const sp = (def.dash || def.charge).spd;
        this.x += this._cdx * sp * dt;
        this.y += this._cdy * sp * dt;
        game.fx.trailDot(this.x, this.y, def.color, this.r);
        if (this.stT <= 0) this.st = 'move';
      }
    }
  }

  /* ===================== 投射物 ===================== */
  class Bullet {
    constructor() { this.reset(); }
    reset() {
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
      this.dmg = 0; this.r = 6; this.life = 1.4;
      this.pierce = 0; this.color = '#3ff2e0';
      this.dead = false; this.hits = null;
      this.ang = 0; this.kind = 'bolt'; this.trail = 0;
      this.owner = null;
      this.explode = 0; this.explodeDmg = 0;
    }
    update(dt, game) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
      if (this.life <= 0) { this.dead = true; return; }
      const p = game.player;
      if (dist2(this.x, this.y, p.x, p.y) > 1400 * 1400) { this.dead = true; return; }

      const list = game.grid.query(this.x, this.y, this.r + 40, game._tmp);
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.dead || e.spawnT > 0) continue;
        if (this.hits && this.hits.has(e.uid)) continue;
        const rr = this.r + e.r;
        if (dist2(this.x, this.y, e.x, e.y) <= rr * rr) {
          const crit = Math.random() < p.critChance;
          const dmg = this.dmg * (crit ? p.critMul : 1);
          e.hurt(dmg, game, crit);
          e.kbx += (this.vx / 900) * 90; e.kby += (this.vy / 900) * 90;
          game.fx.hitSpark(this.x, this.y, this.color, 4);
          N.Audio.hit();
          if (this.explode) game.explodeAt(this.x, this.y, this.explode, this.explodeDmg, this.color, true);
          if (this.hits) this.hits.add(e.uid);
          if (this.pierce > 0) { this.pierce--; }
          else { this.dead = true; break; }
        }
      }
    }
  }

  class EBullet {
    constructor() { this.reset(); }
    reset() {
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
      this.dmg = 0; this.r = 7; this.life = 6;
      this.color = '#ff5a3c'; this.dead = false; this.spin = 0;
      this.src = null;
    }
    update(dt, game) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt;
      this.spin += dt * 8;
      if (this.life <= 0) { this.dead = true; return; }
      const p = game.player;
      const rr = this.r + p.r * 0.8;
      if (dist2(this.x, this.y, p.x, p.y) <= rr * rr) {
        if (p.takeDamage(this.dmg, game, this.src || 'ebullet')) this.dead = true;
      }
    }
  }

  /* ===================== 掉落物 ===================== */
  class Pickup {
    constructor() { this.reset(); }
    reset() {
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
      this.kind = 'xp';
      this.value = 1;
      this.dead = false;
      this.t = 0;
      this.pull = false;
      this.mag = 0;
      this.r = 8;
    }
    update(dt, game) {
      this.t += dt;
      const p = game.player;
      const dx = p.x - this.x, dy = p.y - this.y;
      const d = Math.hypot(dx, dy) || 1;

      if (this.vx || this.vy) {
        this.x += this.vx * dt; this.y += this.vy * dt;
        const damp = Math.pow(0.0008, dt);
        this.vx *= damp; this.vy *= damp;
        if (Math.abs(this.vx) < 2) this.vx = 0;
        if (Math.abs(this.vy) < 2) this.vy = 0;
      }

      const range = this.kind === 'chest' ? 0 : p.magnetR * (this.kind === 'gold' ? 1.15 : 1);
      if (d < range) this.pull = true;
      if (this.pull) {
        this.mag = Math.min(1, this.mag + dt * 4);
        const spd = 380 + this.mag * 700;
        this.x += (dx / d) * spd * dt;
        this.y += (dy / d) * spd * dt;
      }

      const rr = p.r + (this.kind === 'chest' ? 30 : 14);
      if (d < rr) { this.collect(game); }
    }
    collect(game) {
      this.dead = true;
      const p = game.player;
      if (this.kind === 'xp') {
        N.Audio.pickup();
        game.fx.hitSpark(this.x, this.y, '#3ff2e0', 3);
        const up = p.gainXp(this.value, game);
        if (up > 0) game.requestLevelUp();
      } else if (this.kind === 'gold') {
        N.Audio.tone(1560, 0.06, 'triangle', 0.06, 2100);
        game.gold += this.value;
        game.fx.damageText(this.x, this.y - 12, '+' + this.value, false, '#ffb340');
      } else if (this.kind === 'heal') {
        N.Audio.tone(660, 0.14, 'sine', 0.09, 990);
        p.heal(this.value);
        game.fx.hitSpark(this.x, this.y, '#7dffb0', 8);
      } else if (this.kind === 'chest') {
        game.openChest();
      }
    }
  }

  /* ===================== 粒子 ===================== */
  class Particle {
    constructor() { this.reset(); }
    reset() {
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
      this.life = 0; this.max = 1;
      this.size = 2; this.color = '#fff';
      this.dead = false; this.drag = 0.9;
      this.kind = 'dot';
      this.grow = 0;
      this.ang = 0; this.spin = 0;
    }
    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const d = Math.pow(this.drag, dt * 60);
      this.vx *= d; this.vy *= d;
      this.life -= dt;
      this.ang += this.spin * dt;
      if (this.life <= 0) this.dead = true;
    }
  }

  class FloatText {
    constructor() { this.reset(); }
    reset() {
      this.x = 0; this.y = 0; this.vy = -46;
      this.life = 0.75; this.max = 0.75;
      this.text = ''; this.color = '#fff';
      this.dead = false; this.crit = false; this.size = 13;
    }
    update(dt) {
      this.y += this.vy * dt;
      this.vy *= Math.pow(0.02, dt);
      this.life -= dt;
      if (this.life <= 0) this.dead = true;
    }
  }

  N.Grid = Grid;
  N.Player = Player;
  N.Enemy = Enemy;
  N.Bullet = Bullet;
  N.EBullet = EBullet;
  N.Pickup = Pickup;
  N.Particle = Particle;
  N.FloatText = FloatText;
})(window);
