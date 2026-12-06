/* =========================================================
   霓虹虫潮 · 程序化贴图工厂
   把每个单位预渲染成一张多层贴图（甲壳/肢体/核心/装甲板）
   运行时只做 drawImage，比逐帧画路径更快，也更"有素材感"
   ========================================================= */
(function (global) {
  'use strict';
  const N = global.N;
  const TAU = Math.PI * 2;

  const cache = new Map();

  /* ---------------- 颜色工具 ---------------- */
  function rgbOf(hex) { return N.hexToRgb(hex); }
  function mix(a, b, t) {
    const A = rgbOf(a), B = rgbOf(b);
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' +
      Math.round(A[1] + (B[1] - A[1]) * t) + ',' +
      Math.round(A[2] + (B[2] - A[2]) * t) + ')';
  }
  function darken(hex, k) {
    const c = rgbOf(hex);
    return 'rgb(' + Math.min(255, (c[0] * k) | 0) + ',' + Math.min(255, (c[1] * k) | 0) + ',' + Math.min(255, (c[2] * k) | 0) + ')';
  }
  function rgbaOf(hex, a) {
    const c = rgbOf(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  function palette(color, accent) {
    const acc = accent || color;
    return {
      rim: acc,
      core: color,
      accent: acc,
      hi: mix(acc, '#ffffff', 0.62),
      mid: darken(color, 0.72),
      deep: darken(color, 0.38),
      metal: '#131a22',
    };
  }

  /* ---------------- 画布 ---------------- */
  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(w));
    c.height = Math.max(2, Math.ceil(h));
    return c;
  }

  /* ---------------- 基础笔刷 ---------------- */
  function polyPath(g, r, sides, rot, sx, sy) {
    g.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * TAU;
      const x = Math.cos(a) * r * (sx || 1), y = Math.sin(a) * r * (sy || 1);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
  }

  // 填充当前路径：中心亮、边缘沉的金属壳 + 双描边
  function fillShell(g, pal, r, glow) {
    const grd = g.createRadialGradient(-r * 0.26, -r * 0.4, r * 0.04, 0, 0, r * 1.32);
    grd.addColorStop(0, mix(pal.mid, '#ffffff', 0.18));
    grd.addColorStop(0.42, pal.mid);
    grd.addColorStop(0.78, pal.deep);
    grd.addColorStop(1, '#04060a');
    g.fillStyle = grd;
    g.fill();
    g.lineJoin = 'round';
    g.strokeStyle = pal.rim;
    g.lineWidth = Math.max(1.3, r * 0.072);
    g.stroke();
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.55;
    g.strokeStyle = pal.hi;
    g.lineWidth = Math.max(0.7, r * 0.026);
    g.stroke();
    g.restore();
    if (glow) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.16;
      g.fillStyle = pal.rim;
      g.fill();
      g.restore();
    }
  }

  // 壳内横向纹理（需要当前路径仍是壳体）
  function texture(g, r, pal) {
    g.save();
    g.clip();
    g.globalAlpha = 0.09;
    g.strokeStyle = pal.hi;
    g.lineWidth = Math.max(0.6, r * 0.02);
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(-r * 1.2, i * r * 0.28);
      g.lineTo(r * 1.2, i * r * 0.28);
      g.stroke();
    }
    g.restore();
  }

  function glowDot(g, x, y, rad, color, alpha) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const grd = g.createRadialGradient(x, y, 0, x, y, rad * 3.4);
    grd.addColorStop(0, rgbaOf(color, alpha == null ? 1 : alpha));
    grd.addColorStop(0.3, rgbaOf(color, (alpha == null ? 1 : alpha) * 0.45));
    grd.addColorStop(1, rgbaOf(color, 0));
    g.fillStyle = grd;
    g.beginPath(); g.arc(x, y, rad * 3.4, 0, TAU); g.fill();
    g.fillStyle = '#ffffff';
    g.globalAlpha = 0.9;
    g.beginPath(); g.arc(x, y, rad * 0.75, 0, TAU); g.fill();
    g.restore();
  }

  function legs(g, r, pairs, pal, reach, drop) {
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < pairs; i++) {
      const y = -r * 0.45 + (pairs > 1 ? i / (pairs - 1) : 0.5) * r * 0.9;
      for (const s of [-1, 1]) {
        g.strokeStyle = mix(pal.deep, pal.rim, 0.35);
        g.lineWidth = Math.max(1.4, r * 0.125);
        g.beginPath();
        g.moveTo(s * r * 0.42, y);
        g.quadraticCurveTo(s * r * (reach || 0.9), y - r * 0.18, s * r * ((reach || 0.9) + 0.35), y + r * (drop || 0.3));
        g.stroke();
        // 关节高光
        g.strokeStyle = rgbaOf(pal.rim, 0.55);
        g.lineWidth = Math.max(0.5, r * 0.03);
        g.beginPath();
        g.moveTo(s * r * 0.6, y + r * 0.02);
        g.lineTo(s * r * 0.78, y - r * 0.08);
        g.stroke();
      }
    }
    g.restore();
  }

  function spikes(g, r, n, pal, len, wid) {
    g.save();
    g.fillStyle = pal.metal;
    g.strokeStyle = rgbaOf(pal.rim, 0.85);
    g.lineWidth = Math.max(0.7, r * 0.028);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const bx = Math.cos(a) * r * 0.92, by = Math.sin(a) * r * 0.92;
      const tx = Math.cos(a) * r * (1 + (len || 0.34)), ty = Math.sin(a) * r * (1 + (len || 0.34));
      const pa = a + Math.PI / 2;
      const w = r * (wid || 0.1);
      g.beginPath();
      g.moveTo(bx + Math.cos(pa) * w, by + Math.sin(pa) * w);
      g.lineTo(tx, ty);
      g.lineTo(bx - Math.cos(pa) * w, by - Math.sin(pa) * w);
      g.closePath();
      g.fill(); g.stroke();
    }
    g.restore();
  }

  function plateLine(g, pal, w) {
    g.strokeStyle = rgbaOf(pal.rim, 0.5);
    g.lineWidth = Math.max(0.7, w);
    g.stroke();
  }

  /* =========================================================
     敌人造型（朝上 -Y）
     ========================================================= */

  /* 爬虫：六足甲虫，分节背甲 + 前颚 */
  function artCrawler(g, r, pal) {
    legs(g, r, 3, pal, 0.85, 0.34);
    polyPath(g, r * 0.92, 6, -Math.PI / 2, 1, 1.16);
    fillShell(g, pal, r);
    texture(g, r, pal);
    // 中缝 + 甲片
    g.beginPath();
    g.moveTo(0, -r * 0.95);
    g.lineTo(0, r * 1.0);
    plateLine(g, pal, r * 0.05);
    for (let i = 0; i < 3; i++) {
      const y = -r * 0.4 + i * r * 0.42;
      g.beginPath();
      g.moveTo(-r * 0.66, y);
      g.quadraticCurveTo(0, y + r * 0.2, r * 0.66, y);
      plateLine(g, pal, r * 0.035);
    }
    // 前颚
    g.strokeStyle = pal.rim;
    g.lineWidth = Math.max(1.2, r * 0.1);
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * r * 0.24, -r * 0.8);
      g.quadraticCurveTo(s * r * 0.58, -r * 1.2, s * r * 0.16, -r * 1.36);
      g.stroke();
    }
    glowDot(g, -r * 0.24, -r * 0.55, r * 0.1, pal.core, 0.95);
    glowDot(g, r * 0.24, -r * 0.55, r * 0.1, pal.core, 0.95);
  }

  /* 蜂群：双翼小型飞行体 */
  function artSwarm(g, r, pal) {
    g.save();
    for (const s of [-1, 1]) {
      const grd = g.createLinearGradient(0, 0, s * r * 1.6, r * 0.4);
      grd.addColorStop(0, rgbaOf(pal.hi, 0.42));
      grd.addColorStop(1, rgbaOf(pal.rim, 0.04));
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(s * r * 0.2, -r * 0.15);
      g.quadraticCurveTo(s * r * 1.7, -r * 1.05, s * r * 1.2, r * 0.42);
      g.quadraticCurveTo(s * r * 0.7, r * 0.14, s * r * 0.2, r * 0.1);
      g.closePath();
      g.fill();
      g.strokeStyle = rgbaOf(pal.rim, 0.55);
      g.lineWidth = Math.max(0.5, r * 0.045);
      g.stroke();
    }
    g.restore();
    // 身体
    g.beginPath();
    g.moveTo(0, -r * 1.18);
    g.quadraticCurveTo(r * 0.66, -r * 0.35, r * 0.3, r * 0.9);
    g.quadraticCurveTo(0, r * 1.18, -r * 0.3, r * 0.9);
    g.quadraticCurveTo(-r * 0.66, -r * 0.35, 0, -r * 1.18);
    g.closePath();
    fillShell(g, pal, r);
    // 尾刺
    g.fillStyle = pal.rim;
    g.beginPath();
    g.moveTo(-r * 0.17, r * 0.92); g.lineTo(0, r * 1.5); g.lineTo(r * 0.17, r * 0.92);
    g.closePath(); g.fill();
    // 腹节
    for (let i = 0; i < 2; i++) {
      const y = r * 0.3 + i * r * 0.3;
      g.beginPath();
      g.moveTo(-r * 0.3, y); g.lineTo(r * 0.3, y);
      plateLine(g, pal, r * 0.035);
    }
    glowDot(g, 0, -r * 0.55, r * 0.17, pal.core, 1);
  }

  /* 冲锋虫：楔形装甲 + 前撞角 + 尾喷 */
  function artCharger(g, r, pal) {
    // 尾焰
    g.save();
    g.globalCompositeOperation = 'lighter';
    const fg = g.createLinearGradient(0, r * 0.6, 0, r * 1.9);
    fg.addColorStop(0, rgbaOf(pal.core, 0.75));
    fg.addColorStop(1, rgbaOf(pal.core, 0));
    g.fillStyle = fg;
    g.beginPath();
    g.moveTo(-r * 0.34, r * 0.55);
    g.quadraticCurveTo(0, r * 1.95, r * 0.34, r * 0.55);
    g.closePath();
    g.fill();
    g.restore();

    g.beginPath();
    g.moveTo(0, -r * 1.42);
    g.lineTo(r * 0.92, -r * 0.2);
    g.lineTo(r * 0.62, r * 0.86);
    g.lineTo(-r * 0.62, r * 0.86);
    g.lineTo(-r * 0.92, -r * 0.2);
    g.closePath();
    fillShell(g, pal, r);
    texture(g, r, pal);

    // 中央脊
    g.beginPath();
    g.moveTo(0, -r * 1.2); g.lineTo(0, r * 0.7);
    plateLine(g, pal, r * 0.06);
    // 装甲分片
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * r * 0.8, -r * 0.1);
      g.lineTo(s * r * 0.2, r * 0.72);
      plateLine(g, pal, r * 0.04);
    }
    // 撞角
    g.fillStyle = mix(pal.rim, '#ffffff', 0.3);
    g.beginPath();
    g.moveTo(-r * 0.2, -r * 1.05);
    g.lineTo(0, -r * 1.85);
    g.lineTo(r * 0.2, -r * 1.05);
    g.closePath();
    g.fill();
    g.strokeStyle = pal.rim; g.lineWidth = Math.max(0.8, r * 0.05); g.stroke();
    glowDot(g, 0, -r * 0.35, r * 0.13, pal.core, 1);
  }

  /* 炮虫：圆形躯体 + 前置炮管 + 弹囊 */
  function artSpitter(g, r, pal) {
    legs(g, r * 0.9, 3, pal, 0.95, 0.3);
    // 炮管（两段式，带炮口环）
    g.fillStyle = pal.metal;
    g.strokeStyle = pal.rim;
    g.lineWidth = Math.max(1, r * 0.055);
    g.beginPath();
    g.rect(-r * 0.34, -r * 1.18, r * 0.68, r * 0.72);
    g.fill(); g.stroke();
    g.beginPath();
    g.rect(-r * 0.22, -r * 1.72, r * 0.44, r * 0.62);
    g.fill(); g.stroke();
    // 炮口
    g.beginPath(); g.ellipse(0, -r * 1.72, r * 0.24, r * 0.1, 0, 0, TAU);
    g.fillStyle = '#0a0d12'; g.fill();
    g.strokeStyle = pal.hi; g.lineWidth = Math.max(0.8, r * 0.035); g.stroke();
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = rgbaOf(pal.core, 0.85);
    g.beginPath(); g.ellipse(0, -r * 1.7, r * 0.14, r * 0.055, 0, 0, TAU); g.fill();
    g.restore();
    // 散热片
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(-r * 0.3, -r * 1.05 + i * r * 0.18);
      g.lineTo(r * 0.3, -r * 1.05 + i * r * 0.18);
      g.strokeStyle = rgbaOf(pal.rim, 0.4); g.lineWidth = Math.max(0.5, r * 0.025); g.stroke();
    }

    // 主体
    g.beginPath(); g.arc(0, 0, r * 0.98, 0, TAU);
    fillShell(g, pal, r);
    texture(g, r, pal);
    // 弹囊
    for (const s of [-1, 1]) {
      g.beginPath(); g.arc(s * r * 0.52, r * 0.18, r * 0.26, 0, TAU);
      g.fillStyle = rgbaOf(pal.core, 0.22); g.fill();
      g.strokeStyle = rgbaOf(pal.rim, 0.7); g.lineWidth = Math.max(0.6, r * 0.035); g.stroke();
    }
    // 环甲
    g.beginPath(); g.arc(0, 0, r * 0.66, 0, TAU);
    plateLine(g, pal, r * 0.04);
    g.beginPath(); g.arc(0, 0, r * 0.4, 0, TAU);
    plateLine(g, pal, r * 0.03);
    glowDot(g, 0, r * 0.05, r * 0.19, pal.core, 1);
    glowDot(g, 0, -r * 0.5, r * 0.07, pal.core, 0.8);
  }

  /* 分裂虫：分瓣躯体 + 体内幼虫囊 */
  function artSplitter(g, r, pal) {
    legs(g, r * 0.85, 3, pal, 0.8, 0.26);
    const lobes = 3;
    for (let i = 0; i < lobes; i++) {
      const a = -Math.PI / 2 + (i / lobes) * TAU;
      const cx = Math.cos(a) * r * 0.3, cy = Math.sin(a) * r * 0.3;
      g.beginPath(); g.arc(cx, cy, r * 0.62, 0, TAU);
      fillShell(g, pal, r * 0.7);
    }
    // 体内囊
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i / 3) * TAU + 0.5;
      const cx = Math.cos(a) * r * 0.26, cy = Math.sin(a) * r * 0.26;
      g.beginPath(); g.arc(cx, cy, r * 0.16, 0, TAU);
      g.fillStyle = rgbaOf(pal.core, 0.55); g.fill();
      g.strokeStyle = rgbaOf(pal.hi, 0.8); g.lineWidth = Math.max(0.5, r * 0.03); g.stroke();
    }
    g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU);
    plateLine(g, pal, r * 0.04);
    glowDot(g, 0, 0, r * 0.13, pal.core, 1);
  }

  /* 幼虫：极简三角 + 尾须 */
  function artSpawnling(g, r, pal) {
    g.strokeStyle = rgbaOf(pal.rim, 0.6);
    g.lineWidth = Math.max(0.8, r * 0.09);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, r * 0.6);
    g.quadraticCurveTo(r * 0.5, r * 1.15, -r * 0.1, r * 1.5);
    g.stroke();
    g.beginPath();
    g.moveTo(0, -r * 1.15);
    g.lineTo(r * 0.72, r * 0.72);
    g.lineTo(-r * 0.72, r * 0.72);
    g.closePath();
    fillShell(g, pal, r);
    glowDot(g, 0, -r * 0.3, r * 0.13, pal.core, 1);
    glowDot(g, -r * 0.3, r * 0.05, r * 0.06, pal.core, 0.85);
    glowDot(g, r * 0.3, r * 0.05, r * 0.06, pal.core, 0.85);
  }

  /* 甲虫：重装四足，铆钉装甲 */
  function artTank(g, r, pal) {
    legs(g, r, 2, pal, 1.05, 0.46);
    g.beginPath();
    g.moveTo(-r * 0.95, -r * 0.55);
    g.lineTo(-r * 0.55, -r * 1.0);
    g.lineTo(r * 0.55, -r * 1.0);
    g.lineTo(r * 0.95, -r * 0.55);
    g.lineTo(r * 0.8, r * 0.9);
    g.lineTo(-r * 0.8, r * 0.9);
    g.closePath();
    fillShell(g, pal, r);
    texture(g, r, pal);
    // 三层甲板
    for (let i = 0; i < 3; i++) {
      const y = -r * 0.55 + i * r * 0.5;
      g.beginPath();
      g.moveTo(-r * 0.78, y);
      g.lineTo(r * 0.78, y);
      plateLine(g, pal, r * 0.035);
      // 铆钉
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(s * r * 0.55, y + r * 0.14, r * 0.055, 0, TAU);
        g.fillStyle = rgbaOf(pal.rim, 0.55); g.fill();
      }
    }
    // 头部视缝
    g.fillStyle = pal.metal;
    g.strokeStyle = pal.rim;
    g.lineWidth = Math.max(0.8, r * 0.04);
    g.beginPath();
    g.moveTo(-r * 0.5, -r * 0.95);
    g.lineTo(r * 0.5, -r * 0.95);
    g.lineTo(r * 0.36, -r * 1.38);
    g.lineTo(-r * 0.36, -r * 1.38);
    g.closePath(); g.fill(); g.stroke();
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = pal.core;
    g.globalAlpha = 0.95;
    g.fillRect(-r * 0.3, -r * 1.2, r * 0.6, r * 0.11);
    g.globalAlpha = 1;
    g.restore();
    glowDot(g, -r * 0.2, -r * 1.14, r * 0.05, pal.core, 0.9);
    glowDot(g, r * 0.2, -r * 1.14, r * 0.05, pal.core, 0.9);
    // 触角
    g.strokeStyle = rgbaOf(pal.rim, 0.8);
    g.lineWidth = Math.max(1, r * 0.045);
    g.lineCap = 'round';
    for (const s2 of [-1, 1]) {
      g.beginPath();
      g.moveTo(s2 * r * 0.36, -r * 1.3);
      g.quadraticCurveTo(s2 * r * 0.75, -r * 1.6, s2 * r * 0.6, -r * 1.9);
      g.stroke();
    }
  }

  /* 自爆虫：球体 + 尖刺 + 引信核心 */
  function artBomber(g, r, pal) {
    spikes(g, r * 0.82, 8, pal, 0.28, 0.07);
    g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU);
    fillShell(g, pal, r);
    texture(g, r, pal);
    // 赤道环
    g.beginPath(); g.ellipse(0, 0, r * 0.9, r * 0.34, 0, 0, TAU);
    g.strokeStyle = rgbaOf(pal.rim, 0.65);
    g.lineWidth = Math.max(0.8, r * 0.05);
    g.stroke();
    glowDot(g, 0, 0, r * 0.26, pal.core, 1);
  }

  /* ---------------- Boss ---------------- */

  function artBrood(g, r, pal) {
    // 触须
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2;
      const bx = Math.cos(a) * r * 0.8, by = Math.sin(a) * r * 0.8;
      g.strokeStyle = rgbaOf(pal.rim, 0.5);
      g.lineWidth = Math.max(2, r * 0.055);
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(bx * 1.3 + Math.cos(a + 1) * r * 0.2, by * 1.3 + Math.sin(a + 1) * r * 0.2,
        bx * 1.55, by * 1.55);
      g.stroke();
    }
    g.restore();

    polyPath(g, r, 8, -Math.PI / 2, 1, 1.02);
    fillShell(g, pal, r);
    texture(g, r, pal);

    // 甲壳分块
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i / 8) * TAU;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
      g.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
      g.strokeStyle = rgbaOf(pal.rim, 0.28);
      g.lineWidth = Math.max(1, r * 0.02);
      g.stroke();
    }

    // 卵囊
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i / 5) * TAU + 0.35;
      const cx = Math.cos(a) * r * 0.56, cy = Math.sin(a) * r * 0.56;
      g.beginPath(); g.arc(cx, cy, r * 0.19, 0, TAU);
      g.fillStyle = rgbaOf(pal.core, 0.3); g.fill();
      g.strokeStyle = rgbaOf(pal.hi, 0.7); g.lineWidth = Math.max(1, r * 0.018); g.stroke();
      glowDot(g, cx, cy, r * 0.06, pal.core, 0.7);
    }

    // 中央眼
    g.beginPath(); g.arc(0, 0, r * 0.36, 0, TAU);
    g.fillStyle = '#0a0d12'; g.fill();
    g.strokeStyle = pal.hi; g.lineWidth = Math.max(1.5, r * 0.03); g.stroke();
    g.beginPath(); g.arc(0, 0, r * 0.26, 0, TAU);
    g.strokeStyle = rgbaOf(pal.rim, 0.7); g.lineWidth = Math.max(1, r * 0.018); g.stroke();
    glowDot(g, 0, 0, r * 0.17, pal.core, 1);
    // 眼周齿
    spikes(g, r * 0.34, 10, pal, 0.12, 0.05);
  }

  function artReaper(g, r, pal) {
    // 引擎尾焰
    g.save();
    g.globalCompositeOperation = 'lighter';
    const fg = g.createLinearGradient(0, r * 0.4, 0, r * 1.6);
    fg.addColorStop(0, rgbaOf(pal.core, 0.55));
    fg.addColorStop(1, rgbaOf(pal.core, 0));
    g.fillStyle = fg;
    g.beginPath();
    g.moveTo(-r * 0.5, r * 0.5); g.quadraticCurveTo(0, r * 1.6, r * 0.5, r * 0.5);
    g.closePath(); g.fill();
    g.restore();

    // 两侧镰刃
    for (const s of [-1, 1]) {
      const grd = g.createLinearGradient(s * r * 0.3, 0, s * r * 1.2, r * 0.5);
      grd.addColorStop(0, pal.mid);
      grd.addColorStop(1, darken(pal.core, 0.3));
      g.fillStyle = grd;
      g.strokeStyle = pal.rim;
      g.lineWidth = Math.max(1.2, r * 0.03);
      g.beginPath();
      g.moveTo(s * r * 0.22, -r * 0.5);
      g.quadraticCurveTo(s * r * 1.35, -r * 0.75, s * r * 1.12, r * 0.62);
      g.quadraticCurveTo(s * r * 0.72, r * 0.12, s * r * 0.22, r * 0.2);
      g.closePath();
      g.fill(); g.stroke();
      // 刃口高光
      g.beginPath();
      g.moveTo(s * r * 0.3, -r * 0.42);
      g.quadraticCurveTo(s * r * 1.25, -r * 0.66, s * r * 1.08, r * 0.5);
      g.strokeStyle = rgbaOf(pal.hi, 0.9);
      g.lineWidth = Math.max(0.8, r * 0.018);
      g.stroke();
    }

    // 主体
    g.beginPath();
    g.moveTo(0, -r * 1.12);
    g.lineTo(r * 0.6, -r * 0.15);
    g.lineTo(r * 0.34, r * 0.82);
    g.lineTo(-r * 0.34, r * 0.82);
    g.lineTo(-r * 0.6, -r * 0.15);
    g.closePath();
    fillShell(g, pal, r);
    texture(g, r, pal);
    // 散热口
    for (let i = 0; i < 3; i++) {
      const y = r * 0.1 + i * r * 0.22;
      g.beginPath();
      g.moveTo(-r * 0.2, y); g.lineTo(r * 0.2, y);
      g.strokeStyle = rgbaOf(pal.core, 0.75);
      g.lineWidth = Math.max(1, r * 0.035);
      g.stroke();
    }
    // 核心
    g.beginPath(); g.arc(0, -r * 0.25, r * 0.26, 0, TAU);
    g.fillStyle = '#0a0d12'; g.fill();
    g.strokeStyle = pal.hi; g.lineWidth = Math.max(1.2, r * 0.028); g.stroke();
    glowDot(g, 0, -r * 0.25, r * 0.14, pal.core, 1);
  }

  function artWeaver(g, r, pal) {
    // 六足：向外张开的长肢
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = -r * 0.34 + i * r * 0.4;
      for (const s of [-1, 1]) {
        const ex = s * r * (1.25 + i * 0.12);
        const ey = y + r * (0.45 + i * 0.12);
        g.strokeStyle = mix(pal.deep, pal.rim, 0.55);
        g.lineWidth = Math.max(2.4, r * 0.08);
        g.beginPath();
        g.moveTo(s * r * 0.32, y);
        g.quadraticCurveTo(s * r * 0.95, y - r * 0.42, ex, ey);
        g.stroke();
        g.strokeStyle = rgbaOf(pal.rim, 0.55);
        g.lineWidth = Math.max(0.8, r * 0.022);
        g.stroke();
        // 关节
        g.fillStyle = rgbaOf(pal.hi, 0.8);
        g.beginPath(); g.arc(s * r * 0.95, y - r * 0.4, r * 0.045, 0, TAU); g.fill();
      }
    }
    g.restore();

    // 蛛网纹
    g.save();
    g.globalAlpha = 0.18;
    g.strokeStyle = pal.hi;
    g.lineWidth = Math.max(0.7, r * 0.012);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15); g.stroke();
    }
    for (let k = 1; k <= 3; k++) {
      g.beginPath();
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * TAU;
        const rr = r * (0.35 + k * 0.28);
        i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.stroke();
    }
    g.restore();

    // 腹部
    g.beginPath(); g.arc(0, r * 0.1, r * 0.62, 0, TAU);
    fillShell(g, pal, r * 0.7);
    // 头胸
    g.beginPath(); g.arc(0, -r * 0.5, r * 0.4, 0, TAU);
    fillShell(g, pal, r * 0.45);
    // 眼簇
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.32;
      glowDot(g, Math.cos(a) * r * 0.22, -r * 0.5 + Math.sin(a) * r * 0.12, r * 0.045, pal.core, 0.95);
    }
    // 纺器
    g.fillStyle = pal.rim;
    g.beginPath();
    g.moveTo(-r * 0.14, r * 0.66); g.lineTo(0, r * 0.95); g.lineTo(r * 0.14, r * 0.66);
    g.closePath(); g.fill();
  }

  function artColossus(g, r, pal) {
    // 四条重腿
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const y = -r * 0.2 + i * r * 0.7;
      for (const s of [-1, 1]) {
        g.strokeStyle = pal.deep;
        g.lineWidth = Math.max(3, r * 0.12);
        g.beginPath();
        g.moveTo(s * r * 0.6, y);
        g.quadraticCurveTo(s * r * 1.15, y + r * 0.1, s * r * 1.22, y + r * 0.5);
        g.stroke();
        g.strokeStyle = rgbaOf(pal.rim, 0.45);
        g.lineWidth = Math.max(1, r * 0.02);
        g.stroke();
      }
    }
    g.restore();

    // 主体：厚重梯形
    g.beginPath();
    g.moveTo(-r * 0.72, -r * 0.85);
    g.lineTo(r * 0.72, -r * 0.85);
    g.lineTo(r * 0.92, r * 0.1);
    g.lineTo(r * 0.66, r * 0.86);
    g.lineTo(-r * 0.66, r * 0.86);
    g.lineTo(-r * 0.92, r * 0.1);
    g.closePath();
    fillShell(g, pal, r);
    texture(g, r, pal);

    // 三层装甲板
    for (let i = 0; i < 3; i++) {
      const y = -r * 0.6 + i * r * 0.42;
      const w = r * (0.86 - i * 0.05);
      g.beginPath();
      g.moveTo(-w, y); g.lineTo(w, y);
      g.strokeStyle = rgbaOf(pal.rim, 0.4);
      g.lineWidth = Math.max(1.2, r * 0.026);
      g.stroke();
    }
    // 肩炮
    for (const s of [-1, 1]) {
      g.fillStyle = pal.metal;
      g.strokeStyle = pal.rim;
      g.lineWidth = Math.max(1, r * 0.028);
      g.beginPath();
      g.rect(s * r * 0.5 - r * 0.13, -r * 1.25, r * 0.26, r * 0.62);
      g.fill(); g.stroke();
      g.fillStyle = rgbaOf(pal.core, 0.85);
      g.beginPath();
      g.ellipse(s * r * 0.5, -r * 1.22, r * 0.09, r * 0.05, 0, 0, TAU);
      g.fill();
      glowDot(g, s * r * 0.5, -r * 1.22, r * 0.06, pal.core, 0.8);
    }
    // 头部与单眼
    g.beginPath();
    g.moveTo(-r * 0.3, -r * 0.88);
    g.lineTo(r * 0.3, -r * 0.88);
    g.lineTo(r * 0.2, -r * 1.08);
    g.lineTo(-r * 0.2, -r * 1.08);
    g.closePath();
    g.fillStyle = '#0a0d12'; g.fill();
    g.strokeStyle = pal.hi; g.lineWidth = Math.max(1, r * 0.022); g.stroke();
    glowDot(g, 0, -r * 0.98, r * 0.07, pal.core, 1);
    // 铆钉
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      g.beginPath();
      g.arc(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, r * 0.03, 0, TAU);
      g.fillStyle = rgbaOf(pal.rim, 0.6); g.fill();
    }
  }

  function artOmega(g, r, pal) {
    // 外环碎片
    g.save();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      g.save();
      g.translate(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12);
      g.rotate(a);
      g.beginPath();
      g.moveTo(-r * 0.12, -r * 0.26);
      g.lineTo(r * 0.2, 0);
      g.lineTo(-r * 0.12, r * 0.26);
      g.closePath();
      g.fillStyle = darken(pal.core, 0.35); g.fill();
      g.strokeStyle = pal.rim; g.lineWidth = Math.max(1, r * 0.018); g.stroke();
      g.restore();
    }
    g.restore();

    polyPath(g, r, 12, -Math.PI / 2, 1, 1);
    fillShell(g, pal, r);
    texture(g, r, pal);

    // 能量脉络
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5;
    g.strokeStyle = pal.core;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * TAU;
      g.lineWidth = Math.max(0.8, r * 0.02);
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
      g.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
      g.stroke();
    }
    g.restore();

    // 内三角
    polyPath(g, r * 0.46, 3, -Math.PI / 2, 1, 1);
    g.fillStyle = '#070a0f'; g.fill();
    g.strokeStyle = pal.hi; g.lineWidth = Math.max(1.2, r * 0.022); g.stroke();

    // 核心
    g.beginPath(); g.arc(0, 0, r * 0.3, 0, TAU);
    g.fillStyle = '#05070a'; g.fill();
    g.strokeStyle = pal.hi; g.lineWidth = Math.max(1.2, r * 0.02); g.stroke();
    glowDot(g, 0, 0, r * 0.17, pal.core, 1);
  }

  /* ---------------- 玩家 ---------------- */
  function artPlayer(g, r) {
    const pal = {
      rim: '#3ff2e0', core: '#3ff2e0', hi: '#d9fffb',
      mid: '#1d4a52', deep: '#0b2028', metal: '#16222b',
    };
    // 尾焰
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) {
      const fg = g.createLinearGradient(0, r * 0.6, 0, r * 2.0);
      fg.addColorStop(0, rgbaOf('#7dfff2', 0.9));
      fg.addColorStop(1, rgbaOf('#3ff2e0', 0));
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(s * r * 0.5 - r * 0.16, r * 0.62);
      g.quadraticCurveTo(s * r * 0.5, r * 2.0, s * r * 0.5 + r * 0.16, r * 0.62);
      g.closePath(); g.fill();
    }
    g.restore();

    // 侧翼
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * r * 0.4, -r * 0.2);
      g.lineTo(s * r * 1.32, r * 0.3);
      g.lineTo(s * r * 1.12, r * 0.86);
      g.lineTo(s * r * 0.42, r * 0.62);
      g.closePath();
      const wg = g.createLinearGradient(s * r * 0.4, 0, s * r * 1.3, r * 0.8);
      wg.addColorStop(0, '#16333a');
      wg.addColorStop(1, '#0a171d');
      g.fillStyle = wg; g.fill();
      g.strokeStyle = pal.rim; g.lineWidth = Math.max(1, r * 0.055); g.stroke();
      // 翼灯
      g.fillStyle = pal.rim;
      g.globalAlpha = 0.9;
      g.beginPath(); g.arc(s * r * 1.06, r * 0.42, r * 0.07, 0, TAU); g.fill();
      g.globalAlpha = 1;
    }

    // 主机身
    g.beginPath();
    g.moveTo(0, -r * 1.16);
    g.lineTo(r * 0.42, -r * 0.42);
    g.lineTo(r * 0.5, r * 0.52);
    g.lineTo(0, r * 0.8);
    g.lineTo(-r * 0.5, r * 0.52);
    g.lineTo(-r * 0.42, -r * 0.42);
    g.closePath();
    const hg = g.createLinearGradient(-r * 0.5, -r, r * 0.5, r);
    hg.addColorStop(0, '#22545c');
    hg.addColorStop(0.5, '#0e2429');
    hg.addColorStop(1, '#071317');
    g.fillStyle = hg; g.fill();
    g.strokeStyle = pal.rim; g.lineWidth = Math.max(1.2, r * 0.065); g.stroke();

    // 面板线
    g.strokeStyle = rgbaOf('#9ffff5', 0.35);
    g.lineWidth = Math.max(0.7, r * 0.03);
    g.beginPath();
    g.moveTo(-r * 0.3, -r * 0.2); g.lineTo(r * 0.3, -r * 0.2);
    g.moveTo(-r * 0.34, r * 0.18); g.lineTo(r * 0.34, r * 0.18);
    g.stroke();

    // 座舱
    g.beginPath();
    g.ellipse(0, -r * 0.3, r * 0.26, r * 0.38, 0, 0, TAU);
    const cg = g.createRadialGradient(0, -r * 0.42, r * 0.04, 0, -r * 0.3, r * 0.42);
    cg.addColorStop(0, '#eafffd');
    cg.addColorStop(0.45, '#5fe3d6');
    cg.addColorStop(1, '#0a3b40');
    g.fillStyle = cg; g.fill();
    g.strokeStyle = '#9ffff5'; g.lineWidth = Math.max(0.6, r * 0.022); g.stroke();

    // 机首炮
    g.fillStyle = pal.rim;
    g.beginPath();
    g.moveTo(-r * 0.09, -r * 1.0);
    g.lineTo(0, -r * 1.32);
    g.lineTo(r * 0.09, -r * 1.0);
    g.closePath(); g.fill();
  }

  /* =========================================================
     贴图组装
     ========================================================= */
  const ART = {
    crawler: { fn: artCrawler, pad: 1.55 },
    swarm: { fn: artSwarm, pad: 1.7 },
    charger: { fn: artCharger, pad: 1.85 },
    spitter: { fn: artSpitter, pad: 1.75 },
    splitter: { fn: artSplitter, pad: 1.5 },
    spawnling: { fn: artSpawnling, pad: 1.6 },
    tank: { fn: artTank, pad: 1.5 },
    bomber: { fn: artBomber, pad: 1.5 },
    brood: { fn: artBrood, pad: 1.7 },
    reaper: { fn: artReaper, pad: 1.6 },
    weaver: { fn: artWeaver, pad: 1.55 },
    colossus: { fn: artColossus, pad: 1.5 },
    omega: { fn: artOmega, pad: 1.55 },
  };

  function build(type, accent) {
    const def = N.ENEMIES[type];
    if (!def) return null;
    const art = ART[type] || ART.crawler;
    const r = def.r;
    const pad = art.pad;
    const ss = r > 45 ? 1.7 : 2.1;
    const size = Math.ceil(r * pad * 2 * ss);
    const c = mk(size, size);
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    g.scale(ss, ss);
    g.lineJoin = 'round';
    const pal = palette(def.color, accent);
    art.fn(g, r, pal);
    return { c, r, pad, size };
  }

  function whiteOf(src) {
    const c = mk(src.width, src.height);
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  const Sprites = {
    get(type, accent) {
      const key = type + '|' + (accent || '');
      let s = cache.get(key);
      if (s) return s;
      const base = build(type, accent);
      if (!base) return null;
      base.w = whiteOf(base.c);
      cache.set(key, base);
      return base;
    },
    player() {
      let s = cache.get('__player');
      if (s) return s;
      const r = 26, pad = 1.9, ss = 2.4;
      const size = Math.ceil(r * pad * 2 * ss);
      const c = mk(size, size);
      const g = c.getContext('2d');
      g.translate(size / 2, size / 2);
      g.scale(ss, ss);
      g.lineJoin = 'round';
      artPlayer(g, r);
      s = { c, r, pad, size, w: whiteOf(c) };
      cache.set('__player', s);
      return s;
    },
    /* 小图标：给图鉴/卡片用（返回 dataURL 不方便，直接返回 canvas） */
    icon(type) {
      return this.get(type).c;
    },
    /* 角色头像：异步加载 base64 图片，返回 Image 对象（未加载完返回 null） */
    face(charId) {
      const imgs = (this._faces || (this._faces = {}));
      if (imgs[charId] !== undefined) return imgs[charId];
      const src = (global.CHAR_FACE || {})[charId];
      if (!src) { imgs[charId] = null; return null; }
      const img = new Image();
      img.onload = () => { imgs[charId] = img; };
      img.src = src;
      imgs[charId] = null;  // 加载中
      return null;
    },
  };

  N.Sprites = Sprites;
  N.Sprites.ART = ART;
})(window);
