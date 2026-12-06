/* =========================================================
   霓虹虫潮 · 渲染层
   贴图化单位 / 程序化发光 / 无限废土地表 / 特效 / 后期
   ========================================================= */
(function (global) {
  'use strict';
  const N = global.N;
  const { clamp, rnd, TAU, rgba, lerp } = N;

  /* ============ 发光贴图缓存 ============ */
  const glowCache = new Map();
  function glowSprite(color) {
    let c = glowCache.get(color);
    if (c) return c;
    const S = 64;
    c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const rgb = N.hexToRgb(color);
    const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grd.addColorStop(0, rgba(rgb[0], rgb[1], rgb[2], 1));
    grd.addColorStop(0.28, rgba(rgb[0], rgb[1], rgb[2], 0.55));
    grd.addColorStop(0.62, rgba(rgb[0], rgb[1], rgb[2], 0.14));
    grd.addColorStop(1, rgba(rgb[0], rgb[1], rgb[2], 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
    glowCache.set(color, c);
    return c;
  }

  function hash2(x, y) {
    let h = (x | 0) * 374761393 + (y | 0) * 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    return (h ^ (h >>> 16)) >>> 0;
  }

  /* 幕次色调 */
  const ACT_TINT = [
    [63, 242, 224],
    [125, 255, 176],
    [255, 179, 64],
    [199, 125, 255],
    [255, 61, 139],
  ];

  const R = {
    ctx: null, canvas: null,
    camX: 0, camY: 0,
    shakeX: 0, shakeY: 0, shakeT: 0, shakeAmp: 0,
    flash: null,
    _bgTile: null,
    W: 720, H: 1600, S: 1,
    t: 0,

    init(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      this.buildBgTile();
      this._hurtEl = document.getElementById('fxHurt');
      this.resize();
    },

    buildBgTile() {
      const S = 512;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d');
      g.fillStyle = '#070b11';
      g.fillRect(0, 0, S, S);

      g.strokeStyle = 'rgba(48,98,116,0.30)';
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i <= S; i += 32) {
        g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, S);
        g.moveTo(0, i + 0.5); g.lineTo(S, i + 0.5);
      }
      g.stroke();

      g.strokeStyle = 'rgba(66,142,164,0.24)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let i = 0; i <= S; i += 128) {
        g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, S);
        g.moveTo(0, i + 0.5); g.lineTo(S, i + 0.5);
      }
      g.stroke();

      for (let i = 0; i < 900; i++) {
        const x = Math.random() * S, y = Math.random() * S;
        const a = Math.random() * 0.05;
        g.fillStyle = 'rgba(120,190,200,' + a + ')';
        g.fillRect(x, y, 1.5, 1.5);
      }
      for (let x = 0; x <= S; x += 128) {
        for (let y = 0; y <= S; y += 128) {
          g.fillStyle = 'rgba(63,242,224,0.14)';
          g.fillRect(x - 1.5, y - 1.5, 3, 3);
        }
      }
      this._bgTile = c;
    },

    resize() {
      const d = N.DEV;
      this.W = d.w; this.H = d.h; this.S = d.scale;
    },

    shake(amp, dur) {
      this.shakeAmp = Math.max(this.shakeAmp, amp);
      this.shakeT = Math.max(this.shakeT, dur);
    },

    /* ==================== 主绘制 ==================== */
    draw(game, dt) {
      const ctx = this.ctx;
      const W = this.W, H = this.H;
      this.t += dt;

      const p = game.player;
      const k = 1 - Math.pow(0.0001, dt);
      this.camX = lerp(this.camX, p.x, k);
      this.camY = lerp(this.camY, p.y, k);

      if (this.shakeT > 0) {
        this.shakeT -= dt;
        const a = this.shakeAmp * (this.shakeT > 0 ? 1 : 0);
        this.shakeX = rnd(-a, a);
        this.shakeY = rnd(-a, a);
        if (this.shakeT <= 0) { this.shakeAmp = 0; this.shakeX = this.shakeY = 0; }
      }

      ctx.setTransform(this.S, 0, 0, this.S, 0, 0);
      ctx.imageSmoothingEnabled = true;

      ctx.fillStyle = '#070b11';
      ctx.fillRect(0, 0, W, H);

      const ox = W / 2 - this.camX + this.shakeX;
      const oy = H * 0.56 - this.camY + this.shakeY;

      this.drawBackground(ctx, ox, oy, W, H);
      this.drawDecor(ctx, ox, oy, W, H);
      this.drawActTint(ctx, game, W, H);

      // 玩家周围氛围光
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.10;
      const amb = 400;
      ctx.drawImage(glowSprite('#1d8f9c'), W / 2 - amb, H * 0.56 - amb, amb * 2, amb * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      ctx.save();
      ctx.translate(ox, oy);

      /* 地面层 */
      this.drawField(ctx, game);
      this.drawHazards(ctx, game);
      this.drawMines(ctx, game);
      this.drawShocks(ctx, game);
      this.drawBeams(ctx, game);
      this.drawPickups(ctx, game);

      /* 敌人 */
      const es = game.enemies;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.boss) continue;
        this.drawEnemy(ctx, e);
      }

      /* 玩家 */
      if (!p.dead) this.drawPlayer(ctx, game);
      else this.drawWreck(ctx, p);

      /* 投射物 */
      this.drawBullets(ctx, game);

      /* Boss 置顶 */
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (e.boss) this.drawEnemy(ctx, e);
      }

      this.drawParticles(ctx, game);
      this.drawTexts(ctx, game);

      ctx.restore();

      this.drawPost(ctx, game);
    },

    /* ==================== 背景 ==================== */
    drawBackground(ctx, ox, oy, W, H) {
      const T = 512;
      const tile = this._bgTile;
      let sx = ((ox % T) + T) % T;
      let sy = ((oy % T) + T) % T;
      const x0 = Math.floor(-sx), y0 = Math.floor(-sy);
      for (let x = x0; x < W; x += T) {
        for (let y = y0; y < H; y += T) {
          ctx.drawImage(tile, x | 0, y | 0);
        }
      }
    },

    drawActTint(ctx, game, W, H) {
      const c = ACT_TINT[(game.stage || 0) % ACT_TINT.length];
      if (!c) return;
      ctx.save();
      // 全屏基础色偏（乘法压暗 + 染色）
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.06)';
      ctx.fillRect(0, 0, W, H);
      // 中心光晕
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(W / 2, H * 0.56, 80, W / 2, H * 0.56, Math.max(W, H) * 0.8);
      g.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.07)');
      g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // 边缘暗角，强化氛围
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    },

    drawDecor(ctx, ox, oy, W, H) {
      const CH = 900;
      const cx0 = Math.floor((-ox) / CH), cx1 = Math.floor((W - ox) / CH);
      const cy0 = Math.floor((-oy) / CH), cy1 = Math.floor((H - oy) / CH);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cy = cy0; cy <= cy1; cy++) {
          const seed = hash2(cx, cy);
          const rng = N.mulberry32(seed);
          const n = 3 + (seed % 3);
          for (let i = 0; i < n; i++) {
            const wx = cx * CH + rng() * CH;
            const wy = cy * CH + rng() * CH;
            const x = wx + ox, y = wy + oy;
            if (x < -200 || x > W + 200 || y < -200 || y > H + 200) continue;
            const kind = (rng() * 6) | 0;
            const rot = rng() * TAU;
            const sc = 0.7 + rng() * 0.9;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.scale(sc, sc);
            ctx.globalAlpha = 0.42;
            if (kind === 0) this.decorSlab(ctx, rng);
            else if (kind === 1) this.decorPipe(ctx, rng);
            else if (kind === 2) this.decorCrack(ctx, rng);
            else if (kind === 3) this.decorSign(ctx, rng);
            else if (kind === 4) this.decorRubble(ctx, rng);
            else this.decorHull(ctx, rng);
            ctx.restore();
          }
        }
      }
      ctx.globalAlpha = 1;
    },

    decorSlab(ctx, rng) {
      const w = 60 + rng() * 90, h = 26 + rng() * 40;
      ctx.fillStyle = 'rgba(18,30,40,0.85)';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(50,100,120,0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(255,179,64,0.12)';
      ctx.beginPath();
      ctx.moveTo(-w / 2, h / 2 - 4); ctx.lineTo(w / 2, h / 2 - 4);
      ctx.stroke();
    },

    decorPipe(ctx, rng) {
      const r = 16 + rng() * 24;
      ctx.strokeStyle = 'rgba(40,80,96,0.45)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(63,242,224,0.10)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(10,18,24,0.9)';
      ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, TAU); ctx.fill();
    },

    decorCrack(ctx, rng) {
      ctx.strokeStyle = 'rgba(70,140,160,0.20)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let x = -50, y = 0;
      ctx.moveTo(x, y);
      for (let i = 0; i < 6; i++) {
        x += 16 + rng() * 12;
        y += (rng() - 0.5) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    },

    decorSign(ctx, rng) {
      const w = 46, h = 64;
      ctx.fillStyle = 'rgba(20,14,10,0.8)';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = 'rgba(255,179,64,0.16)';
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(-w / 2, -h / 2 + i * 16);
        ctx.rotate(-0.5);
        ctx.fillRect(0, 0, w * 1.6, 6);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(255,179,64,0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
    },

    decorRubble(ctx, rng) {
      for (let i = 0; i < 5; i++) {
        const a = rng() * TAU, d = rng() * 40;
        const s = 4 + rng() * 9;
        ctx.fillStyle = 'rgba(26,40,50,0.9)';
        ctx.save();
        ctx.translate(Math.cos(a) * d, Math.sin(a) * d);
        ctx.rotate(rng() * TAU);
        ctx.fillRect(-s / 2, -s / 2, s, s * 0.8);
        ctx.restore();
      }
    },

    /* 巨型结构剪影：给场景一点纵深 */
    decorHull(ctx, rng) {
      const w = 90 + rng() * 120, h = 40 + rng() * 50;
      ctx.fillStyle = 'rgba(9,14,19,0.95)';
      ctx.beginPath();
      ctx.moveTo(-w / 2, h / 2);
      ctx.lineTo(-w * 0.34, -h / 2);
      ctx.lineTo(w * 0.3, -h * 0.42);
      ctx.lineTo(w / 2, h * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,120,140,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(63,242,224,0.07)';
      ctx.beginPath();
      for (let i = 1; i < 4; i++) {
        ctx.moveTo(-w / 2 + (w / 4) * i, -h / 2);
        ctx.lineTo(-w / 2 + (w / 4) * i, h / 2);
      }
      ctx.stroke();
    },

    /* ==================== 力场 ==================== */
    drawField(ctx, game) {
      const p = game.player;
      const ws = p.weapons;
      for (let i = 0; i < ws.length; i++) {
        const w = ws[i];
        const def = N.WEAPONS[w.id];
        if (!def || def.type !== 'field') continue;
        const cfg = def.lv[w.lv - 1];
        const R0 = w.R || cfg.radius * p.areaMul;
        const pulse = w.pulse || 0;
        const col = def.color;
        const rgb = N.hexToRgb(col);
        const evo = !!def.evolved;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // 内部辉光
        const grd = ctx.createRadialGradient(p.x, p.y, R0 * 0.1, p.x, p.y, R0);
        grd.addColorStop(0, rgba(rgb[0], rgb[1], rgb[2], 0.02));
        grd.addColorStop(0.68, rgba(rgb[0], rgb[1], rgb[2], 0.05 + pulse * 0.03));
        grd.addColorStop(0.93, rgba(rgb[0], rgb[1], rgb[2], 0.13 + pulse * 0.12));
        grd.addColorStop(1, rgba(rgb[0], rgb[1], rgb[2], 0));
        ctx.fillStyle = grd;
        ctx.beginPath(); ctx.arc(p.x, p.y, R0, 0, TAU); ctx.fill();

        // 旋转刻度环
        ctx.strokeStyle = rgba(rgb[0], rgb[1], rgb[2], 0.30 + pulse * 0.3);
        ctx.lineWidth = 2;
        const rot = this.t * (evo ? -1.1 : 0.7);
        const seg = evo ? 36 : 24;
        for (let k = 0; k < seg; k++) {
          if ((k + Math.floor(this.t * 8)) % 3 === 0) continue;
          const a0 = rot + (k / seg) * TAU;
          const a1 = a0 + (TAU / seg) * 0.55;
          ctx.beginPath();
          ctx.arc(p.x, p.y, R0 * 0.985, a0, a1);
          ctx.stroke();
        }

        // 内侧虚线
        ctx.setLineDash([10, 14]);
        ctx.lineDashOffset = -this.t * 30;
        ctx.strokeStyle = rgba(rgb[0], rgb[1], rgb[2], 0.18);
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, R0 * 0.72, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);

        // 脉冲波
        if (pulse > 0.02) {
          ctx.strokeStyle = rgba(rgb[0], rgb[1], rgb[2], 0.45 * pulse);
          ctx.lineWidth = 1 + pulse * 3;
          ctx.beginPath(); ctx.arc(p.x, p.y, R0 * (0.9 + (1 - pulse) * 0.14), 0, TAU); ctx.stroke();
        }

        // 奇点场：向心漩涡
        if (evo) {
          for (let k = 0; k < 5; k++) {
            const a = this.t * 2 + (k / 5) * TAU;
            ctx.strokeStyle = rgba(rgb[0], rgb[1], rgb[2], 0.22);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            for (let s = 0; s <= 10; s++) {
              const rr = R0 * (1 - s / 12);
              const aa = a + s * 0.16;
              const xx = p.x + Math.cos(aa) * rr, yy = p.y + Math.sin(aa) * rr;
              s ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
            }
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    },

    /* ==================== 场地事件 ==================== */
    drawHazards(ctx, game) {
      const hs = game.hazards;
      if (!hs.length) return;
      for (let i = 0; i < hs.length; i++) {
        const h = hs[i];
        const k = clamp(h.t / h.delay, 0, 1);
        if (!h.landed) {
          // 预警圈
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(255,179,64,' + (0.25 + k * 0.5) + ')';
          ctx.lineWidth = 2;
          ctx.setLineDash([8, 8]);
          ctx.lineDashOffset = -this.t * 40;
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(255,60,40,' + (0.06 + k * 0.16) + ')';
          ctx.beginPath(); ctx.arc(h.x, h.y, h.r * k, 0, TAU); ctx.fill();
          // 落点准星
          ctx.strokeStyle = 'rgba(255,220,150,' + (0.4 + k * 0.5) + ')';
          ctx.lineWidth = 2;
          const cr = h.r * 0.28;
          ctx.beginPath();
          ctx.moveTo(h.x - cr, h.y); ctx.lineTo(h.x + cr, h.y);
          ctx.moveTo(h.x, h.y - cr); ctx.lineTo(h.x, h.y + cr);
          ctx.stroke();
          ctx.restore();
        } else {
          const a = 1 - (h.t - h.delay) / 0.45;
          if (a > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = clamp(a, 0, 1);
            ctx.strokeStyle = '#ffd9a0';
            ctx.lineWidth = 6 * a;
            ctx.beginPath(); ctx.arc(h.x, h.y, h.r * (1.05 + (1 - a) * 0.4), 0, TAU); ctx.stroke();
            ctx.restore();
          }
        }
      }
    },

    /* ==================== 冲击波 ==================== */
    drawShocks(ctx, game) {
      const ss = game.shocks;
      if (!ss.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ss.length; i++) {
        const s = ss[i];
        const k = 1 - s.r / s.maxR;
        ctx.strokeStyle = N.rgba(...N.hexToRgb(s.color), 0.35 + k * 0.45);
        ctx.lineWidth = 10 + k * 16;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * k) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    },

    /* ==================== 玩家 ==================== */
    drawPlayer(ctx, game) {
      const p = game.player;
      const t = this.t;
      const bob = Math.sin(p.bob) * 1.6;
      const od = p.odT > 0;

      // 拖影
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < p.trail.length; i += 2) {
        const a = (i / p.trail.length) * 0.14;
        ctx.globalAlpha = a;
        const s = 26;
        ctx.drawImage(glowSprite('#3ff2e0'), p.trail[i] - s, p.trail[i + 1] - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;

      // 底层光晕
      const gs = 96 + Math.sin(t * 3) * 6;
      ctx.globalAlpha = 0.8;
      ctx.drawImage(glowSprite(od ? '#ffd23f' : '#3ff2e0'), p.x - gs, p.y + bob - gs, gs * 2, gs * 2);
      ctx.globalAlpha = 1;

      // 超载光环
      if (od) {
        const k = p.odT / 6.5;
        ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 12);
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, 46 + Math.sin(t * 8) * 5, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 0.5;
        for (let i = 0; i < 3; i++) {
          const a = t * 4 + (i / 3) * TAU;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 58, a, a + 0.5);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'source-over';

      // 角色头像（战斗单位）
      const ch = game.char || { id: 'rei', color: '#3ff2e0' };
      const face = N.Sprites.face(ch.id);
      const R = p.r * 2.55;           // 头像半径
      const inv = p.invuln > 0 && Math.floor(t * 20) % 2 === 0;
      ctx.save();
      ctx.translate(p.x, p.y + bob);

      // 旋转能量环（外圈）
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = od ? '#ffd23f' : ch.color;
      ctx.lineWidth = 2;
      const ringR = R + 8;
      for (let i = 0; i < 2; i++) {
        const a0 = t * (od ? 5 : 2.4) + i * Math.PI;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, a0, a0 + 1.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // 头像底框
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fillStyle = 'rgba(4,12,16,.92)';
      ctx.fill();

      // 绘制圆形头像
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, TAU); ctx.clip();
      ctx.globalAlpha = inv ? 0.45 : 1;
      if (face) {
        ctx.drawImage(face, -R, -R, R * 2, R * 2);
      } else {
        // 图片未加载完：占位色块
        ctx.fillStyle = ch.color; ctx.globalAlpha = 0.25;
        ctx.fillRect(-R, -R, R * 2, R * 2);
      }
      if (p.hurtFlash > 0.05) {
        ctx.globalAlpha = p.hurtFlash * 0.6;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#ff4d4d';
        ctx.fillRect(-R, -R, R * 2, R * 2);
      }
      ctx.restore();

      // 边框描边
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
      ctx.strokeStyle = od ? '#ffd23f' : ch.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 朝向指示：头顶小三角
      ctx.rotate(p.face + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -R - 4);
      ctx.lineTo(-5, -R + 4);
      ctx.lineTo(5, -R + 4);
      ctx.closePath();
      ctx.fillStyle = od ? '#ffd23f' : ch.color;
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.restore();

      // 低血量：拾取范围提示
      if (p.hp / p.maxHp < 0.3) {
        ctx.globalAlpha = 0.06 + Math.sin(t * 4) * 0.03;
        ctx.strokeStyle = '#ff4d4d';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.magnetR, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    },

    drawWreck(ctx, p) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#5a3030';
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + this.t;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
        ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    },

    /* ==================== 敌人 ==================== */
    drawEnemy(ctx, e) {
      const d = e.def;
      const col = d.color;
      const t = this.t;
      const spawn = e.spawnT > 0 ? 1 - e.spawnT / (e.boss ? 1 : 0.35) : 1;
      const sc = e.boss ? 1 : 0.45 + 0.55 * spawn;

      const accent = e.elite && e.affix ? N.AFFIXES[e.affix].color : null;
      const sp = N.Sprites.get(e.type, accent);
      if (!sp) return;

      ctx.save();
      ctx.translate(e.x, e.y);

      // 出生光环
      if (e.spawnT > 0) {
        ctx.globalAlpha = 0.7 * (1 - spawn);
        ctx.strokeStyle = accent || col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * (1.6 + spawn * 1.4), 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      const breathe = 1 + Math.sin(t * 3.4 + e.uid * 0.7) * 0.04;
      ctx.scale(sc * breathe, sc * breathe);

      // 投影（让贴图有"贴地"的体积感）
      ctx.save();
      ctx.globalAlpha = e.boss ? 0.4 : 0.3;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(0, e.r * 0.62, e.r * 0.92, e.r * 0.34, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      // 光晕
      ctx.globalCompositeOperation = 'lighter';
      const gsz = e.r * (e.boss ? 2.8 : 2.0);
      ctx.globalAlpha = e.boss ? 0.55 : (e.elite ? 0.5 : 0.36);
      ctx.drawImage(glowSprite(accent || col), -gsz, -gsz, gsz * 2, gsz * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // Boss 外围旋转环（不随朝向）
      if (e.boss) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 2; k++) {
          const rr = e.r * (1.18 + k * 0.16);
          const dir = k ? -0.55 : 0.8;
          ctx.save();
          ctx.rotate(t * dir);
          ctx.strokeStyle = N.rgba(...N.hexToRgb(col), 0.3 - k * 0.1);
          ctx.lineWidth = 2.5 - k;
          ctx.setLineDash([e.r * 0.55, e.r * 0.3]);
          ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        ctx.restore();
      }

      // 精英环
      if (e.elite && !e.boss) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const ac = accent || '#ffd23f';
        ctx.strokeStyle = N.rgba(...N.hexToRgb(ac), 0.55);
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(0, 0, e.r * 1.32, 0, TAU); ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const a = t * 1.6 + (k / 4) * TAU;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * e.r * 1.34, Math.sin(a) * e.r * 1.34);
          ctx.lineTo(Math.cos(a) * e.r * 1.55, Math.sin(a) * e.r * 1.55);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 本体
      ctx.rotate(e.ang);
      const size = e.r * sp.pad;
      ctx.drawImage(sp.c, -size, -size, size * 2, size * 2);

      // 受击白闪
      if (e.flash > 0.03) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.5, e.flash * 0.6);
        ctx.drawImage(sp.w, -size, -size, size * 2, size * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      // 冲锋/自爆蓄力提示
      if (e.st === 'wind' || e.st === 'fuse') {
        const blink = 0.4 + Math.abs(Math.sin(t * 22)) * 0.6;
        ctx.globalAlpha = blink;
        ctx.strokeStyle = e.st === 'fuse' ? '#ffd23f' : '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, e.r * 1.6, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      // 血条
      if (!e.boss && (e.hpBar > 0 || e.elite)) {
        const w = e.r * 2.2, h = e.elite ? 4 : 3;
        const y = e.y - e.r - 9;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - w / 2, y, w, h);
        ctx.fillStyle = accent || col;
        ctx.fillRect(e.x - w / 2, y, w * clamp(e.hp / e.maxHp, 0, 1), h);
      }
    },

    /* ==================== 投射物 ==================== */
    drawBullets(ctx, game) {
      ctx.globalCompositeOperation = 'lighter';
      const bs = game.bullets;
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        const s = b.r * 3.4;
        ctx.globalAlpha = 0.55;
        ctx.drawImage(glowSprite(b.color), b.x - s, b.y - s, s * 2, s * 2);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.r * 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.55, 0, TAU);
        ctx.fill();
      }

      const ebs = game.ebullets;
      for (let i = 0; i < ebs.length; i++) {
        const b = ebs[i];
        const s = b.r * 3.2;
        ctx.globalAlpha = 0.6;
        ctx.drawImage(glowSprite(b.color), b.x - s, b.y - s, s * 2, s * 2);
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.spin);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * TAU;
          const px = Math.cos(a) * b.r, py = Math.sin(a) * b.r;
          k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(0, 0, b.r * 0.4, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    },

    /* ==================== 地雷 / 光束 ==================== */
    drawMines(ctx, game) {
      const ms = game.mines;
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        const pulse = 0.6 + Math.sin(this.t * 8 + i) * 0.4;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.3 * pulse;
        ctx.drawImage(glowSprite(m.color), m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';

        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(this.t * 2);
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * TAU;
          ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
          ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11);
        }
        ctx.stroke();
        ctx.restore();

        ctx.globalAlpha = 0.25 * pulse;
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    },

    drawBeams(ctx, game) {
      const bs = game.beams;
      if (!bs.length) return;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < bs.length; i++) {
        const b = bs[i];
        const a = clamp(b.life / b.max, 0, 1);
        const w = b.width * (0.55 + a * 0.45);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.ang);
        const grd = ctx.createLinearGradient(0, 0, b.len, 0);
        grd.addColorStop(0, N.rgba(...N.hexToRgb(b.color), 0.95 * a));
        grd.addColorStop(0.7, N.rgba(...N.hexToRgb(b.color), 0.5 * a));
        grd.addColorStop(1, N.rgba(...N.hexToRgb(b.color), 0));
        ctx.fillStyle = grd;
        ctx.fillRect(0, -w / 2, b.len, w);
        ctx.fillStyle = 'rgba(255,255,255,' + 0.85 * a + ')';
        ctx.fillRect(0, -w * 0.12, b.len, w * 0.24);
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    },

    /* ==================== 掉落 ==================== */
    drawPickups(ctx, game) {
      const ps = game.pickups;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ps.length; i++) {
        const o = ps[i];
        const bob = Math.sin(o.t * 4 + i) * 2;
        let col = '#2ad4c6', size = 4.4;
        if (o.kind === 'gold') { col = '#ffb340'; size = 8; }
        else if (o.kind === 'chest') { col = '#ffd23f'; size = 16; }
        else if (o.kind === 'heal') { col = '#7dffb0'; size = 9; }

        const s = size * 2.4;
        ctx.globalAlpha = 0.34 + Math.sin(o.t * 5) * 0.12;
        ctx.drawImage(glowSprite(col), o.x - s, o.y + bob - s, s * 2, s * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';

        ctx.save();
        ctx.translate(o.x, o.y + bob);
        if (o.kind === 'chest') {
          ctx.rotate(Math.sin(o.t * 2) * 0.15);
          ctx.fillStyle = '#3a2a08';
          ctx.fillRect(-13, -10, 26, 20);
          ctx.strokeStyle = col; ctx.lineWidth = 2;
          ctx.strokeRect(-13, -10, 26, 20);
          ctx.fillStyle = col;
          ctx.fillRect(-2, -10, 4, 20);
          ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
        } else if (o.kind === 'xp') {
          ctx.beginPath();
          ctx.arc(0, 0, size * 0.62, 0, TAU);
          ctx.fillStyle = '#5fe3d6';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, size * 0.3, 0, TAU);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
        } else if (o.kind === 'gold') {
          ctx.rotate(o.t * 1.4);
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * TAU;
            const px = Math.cos(a) * size, py = Math.sin(a) * size * 0.62;
            k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = col;
          ctx.fill();
        } else {
          ctx.fillStyle = col;
          ctx.fillRect(-size * 0.28, -size, size * 0.56, size * 2);
          ctx.fillRect(-size, -size * 0.28, size * 2, size * 0.56);
        }
        ctx.restore();
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.globalCompositeOperation = 'source-over';
    },

    /* ==================== 粒子 ==================== */
    drawParticles(ctx, game) {
      const ps = game.particles;
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ps.length; i++) {
        const o = ps[i];
        const a = clamp(o.life / o.max, 0, 1);
        if (o.kind === 'ring') {
          ctx.globalAlpha = a * 0.75;
          ctx.strokeStyle = o.color;
          ctx.lineWidth = 2 + a * 3;
          ctx.beginPath();
          ctx.arc(o.x, o.y, o.size * (1 + (1 - a) * 1.4), 0, TAU);
          ctx.stroke();
        } else if (o.kind === 'spark') {
          ctx.globalAlpha = a;
          ctx.strokeStyle = o.color;
          ctx.lineWidth = o.size * 0.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(o.x, o.y);
          ctx.lineTo(o.x - o.vx * 0.03, o.y - o.vy * 0.03);
          ctx.stroke();
        } else {
          ctx.globalAlpha = a * 0.9;
          const s = o.size * (1 + (1 - a) * o.grow);
          ctx.fillStyle = o.color;
          ctx.fillRect(o.x - s / 2, o.y - s / 2, s, s);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },

    drawTexts(ctx, game) {
      const ts = game.texts;
      for (let i = 0; i < ts.length; i++) {
        const o = ts[i];
        const a = clamp(o.life / o.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.font = (o.crit ? 'bold ' : '') + (o.crit ? o.size * 1.35 : o.size) + 'px "SF Mono",Menlo,monospace';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.strokeText(o.text, o.x, o.y);
        ctx.fillStyle = o.color;
        ctx.fillText(o.text, o.x, o.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    },

    /* ==================== 后期 ==================== */
    drawPost(ctx, game) {
      const p = game.player;
      const hpR = p.hp / p.maxHp;
      if (hpR < 0.35 && !p.dead) {
        const a = (0.35 - hpR) * 0.9 * (0.6 + Math.sin(this.t * 5) * 0.4);
        if (this._hurtEl) this._hurtEl.style.opacity = String(clamp(a, 0, 0.8));
      } else if (this._hurtEl) {
        this._hurtEl.style.opacity = '0';
      }

      // 超载：金色边框脉冲
      if (p.odT > 0) {
        const k = Math.min(1, p.odT / 1.2);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,210,63,' + 0.22 * k + ')';
        ctx.lineWidth = 26;
        ctx.strokeRect(0, 0, this.W, this.H);
        ctx.restore();
      }

      if (this.flash) {
        this.flash.life -= 1 / 60;
        if (this.flash.life <= 0) this.flash = null;
        else {
          ctx.globalAlpha = (this.flash.life / this.flash.max) * 0.22;
          ctx.fillStyle = this.flash.color;
          ctx.fillRect(0, 0, this.W, this.H);
          ctx.globalAlpha = 1;
        }
      }
    },

    fx: null,
  };

  /* ==================== 特效系统 ==================== */
  class FX {
    constructor(game) { this.g = game; }

    _p() { return this.g.poolParticle.get(); }

    explode(x, y, color, n, radius) {
      const g = this.g;
      // 粒子总量保护：超过 550 时减半生成
      if (g.particles.length > 550) n = Math.ceil(n * 0.4);
      for (let i = 0; i < n; i++) {
        const o = this._p();
        o.reset();
        const a = rnd(TAU), sp = rnd(60, 260) * (radius / 16);
        o.x = x; o.y = y;
        o.vx = Math.cos(a) * sp; o.vy = Math.sin(a) * sp;
        o.life = o.max = rnd(0.25, 0.6);
        o.size = rnd(2, 5);
        o.color = i % 4 === 0 ? '#ffffff' : color;
        o.drag = 0.06;
        o.kind = i % 3 === 0 ? 'spark' : 'dot';
        g.particles.push(o);
      }
      const r = this._p();
      r.reset();
      r.x = x; r.y = y; r.kind = 'ring';
      r.size = radius * 0.5; r.color = color;
      r.life = r.max = 0.34;
      g.particles.push(r);
    }

    hitSpark(x, y, color, n) {
      const g = this.g;
      for (let i = 0; i < n; i++) {
        const o = this._p();
        o.reset();
        const a = rnd(TAU), sp = rnd(40, 160);
        o.x = x; o.y = y;
        o.vx = Math.cos(a) * sp; o.vy = Math.sin(a) * sp;
        o.life = o.max = rnd(0.12, 0.28);
        o.size = rnd(1.5, 3);
        o.color = color;
        o.drag = 0.02;
        o.kind = 'spark';
        g.particles.push(o);
      }
    }

    spark(x, y, color, vx, vy) {
      const g = this.g;
      const o = this._p();
      o.reset();
      o.x = x; o.y = y; o.vx = vx; o.vy = vy;
      o.life = o.max = 0.4;
      o.size = 2.5; o.color = color;
      o.kind = 'dot';
      g.particles.push(o);
    }

    trailDot(x, y, color, size) {
      const g = this.g;
      if (g.particles.length > 700) return;
      const o = this._p();
      o.reset();
      o.x = x; o.y = y;
      o.vx = rnd(-12, 12); o.vy = rnd(-12, 12);
      o.life = o.max = 0.26;
      o.size = size * 0.5;
      o.color = color;
      o.kind = 'dot';
      g.particles.push(o);
    }

    shockwave(x, y, r, color) {
      const g = this.g;
      const o = this._p();
      o.reset();
      o.x = x; o.y = y; o.kind = 'ring';
      o.size = r * 0.35; o.color = color;
      o.life = o.max = 0.5;
      g.particles.push(o);
    }

    muzzle(x, y, ang, color) {
      const g = this.g;
      for (let i = 0; i < 3; i++) {
        const o = this._p();
        o.reset();
        const a = ang + rnd(-0.35, 0.35);
        const sp = rnd(120, 260);
        o.x = x + Math.cos(ang) * 16; o.y = y + Math.sin(ang) * 16;
        o.vx = Math.cos(a) * sp; o.vy = Math.sin(a) * sp;
        o.life = o.max = rnd(0.08, 0.16);
        o.size = rnd(2, 4);
        o.color = color;
        o.kind = 'dot';
        g.particles.push(o);
      }
    }

    damageText(x, y, v, crit, color) {
      const g = this.g;
      if (g.texts.length > 60) return;
      const o = g.poolText.get();
      o.reset();
      o.x = x + rnd(-8, 8); o.y = y;
      o.text = '' + v;
      o.crit = !!crit;
      o.color = color || (crit ? '#ffd23f' : '#e8ffff');
      o.size = crit ? 17 : 12;
      o.life = o.max = crit ? 0.9 : 0.62;
      g.texts.push(o);
    }

    flashScreen(color, dur) {
      R.flash = { color, life: dur, max: dur };
    }
  }

  N.R = R;
  N.FX = FX;
  N.glowSprite = glowSprite;
})(window);
