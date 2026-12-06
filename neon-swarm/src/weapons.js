/* =========================================================
   霓虹虫潮 · 武器运行时
   bolt 直线弹 / arc 链电 / field 力场 / mine 地雷 / beam 光束
   ========================================================= */
(function (global) {
  'use strict';
  const N = global.N;
  const { dist2, rnd, TAU, clamp } = N;

  /* 找最近的敌人 */
  function nearest(game, x, y, maxR, exclude) {
    let best = null, bd = maxR * maxR;
    const es = game.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead || e.spawnT > 0) continue;
      if (exclude && exclude.has(e.uid)) continue;
      // Boss 享有仇恨优先（等效距离打折），避免被小怪挡枪
      const d = dist2(x, y, e.x, e.y) * (e.boss ? 0.22 : 1);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /* 收集半径内所有敌人 */
  function inRadius(game, x, y, r, out) {
    out.length = 0;
    const es = game.enemies;
    const r2 = r * r;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead || e.spawnT > 0) continue;
      if (dist2(x, y, e.x, e.y) <= r2) out.push(e);
    }
    return out;
  }

  /* 点到线段距离平方 */
  function segDist2(px, py, ax, ay, bx, by) {
    const abx = bx - ax, aby = by - ay;
    const apx = px - ax, apy = py - ay;
    const len = abx * abx + aby * aby;
    let t = len > 0 ? (apx * abx + apy * aby) / len : 0;
    t = clamp(t, 0, 1);
    const cx = ax + abx * t, cy = ay + aby * t;
    const dx = px - cx, dy = py - cy;
    return dx * dx + dy * dy;
  }

  const W = {
    /* ---------------- 直线弹丸 ---------------- */
    bolt(game, w, dt, cfg, def) {
      w.t -= dt;
      if (w.t > 0) return;
      const p = game.player;
      const target = nearest(game, p.x, p.y, 900);
      if (!target) { w.t = 0.08; return; }

      const base = Math.atan2(target.y - p.y, target.x - p.x);
      const n = cfg.count + p.projAdd;
      const spread = cfg.spread || 0;
      for (let i = 0; i < n; i++) {
        const off = n > 1 ? (i - (n - 1) / 2) * spread : 0;
        const a = base + off + rnd(-0.012, 0.012);
        let ox = Math.cos(a) * (p.r + 6), oy = Math.sin(a) * (p.r + 6);
        if (cfg.ring) {
          // 环形齐射：从机体四周的无人机位置出膛
          const ra = (i / n) * TAU + p.orbitAng * 2;
          ox = Math.cos(ra) * 58; oy = Math.sin(ra) * 58;
          game.fx.trailDot(p.x + ox, p.y + oy, def.color, 9);
        }
        const b = game.spawnBullet(
          p.x + ox, p.y + oy,
          Math.cos(a) * cfg.speed, Math.sin(a) * cfg.speed,
          cfg.dmg * p.dmgMul, cfg.size, def.color
        );
        b.pierce = cfg.pierce;
        b.life = 1.5;
        if (cfg.explode) { b.explode = cfg.explode; b.explodeDmg = cfg.dmg * p.dmgMul * 0.7; }
      }
      w.t = cfg.cd / p.atkSpdMul;
      N.Audio.shoot();
      game.fx.muzzle(p.x, p.y, base, def.color);
    },

    /* ---------------- 链式闪电 ---------------- */
    arc(game, w, dt, cfg, def) {
      w.t -= dt;
      if (!w.zaps) w.zaps = [];
      for (let i = w.zaps.length - 1; i >= 0; i--) {
        w.zaps[i].life -= dt * 4;
        if (w.zaps[i].life <= 0) w.zaps.splice(i, 1);
      }
      if (w.t > 0) return;

      const p = game.player;
      let cur = nearest(game, p.x, p.y, cfg.range);
      if (!cur) { w.t = 0.1; return; }

      const hitSet = new Set();
      const pts = [{ x: p.x, y: p.y }];
      let dmg = cfg.dmg * p.dmgMul;
      let from = { x: p.x, y: p.y };

      for (let j = 0; j < cfg.jumps && cur; j++) {
        pts.push({ x: cur.x, y: cur.y });
        hitSet.add(cur.uid);
        const crit = Math.random() < p.critChance;
        cur.hurt(dmg * (crit ? p.critMul : 1), game, crit);
        game.fx.hitSpark(cur.x, cur.y, def.color, 4);
        if (cfg.burst) game.explodeAt(cur.x, cur.y, 74, cfg.burst * p.dmgMul, def.color, true);
        dmg *= cfg.falloff;
        from = cur;
        cur = nearest(game, from.x, from.y, cfg.range * 0.75, hitSet);
      }

      w.zaps.push({ pts, life: 1, color: def.color });
      w.t = cfg.cd / p.atkSpdMul;
      N.Audio.tone(1400, 0.08, 'square', 0.05, 400);
      game.fx.flashScreen(def.color, 0.06);
    },

    /* ---------------- 相位力场（范围持续伤害） ---------------- */
    field(game, w, dt, cfg, def) {
      const p = game.player;
      const R = cfg.radius * p.areaMul;
      w.R = R;
      w.t -= dt;

      // 视觉脉冲节拍
      if (w.pulse === undefined) w.pulse = 1;
      w.pulse = Math.max(0, w.pulse - dt / Math.max(0.12, cfg.tick));

      const list = game.grid.query(p.x, p.y, R, game._tmp);
      const r2 = R * R;

      // 持续减速 / 牵引（每帧）
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.dead || e.spawnT > 0) continue;
        if (dist2(p.x, p.y, e.x, e.y) > r2) continue;
        if (cfg.slow) e.slow = Math.max(e.slow, cfg.slow);
        if (cfg.pull && !e.boss) {
          const dx = p.x - e.x, dy = p.y - e.y;
          const d = Math.hypot(dx, dy) || 1;
          e.kbx += (dx / d) * cfg.pull * dt * 60 * 0.4;
          e.kby += (dy / d) * cfg.pull * dt * 60 * 0.4;
        }
      }

      if (w.t > 0) return;
      w.t = cfg.tick;
      w.pulse = 1;

      // 伤害结算
      const dmg = cfg.dmg * p.dmgMul;
      let hit = 0;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.dead || e.spawnT > 0) continue;
        if (dist2(p.x, p.y, e.x, e.y) > r2) continue;
        const crit = Math.random() < p.critChance;
        e.hurt(dmg * (crit ? p.critMul : 1), game, crit, !crit, true);
        hit++;
        if (crit) game.fx.hitSpark(e.x, e.y, def.color, 3);
      }
      if (hit > 0) N.Audio.hit();

      // 边缘火花，强化"力场"存在感
      const n = 2 + (w.lv || 1);
      for (let i = 0; i < n; i++) {
        const a = rnd(TAU);
        const rr = R * (0.94 + Math.random() * 0.1);
        game.fx.trailDot(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, def.color, 7);
      }
    },

    /* ---------------- 地雷 ---------------- */
    mine(game, w, dt, cfg, def) {
      w.t -= dt;
      if (w.t > 0) return;
      const p = game.player;
      const n = cfg.count;
      for (let i = 0; i < n; i++) {
        const a = rnd(TAU);
        const d = rnd(10, 46);
        game.spawnMine(
          p.x + Math.cos(a) * d, p.y + Math.sin(a) * d,
          cfg.dmg * p.dmgMul, cfg.radius * p.areaMul, cfg.life, def.color, cfg.chain
        );
      }
      w.t = cfg.cd / p.atkSpdMul;
      N.Audio.tone(240, 0.08, 'triangle', 0.06, 160);
    },

    /* ---------------- 蓄能光束 ---------------- */
    beam(game, w, dt, cfg, def) {
      const p = game.player;
      if (w.charge === undefined) w.charge = 0;
      w.t -= dt;

      if (w.t <= 0) {
        w.charge += dt / cfg.charge;
        if (Math.random() < 0.4) {
          const a = rnd(TAU), d = rnd(30, 70);
          game.fx.spark(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, def.color, -Math.cos(a) * 200, -Math.sin(a) * 200);
        }
        if (w.charge >= 1) {
          w.charge = 0;
          const target = nearest(game, p.x, p.y, 1000);
          const baseAng = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.face;
          const angles = cfg.triple ? [baseAng - 0.2, baseAng, baseAng + 0.2] : [baseAng];
          const width = cfg.width * p.areaMul;
          const len = cfg.len * p.areaMul;
          const dmg = cfg.dmg * p.dmgMul;

          for (let ai = 0; ai < angles.length; ai++) {
            const ang = angles[ai];
            const ex = p.x + Math.cos(ang) * len, ey = p.y + Math.sin(ang) * len;
            const es = game.enemies;
            for (let i = 0; i < es.length; i++) {
              const e = es[i];
              if (e.dead || e.spawnT > 0) continue;
              const d2 = segDist2(e.x, e.y, p.x, p.y, ex, ey);
              const rr = width * 0.5 + e.r;
              if (d2 <= rr * rr) {
                const crit = Math.random() < p.critChance;
                e.hurt(dmg * (crit ? p.critMul : 1), game, crit);
                e.kbx += Math.cos(ang) * 300; e.kby += Math.sin(ang) * 300;
              }
            }
            game.addBeam(p.x, p.y, ang, len, width, def.color);
          }
          game.shake(cfg.triple ? 12 : 9, 0.24);
          game.fx.flashScreen(def.color, 0.14);
          N.Audio.tone(90, 0.4, 'sawtooth', 0.14, 50);
          N.Audio.noise(0.35, 0.16, 1600, 0.8);
          w.t = cfg.cd / p.atkSpdMul;
        }
      }
    },
  };

  /* 每帧驱动所有武器 */
  function updateWeapons(game, dt) {
    const p = game.player;
    for (let i = 0; i < p.weapons.length; i++) {
      const w = p.weapons[i];
      const def = N.WEAPONS[w.id];
      if (!def) continue;
      const cfg = def.lv[w.lv - 1];
      const fn = W[def.type];
      if (fn) fn(game, w, dt, cfg, def);
    }
  }

  N.updateWeapons = updateWeapons;
  N.W = W;
  N.nearestEnemy = nearest;
  N.inRadius = inRadius;
})(window);
