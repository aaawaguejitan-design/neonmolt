/* =========================================================
   霓虹虫潮 · 核心层
   数学 / 随机 / 输入 / 音频 / 对象池 / 设备适配
   零依赖，挂载到 window.N
   ========================================================= */
(function (global) {
  'use strict';
  const N = (global.N = global.N || {});

  /* ---------------- 数学 ---------------- */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sign = (v) => (v < 0 ? -1 : v > 0 ? 1 : 0);
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const rndInt = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
  const angTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);
  // 角度插值（走最短弧）
  function angLerp(a, b, t) {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return a + d * t;
  }
  // 圆-圆碰撞
  const hitCircle = (ax, ay, ar, bx, by, br) => {
    const r = ar + br; return dist2(ax, ay, bx, by) <= r * r;
  };
  // 加权随机
  function weighted(list, key = 'w') {
    let total = 0;
    for (const it of list) total += it[key];
    let r = Math.random() * total;
    for (const it of list) { r -= it[key]; if (r <= 0) return it; }
    return list[list.length - 1];
  }
  // 洗牌
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------------- 随机（可复现） ---------------- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------- 缓动 ---------------- */
  const ease = {
    outQuad: (t) => t * (2 - t),
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    inQuad: (t) => t * t,
    outElastic: (t) => {
      if (t === 0 || t === 1) return t;
      const p = 0.35;
      return Math.pow(2, -10 * t) * Math.sin(((t - p / 4) * TAU) / p) + 1;
    },
  };

  /* ---------------- 颜色 ---------------- */
  // 'rgba(r,g,b,a)' 生成器，避免字符串拼接开销
  function rgba(r, g, b, a) { return 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + a + ')'; }
  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  /* ---------------- 设备适配 ---------------- */
  const DEV = {
    dpr: 1,
    scale: 1,
    w: 720,   // 逻辑宽（设计分辨率）
    h: 1600,  // 逻辑高
    cw: 0, ch: 0, // CSS 像素
    isMobile: false,
  };

  function fitCanvas(canvas, designW, designH) {
    const vv = global.visualViewport;
    const cssW = Math.max(1, Math.round((vv && vv.width) || global.innerWidth || 360));
    const cssH = Math.max(1, Math.round((vv && vv.height) || global.innerHeight || 640));
    let dpr = Math.min(global.devicePixelRatio || 1, 2);

    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    DEV.dpr = dpr;
    DEV.cw = cssW; DEV.ch = cssH;
    // 逻辑分辨率：宽固定 720，高度按屏幕比例延展（避免上下黑边）
    DEV.w = designW;
    DEV.h = Math.round((designH / designW) * (cssW / cssH) * designW);
    // 上式等价于：保持 1 逻辑单位 = 1/720 屏宽
    DEV.h = Math.round(designW * (cssH / cssW));
    DEV.scale = canvas.width / DEV.w;
    DEV.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    return DEV;
  }

  /* ---------------- 输入 ---------------- */
  const Input = {
    // 归一化方向向量
    x: 0, y: 0,
    active: false,
    mag: 0,
    // 摇杆视觉状态
    joyX: 0, joyY: 0, joyDX: 0, joyDY: 0,
    keys: Object.create(null),
    _pid: null, _sx: 0, _sy: 0,
    _el: null, _knob: null, _maxR: 56,

    init(el, knob) {
      this._el = el; this._knob = knob;
      const self = this;

      const start = (id, cx, cy) => {
        if (self._pid !== null) return;
        self._pid = id; self._sx = cx; self._sy = cy;
        self.active = true; self.joyX = cx; self.joyY = cy;
        el.style.left = cx + 'px'; el.style.top = cy + 'px';
        el.classList.add('on');
        knob.style.transform = 'translate(-50%,-50%)';
      };
      const move = (cx, cy) => {
        let dx = cx - self._sx, dy = cy - self._sy;
        const d = Math.hypot(dx, dy);
        const maxR = self._maxR;
        if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
        knob.style.transform = 'translate(calc(-50% + ' + dx + 'px),calc(-50% + ' + dy + 'px))';
        self.joyDX = dx; self.joyDY = dy;
        const m = Math.min(1, d / maxR);
        // 死区
        if (m < 0.14) { self.x = 0; self.y = 0; self.mag = 0; return; }
        const nd = Math.hypot(dx, dy) || 1;
        self.x = dx / nd; self.y = dy / nd;
        // 归一化后按推动幅度给速度（轻微曲线，推到底才全速）
        self.mag = 0.55 + 0.45 * m;
      };
      const end = () => {
        self._pid = null; self.active = false;
        self.x = self.y = 0; self.mag = 0;
        self.joyDX = self.joyDY = 0;
        el.classList.remove('on');
      };

      // 触摸
      el.parentElement.addEventListener('touchstart', (e) => {
        for (const t of e.changedTouches) {
          if (self._pid === null) { start(t.identifier, t.clientX, t.clientY); e.preventDefault(); }
        }
      }, { passive: false });
      global.addEventListener('touchmove', (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === self._pid) { move(t.clientX, t.clientY); e.preventDefault(); }
        }
      }, { passive: false });
      global.addEventListener('touchend', (e) => {
        for (const t of e.changedTouches) if (t.identifier === self._pid) end();
      });
      global.addEventListener('touchcancel', end);

      // 鼠标（桌面调试）
      el.parentElement.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        if (self._pid !== null) return;
        start('m', e.clientX, e.clientY); e.preventDefault();
      });
      global.addEventListener('mousemove', (e) => { if (self._pid === 'm') move(e.clientX, e.clientY); });
      global.addEventListener('mouseup', () => { if (self._pid === 'm') end(); });

      // 键盘
      global.addEventListener('keydown', (e) => {
        self.keys[e.key.toLowerCase()] = true;
        if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) e.preventDefault();
      });
      global.addEventListener('keyup', (e) => { self.keys[e.key.toLowerCase()] = false; });
      global.addEventListener('blur', () => { self.keys = Object.create(null); end(); });
    },

    // 每帧更新：合并键盘输入
    update() {
      if (!isFinite(this.x) || !isFinite(this.y) || !isFinite(this.mag)) {
        this.x = 0; this.y = 0; this.mag = 0; this.active = false;
      }
      const k = this.keys;
      let kx = 0, ky = 0;
      if (k['a'] || k['arrowleft']) kx -= 1;
      if (k['d'] || k['arrowright']) kx += 1;
      if (k['w'] || k['arrowup']) ky -= 1;
      if (k['s'] || k['arrowdown']) ky += 1;
      if (kx || ky) {
        const d = Math.hypot(kx, ky);
        this.x = kx / d; this.y = ky / d; this.mag = 1; this.active = true;
        return true;
      }
      return this.active && this.mag > 0;
    },

    reset() {
      this._pid = null; this.active = false;
      this.x = this.y = this.mag = 0;
      if (this._el) this._el.classList.remove('on');
    },
  };

  /* ---------------- 音频（全程序化合成，零资源） ---------------- */
  const Audio = {
    ctx: null, master: null, enabled: true, _last: Object.create(null),

    init() {
      if (this.ctx) return;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) { this.enabled = false; return; }
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
      // 预生成噪声缓冲
      const len = this.ctx.sampleRate * 0.6;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._noise = buf;
    },

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },

    setVolume(v) { if (this.master) this.master.gain.value = v; },

    // 节流：同名音效最小间隔
    _ok(key, ms) {
      const now = performance.now();
      if (this._last[key] && now - this._last[key] < ms) return false;
      this._last[key] = now;
      return true;
    },

    // 基础振荡器音
    tone(freq, dur, type, vol, slideTo, delay) {
      if (!this.enabled || !this.ctx) return;
      const t0 = this.ctx.currentTime + (delay || 0);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol == null ? 0.2 : vol, t0 + Math.min(0.012, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    },

    // 噪声爆破
    noise(dur, vol, freq, q, type) {
      if (!this.enabled || !this.ctx || !this._noise) return;
      const t0 = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noise;
      const f = this.ctx.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 900, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(80, (freq || 900) * 0.25), t0 + dur);
      f.Q.value = q || 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol == null ? 0.18 : vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.02);
    },

    /* --- 具体音效 --- */
    shoot() { if (!this._ok('shoot', 55)) return; this.tone(880, 0.06, 'square', 0.06, 1400); },
    hit() { if (!this._ok('hit', 40)) return; this.noise(0.06, 0.09, 2400, 1.6); },
    kill() { if (!this._ok('kill', 45)) return; this.noise(0.12, 0.13, 1200, 0.9); this.tone(160, 0.09, 'sawtooth', 0.07, 60); },
    pickup() { if (!this._ok('pk', 45)) return; this.tone(1320, 0.05, 'sine', 0.055, 1760); },
    levelup() {
      if (!this.enabled || !this.ctx) return;
      [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.14, null, i * 0.07));
    },
    hurt() { this.noise(0.2, 0.22, 420, 0.7, 'lowpass'); this.tone(110, 0.18, 'sawtooth', 0.12, 55); },
    die() {
      if (!this.enabled || !this.ctx) return;
      [440, 349, 262, 196].forEach((f, i) => this.tone(f, 0.42, 'sawtooth', 0.13, f * 0.7, i * 0.16));
      this.noise(0.9, 0.2, 300, 0.6, 'lowpass');
    },
    boss() {
      if (!this.enabled || !this.ctx) return;
      this.tone(70, 1.2, 'sawtooth', 0.2, 45);
      this.noise(1.0, 0.16, 200, 0.5, 'lowpass');
    },
    win() {
      if (!this.enabled || !this.ctx) return;
      [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.15, null, i * 0.12));
    },
    ui() { this.tone(660, 0.04, 'square', 0.05, 880); },
    charge() { this.tone(220, 0.3, 'sawtooth', 0.1, 660); },

    /* ---------------- BGM（程序化循环，零音频资源） ---------------- */
    bgmOn: true,
    _bgm: null,

    // 绝对时间点发声（供 BGM 调度器使用）
    _note(freq, dur, type, vol, when, cut) {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = cut || 1400;
      o.type = type || 'triangle';
      o.frequency.setValueAtTime(freq, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(vol, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      o.connect(f); f.connect(g); g.connect(this.master);
      o.start(when); o.stop(when + dur + 0.02);
    },

    _hat(when, vol) {
      if (!this.ctx || !this._noise) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noise;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 6200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(when); src.stop(when + 0.07);
    },

    bgmStart(mood) {
      if (!this.ctx) return;
      if (this._bgm) { this.bgmMood(mood); return; }
      const self = this;
      this._bgm = { step: 0, next: this.ctx.currentTime + 0.12, timer: 0, mood: mood || 'menu', bpm: 96 };
      this._bgm.timer = setInterval(() => self._bgmTick(), 120);
      this.bgmMood(mood);
    },

    bgmStop() {
      if (!this._bgm) return;
      clearInterval(this._bgm.timer);
      this._bgm = null;
    },

    bgmMood(mood) {
      if (!this._bgm) { this.bgmStart(mood); return; }
      this._bgm.mood = mood || 'menu';
      this._bgm.bpm = mood === 'boss' ? 148 : (mood === 'battle' ? 128 : 92);
    },

    _bgmTick() {
      const st = this._bgm;
      if (!st || !this.ctx || !this.bgmOn || !this.enabled) return;
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const spb = 60 / st.bpm / 2;
      if (st.next < now) st.next = now + 0.06;
      let guard = 0;
      while (st.next < now + 0.45 && guard++ < 12) {
        this._bgmStep(st.step, st.next, st.mood);
        st.step++;
        st.next += spb;
      }
    },

    _bgmStep(i, t, mood) {
      const scale = [0, 3, 5, 7, 10];       // 小调五声
      const root = mood === 'boss' ? 46.2 : 55;  // 低音根音
      const bar = i % 16;
      if (bar % 4 === 0) {
        const n = scale[((i / 4) | 0) % scale.length];
        this._note(root * Math.pow(2, n / 12), 0.34, 'sawtooth', 0.05, t, 220);
      }
      const arp = [0, 2, 4, 2, 1, 3, 4, 3][bar % 8];
      const oct = mood === 'menu' ? 4 : 3;
      const f = root * Math.pow(2, oct) * Math.pow(2, scale[arp] / 12);
      this._note(f, 0.16, mood === 'boss' ? 'square' : 'triangle', mood === 'menu' ? 0.018 : 0.026, t, 2600);
      if (mood !== 'menu' && bar % 2 === 1) this._hat(t, mood === 'boss' ? 0.035 : 0.022);
      if (mood === 'boss' && bar % 8 === 0) this._note(root * 0.5, 0.5, 'square', 0.05, t, 160);
    },
  };

  /* ---------------- 震动反馈 ---------------- */
  const Haptics = {
    enabled: true,
    _ok: 0,
    pulse(p, minGap) {
      if (!this.enabled) return;
      const now = performance.now();
      if (now - this._ok < (minGap || 90)) return;
      this._ok = now;
      try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {}
    },
    tap() { this.pulse(8, 60); },
    hurt() { this.pulse(26, 140); },
    kill() { this.pulse(5, 220); },
    boss() { this.pulse([0, 40, 70, 90], 400); },
    level() { this.pulse([0, 14, 40, 18], 200); },
    win() { this.pulse([0, 24, 60, 24, 60, 60], 600); },
  };

  /* ---------------- 对象池 ---------------- */
  class Pool {
    constructor(factory, reset, size) {
      this._factory = factory; this._reset = reset;
      this.free = []; this.live = [];
      for (let i = 0; i < (size || 0); i++) this.free.push(factory());
    }
    get() {
      const o = this.free.pop() || this._factory();
      this.live.push(o);
      return o;
    }
    release(o) {
      const i = this.live.indexOf(o);
      if (i >= 0) { this.live.splice(i, 1); this.free.push(o); }
    }
    clear() {
      while (this.live.length) this.free.push(this.live.pop());
    }
  }

  /* ---------------- 简易事件总线 ---------------- */
  const Bus = {
    _m: Object.create(null),
    on(k, f) { (this._m[k] || (this._m[k] = [])).push(f); },
    off(k, f) { const a = this._m[k]; if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } },
    emit(k, ...a) { const l = this._m[k]; if (l) for (let i = 0; i < l.length; i++) l[i](...a); },
  };

  /* ---------------- 日期工具 ---------------- */
  function dayStr(d) {
    const t = d || new Date();
    const p = (n) => (n < 10 ? '0' : '') + n;
    return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate());
  }
  function dayShift(str, n) {
    const t = new Date(str + 'T00:00:00');
    t.setDate(t.getDate() + n);
    return dayStr(t);
  }
  function dayDiff(a, b) {
    if (!a || !b) return 0;
    const A = new Date(a + 'T00:00:00').getTime();
    const B = new Date(b + 'T00:00:00').getTime();
    return Math.round((B - A) / 86400000);
  }

  /* ---------------- 埋点（本地队列，可接服务端） ---------------- */
  const Track = {
    KEY: 'neonswarm_track_v1',
    queue: [],
    max: 400,
    endpoint: null,      // 填入上报地址即自动 POST（如 https://xxx.workers.dev/collect）
    rankEndpoint: null,  // 榜单接口（如 https://xxx.workers.dev）
    enabled: true,
    channel: 'local',    // 渠道：crazygames / itch / local，由 N.Net 自动识别
    init() {
      try {
        const raw = JSON.parse(global.localStorage.getItem(this.KEY) || '[]');
        if (Array.isArray(raw)) this.queue = raw.slice(-this.max);
      } catch (e) { this.queue = []; }
    },
    log(ev, data) {
      if (!this.enabled) return;
      const rec = { ev: ev, t: Date.now(), channel: this.channel };
      if (data) for (const k in data) rec[k] = data[k];
      this.queue.push(rec);
      if (this.queue.length > this.max) this.queue.splice(0, this.queue.length - this.max);
      this._save();
      if (this.endpoint) this.flush();
      if (global.__NS_DEBUG) console.log('[track]', ev, data || '');
    },
    _save() {
      try { global.localStorage.setItem(this.KEY, JSON.stringify(this.queue)); } catch (e) {}
    },
    flush() {
      if (!this.endpoint || !this.queue.length) return;
      const body = JSON.stringify(this.queue.slice());
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon(this.endpoint, new Blob([body], { type: 'application/json' }));
          this.queue.length = 0; this._save();
        } else {
          fetch(this.endpoint, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: body, keepalive: true,
          }).then(() => { this.queue.length = 0; this._save(); }).catch(() => {});
        }
      } catch (e) {}
    },
    /* 启动 / 留存：同一天多次启动只记一次 open，跨天记 ret_d1 */
    session(store) {
      const today = dayStr();
      const yest = dayShift(today, -1);
      if (!store.firstDay) store.firstDay = today;
      const first = store.firstDay;
      if (store.lastDay === today) {
        this.log('open_same_day', { day: today, plays: store.plays });
      } else {
        const d1 = store.lastDay === yest;
        const gap = dayDiff(store.lastDay || first, today);
        this.log('open', {
          day: today, firstDay: first, d1: d1, gap: gap,
          streak: (store.streak || 0), days: dayDiff(first, today),
        });
        if (d1) this.log('ret_d1', { day: today, streak: (store.streak || 0) + 1 });
        store.streak = d1 ? (store.streak || 0) + 1 : 1;
        store.lastDay = today;
        store.maxStreak = Math.max(store.maxStreak || 1, store.streak);
      }
      store.openDays = store.openDays || {};
      store.openDays[today] = 1;
    },
    dump() { return this.queue.slice(); },
    summary() {
      const q = this.queue;
      const n = (ev) => q.filter((r) => r.ev === ev).length;
      const deaths = {}, cards = {}, reasons = {};
      let st = 0, sn = 0, gold = 0, goldN = 0;
      for (const r of q) {
        if (r.ev === 'death') {
          const k = r.reason || T('未知');
          deaths[k] = (deaths[k] || 0) + 1;
          reasons[k] = (reasons[k] || 0) + 1;
        }
        if (r.ev === 'card') cards[r.name || '?'] = (cards[r.name || '?'] || 0) + 1;
        if (r.ev === 'stage_end') { st += r.time || 0; sn++; }
        if (r.ev === 'run_end') { gold += r.gold || 0; goldN++; }
      }
      const top = (o) => Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, 8).map((k) => k + ' ×' + o[k]);
      return {
        opens: n('open') + n('open_same_day'),
        d1: n('ret_d1'),
        runs: n('run_start'),
        stageEnds: sn,
        avgStageTime: sn ? Math.round(st / sn) : 0,
        avgGold: goldN ? Math.round(gold / goldN) : 0,
        deaths: deaths,
        topDeath: top(reasons),
        topCards: top(cards),
      };
    },
    reset() { this.queue.length = 0; this._save(); },
  };

  /* ---------------- 网络 / 后端接入 ----------------
   * 未配置 rankEndpoint 时全部走本地降级，不影响离线游玩。
   * 部署后端后，在 init 里设置：
   *   N.Track.endpoint = 'https://<你的worker>/collect';
   *   N.Net.base = 'https://<你的worker>';
   */
  const Net = {
    base: null,             // 后端根地址，如 https://neonmolt.xxx.workers.dev
    available: false,       // 后端是否可用（探测后置 true）
    detectChannel() {
      try {
        const h = global.location ? global.location.hostname : '';
        if (/crazygames/i.test(h)) return 'crazygames';
        if (/itch\.io|itch\.Zone/i.test(h)) return 'itch';
      } catch (e) {}
      return 'local';
    },
    init() {
      Track.channel = this.detectChannel();
      if (this.base) this.probe();
    },
    probe() {
      if (!this.base) return;
      fetch(this.base + '/health', { method: 'GET' })
        .then((r) => r.ok ? r.json() : null)
        .then((j) => { this.available = !!(j && j.ok); })
        .catch(() => { this.available = false; });
    },
    // 拉取服务端榜单；失败返回 null（调用方降级到本地）
    fetchRank(mode) {
      if (!this.base) return Promise.resolve(null);
      return fetch(this.base + '/rank?mode=' + encodeURIComponent(mode))
        .then((r) => r.ok ? r.json() : null)
        .catch(() => null);
    },
    // 上报成绩（服务端校验 + 写榜）；失败静默
    submitScore(rec) {
      if (!this.base) return Promise.resolve(null);
      return fetch(this.base + '/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ channel: Track.channel }, rec)),
        keepalive: true,
      }).then((r) => r.ok ? r.json() : null).catch(() => null);
    },
  };

  /* ---------------- 存储 ---------------- */
  const Store = {
    KEY: 'neonswarm_v1',
    data: null,
    load() {
      try { this.data = JSON.parse(global.localStorage.getItem(this.KEY)) || {}; }
      catch (e) { this.data = {}; }
      const d = this.data;
      d.best = d.best || { time: 0, kills: 0, level: 0, win: 0 };
      d.gold = d.gold || 0;
      d.plays = d.plays || 0;
      d.meta = d.meta || {};   // 永久强化等级
      d.seen = d.seen || {};   // 图鉴/首次提示
      d.achv = d.achv || {};   // 成就完成记录
      d.codex = d.codex || {}; // 敌人图鉴点亮
      d.chars = d.chars || { rei: true }; // 已解锁角色
      d.char = d.char || 'rei';          // 当前出战角色
      d.love = d.love || {};             // 好感度
      d.tutDone = !!d.tutDone;           // 新手引导是否完成
      d.settings = Object.assign({ bgm: true, sfx: true, haptics: true }, d.settings || {});
      d.bossTotal = d.bossTotal || 0;    // 累计击破 Boss
      d.daily = d.daily || {};           // 每日挑战成绩 { '2025-01-01': {...} }
      d.endlessBest = d.endlessBest || []; // 无尽榜
      d.streak = d.streak || 0;
      d.openDays = d.openDays || {};
      d.runs = d.runs || 0;
      return d;
    },
    save() {
      try { global.localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) {}
    },
  };

  /* ---------------- 工具 ---------------- */
  const now = () => performance.now();
  const fmtTime = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    const m = (sec / 60) | 0, s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };

  N.TAU = TAU;
  N.clamp = clamp; N.lerp = lerp; N.sign = sign;
  N.rnd = rnd; N.rndInt = rndInt; N.pick = pick;
  N.dist = dist; N.dist2 = dist2; N.angTo = angTo; N.angLerp = angLerp;
  N.hitCircle = hitCircle; N.weighted = weighted; N.shuffle = shuffle;
  N.mulberry32 = mulberry32; N.ease = ease;
  N.rgba = rgba; N.hexToRgb = hexToRgb;
  N.DEV = DEV; N.fitCanvas = fitCanvas;
  N.Input = Input; N.Audio = Audio; N.Pool = Pool; N.Bus = Bus; N.Store = Store;
  N.Track = Track; N.Haptics = Haptics; N.Net = Net;
  N.dayStr = dayStr; N.dayShift = dayShift; N.dayDiff = dayDiff;
  N.now = now; N.fmtTime = fmtTime;
})(window);
