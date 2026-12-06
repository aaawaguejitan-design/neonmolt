/* =========================================================
   霓虹虫潮 · 内容配置
   武器 / 进化 / 敌人 / 词缀 / 被动 / 波次 / Boss 时间轴
   ========================================================= */
(function (global) {
  'use strict';
  const N = global.N;

  /* ===================== 武器 ===================== */
  /* type 决定行为：
     bolt 直线弹丸 / arc 链电 / field 力场 / mine 地雷 / beam 光束 */
  const WEAPONS = {
    pulse: {
      id: 'pulse', name: T('脉冲枪'), icon: '⟢', color: '#3ff2e0', type: 'bolt',
      desc: T('向最近的虫群目标发射能量弹'),
      maxLv: 5,
      lv: [
        { dmg: 12, cd: 0.45, count: 1, speed: 900, pierce: 0, size: 8, spread: 0, desc: T('单发脉冲') },
        { dmg: 15, cd: 0.42, count: 1, speed: 950, pierce: 0, size: 8, spread: 0, desc: T('伤害 +25%') },
        { dmg: 15, cd: 0.42, count: 2, speed: 950, pierce: 0, size: 8, spread: 0.12, desc: T('双发齐射') },
        { dmg: 20, cd: 0.38, count: 2, speed: 1000, pierce: 1, size: 9, spread: 0.12, desc: T('穿透 1 个目标') },
        { dmg: 26, cd: 0.32, count: 3, speed: 1050, pierce: 1, size: 9, spread: 0.18, desc: T('三连发 + 高速') },
      ],
    },
    arc: {
      id: 'arc', name: T('电弧链'), icon: '⌇', color: '#8fd4ff', type: 'arc',
      desc: T('释放闪电，在虫群之间连锁跳跃'),
      maxLv: 5,
      lv: [
        { dmg: 16, cd: 1.4, jumps: 2, range: 270, falloff: 0.85, desc: T('跳跃 2 次') },
        { dmg: 20, cd: 1.3, jumps: 3, range: 290, falloff: 0.88, desc: T('跳跃 3 次') },
        { dmg: 26, cd: 1.2, jumps: 4, range: 310, falloff: 0.9, desc: T('跳跃 4 次，伤害 +30%') },
        { dmg: 34, cd: 1.05, jumps: 5, range: 330, falloff: 0.92, desc: T('跳跃 5 次') },
        { dmg: 44, cd: 0.9, jumps: 7, range: 370, falloff: 0.95, desc: T('跳跃 7 次，几乎无衰减') },
      ],
    },
    field: {
      id: 'field', name: T('相位力场'), icon: '◎', color: '#ffb340', type: 'field',
      desc: T('机体外展开持续力场，范围内敌人持续受伤并被减速'),
      maxLv: 5,
      lv: [
        { dmg: 4.5, tick: 0.34, radius: 118, slow: 0.16, desc: T('半径 118 的伤害力场') },
        { dmg: 5.5, tick: 0.32, radius: 132, slow: 0.20, desc: T('伤害 +22%，范围扩大') },
        { dmg: 7.0, tick: 0.30, radius: 148, slow: 0.26, desc: T('半径 148，减速增强') },
        { dmg: 9.0, tick: 0.27, radius: 164, slow: 0.32, desc: T('伤害 +29%') },
        { dmg: 11.5, tick: 0.24, radius: 182, slow: 0.40, desc: T('高频力场，大范围压制') },
      ],
    },
    mine: {
      id: 'mine', name: T('震荡雷'), icon: '◈', color: '#ff3d8b', type: 'mine',
      desc: T('在身后布设地雷，接触即爆'),
      maxLv: 5,
      lv: [
        { dmg: 30, cd: 1.9, count: 1, radius: 84, life: 8, desc: T('每 2 秒布设 1 枚') },
        { dmg: 38, cd: 1.7, count: 1, radius: 92, life: 9, desc: T('爆炸范围 +10%') },
        { dmg: 48, cd: 1.6, count: 2, radius: 98, life: 10, desc: T('每次布设 2 枚') },
        { dmg: 62, cd: 1.4, count: 2, radius: 110, life: 11, desc: T('伤害 +29%') },
        { dmg: 82, cd: 1.2, count: 3, radius: 126, life: 12, desc: T('3 枚 + 大范围') },
      ],
    },
    plasma: {
      id: 'plasma', name: T('等离子束'), icon: '≡', color: '#c77dff', type: 'beam',
      desc: T('蓄能后向最近方向轰出贯穿光束'),
      maxLv: 5,
      lv: [
        { dmg: 60, cd: 2.8, width: 44, len: 640, charge: 0.45, desc: T('穿透光束') },
        { dmg: 80, cd: 2.6, width: 52, len: 700, charge: 0.42, desc: T('伤害 +33%') },
        { dmg: 100, cd: 2.4, width: 62, len: 760, charge: 0.38, desc: T('光束加宽') },
        { dmg: 132, cd: 2.1, width: 74, len: 840, charge: 0.34, desc: T('伤害 +32%') },
        { dmg: 172, cd: 1.8, width: 90, len: 940, charge: 0.30, desc: T('巨型光束，极速蓄能') },
      ],
    },
    drone: {
      id: 'drone', name: T('伴飞无人机'), icon: '✦', color: '#7dffb0', type: 'bolt',
      desc: T('召唤自动索敌的无人机，与你并肩扫射'),
      maxLv: 5, hidden: true,
      lv: [
        { dmg: 9, cd: 0.70, count: 1, speed: 780, pierce: 1, size: 6, spread: 0.3, desc: T('1 架无人机') },
        { dmg: 12, cd: 0.65, count: 1, speed: 820, pierce: 1, size: 6, spread: 0.3, desc: T('伤害 +33%') },
        { dmg: 12, cd: 0.60, count: 2, speed: 850, pierce: 1, size: 6, spread: 0.35, desc: T('2 架无人机') },
        { dmg: 16, cd: 0.52, count: 2, speed: 900, pierce: 2, size: 7, spread: 0.35, desc: T('穿透 +1') },
        { dmg: 22, cd: 0.44, count: 3, speed: 960, pierce: 2, size: 7, spread: 0.4, desc: T('3 架无人机') },
      ],
    },

    /* ---------- 进化形态（LV5 + 指定被动达标后出现金色卡） ---------- */
    pulseX: {
      id: 'pulseX', name: T('湮灭脉冲'), icon: '⟢', color: '#7dfff2', type: 'bolt',
      desc: T('命中即引爆，弹丸在虫群中炸开'),
      maxLv: 1, evolved: true,
      lv: [{ dmg: 34, cd: 0.26, count: 4, speed: 1120, pierce: 2, size: 11, spread: 0.15, explode: 82, desc: T('4 连爆裂弹') }],
    },
    arcX: {
      id: 'arcX', name: T('雷暴核心'), icon: '⌇', color: '#b6e4ff', type: 'arc',
      desc: T('闪电在敌群中无限传导，每次落点引发雷爆'),
      maxLv: 1, evolved: true,
      lv: [{ dmg: 74, cd: 0.6, jumps: 12, range: 480, falloff: 1, burst: 62, desc: T('12 段无衰减链电') }],
    },
    fieldX: {
      id: 'fieldX', name: T('奇点场'), icon: '◉', color: '#ffd23f', type: 'field',
      desc: T('塌缩的引力场：持续撕扯并牵引范围内的一切'),
      maxLv: 1, evolved: true,
      lv: [{ dmg: 24, tick: 0.15, radius: 248, slow: 0.55, pull: 34, desc: T('超大范围 · 牵引 · 重减速') }],
    },
    mineX: {
      id: 'mineX', name: T('反物质雷'), icon: '❖', color: '#ff7ab8', type: 'mine',
      desc: T('布设反物质弹，连环殉爆'),
      maxLv: 1, evolved: true,
      lv: [{ dmg: 210, cd: 0.85, count: 3, radius: 172, life: 14, chain: true, desc: T('3 枚 · 连锁殉爆') }],
    },
    plasmaX: {
      id: 'plasmaX', name: T('恒星炮'), icon: '☰', color: '#e0b3ff', type: 'beam',
      desc: T('同时轰出三道恒星光束'),
      maxLv: 1, evolved: true,
      lv: [{ dmg: 240, cd: 1.35, width: 108, len: 1150, charge: 0.2, triple: true, desc: T('三向巨型光束') }],
    },
    droneX: {
      id: 'droneX', name: T('蜂群母舰'), icon: '✵', color: '#b6ffd8', type: 'bolt',
      desc: T('六架无人机环绕齐射'),
      maxLv: 1, evolved: true,
      lv: [{ dmg: 28, cd: 0.22, count: 6, speed: 1050, pierce: 3, size: 8, spread: 0.5, ring: true, desc: T('环形六联齐射') }],
    },
  };

  /* 进化条件：base 武器满级 + 被动达到 lv */
  const EVOLVE = {
    pulse: { into: 'pulseX', req: 'crit', reqLv: 3 },
    arc: { into: 'arcX', req: 'damage', reqLv: 4 },
    field: { into: 'fieldX', req: 'area', reqLv: 3 },
    mine: { into: 'mineX', req: 'atkspd', reqLv: 3 },
    plasma: { into: 'plasmaX', req: 'crit', reqLv: 4 },
    drone: { into: 'droneX', req: 'proj', reqLv: 2 },
  };

  /* ===================== 被动 ===================== */
  const PASSIVES = {
    damage: { id: 'damage', name: T('增幅核心'), icon: '▲', color: '#ff6b6b', maxLv: 8, per: 0.10, desc: T('全部伤害 +10%') },
    atkspd: { id: 'atkspd', name: T('超频芯片'), icon: '⚡', color: '#ffd23f', maxLv: 8, per: 0.08, desc: T('攻击频率 +8%') },
    hp: { id: 'hp', name: T('合金装甲'), icon: '▣', color: '#6b8f9c', maxLv: 8, per: 0.18, desc: T('最大生命 +18%') },
    speed: { id: 'speed', name: T('伺服马达'), icon: '»', color: '#3ff2e0', maxLv: 6, per: 0.05, desc: T('移动速度 +5%') },
    magnet: { id: 'magnet', name: T('磁力线圈'), icon: '⊙', color: '#8fd4ff', maxLv: 5, per: 0.22, desc: T('拾取范围 +22%') },
    armor: { id: 'armor', name: T('相位护盾'), icon: '◈', color: '#c77dff', maxLv: 6, per: 0.06, desc: T('受到伤害 -6%') },
    crit: { id: 'crit', name: T('暴击模块'), icon: '✧', color: '#ffb340', maxLv: 6, per: 0.06, desc: T('暴击率 +6%') },
    regen: { id: 'regen', name: T('再生纳米'), icon: '✚', color: '#7dffb0', maxLv: 5, per: 0.8, desc: T('每秒回复 0.8 生命') },
    xp: { id: 'xp', name: T('幸运回路'), icon: '★', color: '#ffd23f', maxLv: 5, per: 0.12, desc: T('经验获取 +12%') },
    area: { id: 'area', name: T('扩散场'), icon: '◎', color: '#ff3d8b', maxLv: 5, per: 0.10, desc: T('技能范围 +10%') },
    proj: { id: 'proj', name: T('多重弹匣'), icon: '⋮', color: '#3ff2e0', maxLv: 3, per: 1, desc: T('弹丸数量 +1') },
  };

  /* ===================== 敌人 ===================== */
  const ENEMIES = {
    crawler: {
      id: 'crawler', name: T('爬虫'), hp: 14, speed: 143, dmg: 3.4, r: 19, xp: 2,
      color: '#ff5a3c', shape: 'poly', sides: 6, spin: 0.6,
    },
    swarm: {
      id: 'swarm', name: T('蜂群'), hp: 8, speed: 189, dmg: 2.2, r: 13, xp: 1,
      color: '#ffa726', shape: 'poly', sides: 3, spin: 2.4,
    },
    charger: {
      id: 'charger', name: T('冲锋虫'), hp: 30, speed: 119, dmg: 6.8, r: 22, xp: 4,
      color: '#ff3d8b', shape: 'diamond', spin: 1.2,
      charge: { cd: 2.4, dur: 0.55, spd: 460, range: 340, wind: 0.5 },
    },
    spitter: {
      id: 'spitter', name: T('炮虫'), hp: 24, speed: 97, dmg: 5.2, r: 20, xp: 4,
      color: '#d94fff', shape: 'circle', spin: 0,
      shoot: { cd: 2.2, range: 480, speed: 300, dmg: 9, count: 1 },
    },
    splitter: {
      id: 'splitter', name: T('分裂虫'), hp: 40, speed: 127, dmg: 5.2, r: 24, xp: 6,
      color: '#b6ff3a', shape: 'circle', spin: 0.8,
      split: { into: 'spawnling', n: 2 },
    },
    spawnling: {
      id: 'spawnling', name: T('幼虫'), hp: 10, speed: 174, dmg: 2.6, r: 13, xp: 1,
      color: '#b6ff3a', shape: 'poly', sides: 3, spin: 3,
    },
    tank: {
      id: 'tank', name: T('甲虫'), hp: 100, speed: 85, dmg: 9.4, r: 31, xp: 12,
      color: '#7fa8bb', shape: 'poly', sides: 4, spin: 0.3, armor: 0.25,
    },
    bomber: {
      id: 'bomber', name: T('自爆虫'), hp: 26, speed: 208, dmg: 4, r: 17, xp: 4,
      color: '#ffd23f', shape: 'circle', spin: 1.6,
      bomb: { range: 74, fuse: 0.62, radius: 96, dmg: 24 },
    },
    // ---- Boss ----
    brood: {
      id: 'brood', name: T('母巢'), hp: 1150, speed: 150, dmg: 14, r: 72, xp: 120,
      color: '#ff3d8b', shape: 'poly', sides: 8, spin: 0.5, boss: true,
      skills: ['summon', 'ring'],
      summon: { cd: 4.2, type: 'swarm', n: 6 },
      ring: { cd: 5.6, n: 14, speed: 220, dmg: 9 },
    },
    reaper: {
      id: 'reaper', name: T('清道夫'), hp: 2500, speed: 176, dmg: 18, r: 78, xp: 220,
      color: '#ff7a3c', shape: 'diamond', spin: 0.9, boss: true,
      skills: ['dash', 'ring'],
      dash: { cd: 3.4, dur: 0.7, spd: 620, wind: 0.6 },
      ring: { cd: 4.8, n: 20, speed: 260, dmg: 12 },
    },
    weaver: {
      id: 'weaver', name: T('织网者'), hp: 4200, speed: 130, dmg: 20, r: 76, xp: 320,
      color: '#b06bff', shape: 'circle', spin: 0.6, boss: true,
      skills: ['spiral', 'blink', 'summon'],
      spiral: { cd: 5.2, dur: 2.4, rate: 0.1, speed: 290, dmg: 11, arms: 3 },
      blink: { cd: 4.6 },
      summon: { cd: 7.5, type: 'spitter', n: 3 },
    },
    colossus: {
      id: 'colossus', name: T('巨像'), hp: 7200, speed: 92, dmg: 26, r: 88, xp: 460,
      color: '#ff9f1c', shape: 'poly', sides: 6, spin: 0.2, boss: true, armor: 0.3,
      skills: ['slam', 'charge', 'summon'],
      slam: { cd: 5.0, r: 560, speed: 760, dmg: 30 },
      charge: { cd: 4.2, dur: 0.85, spd: 540, wind: 0.55 },
      summon: { cd: 8.0, type: 'tank', n: 2 },
    },
    omega: {
      id: 'omega', name: T('终焉核心'), hp: 11500, speed: 160, dmg: 24, r: 94, xp: 600,
      color: '#c77dff', shape: 'poly', sides: 12, spin: 0.4, boss: true,
      skills: ['summon', 'ring', 'dash', 'beam', 'spiral'],
      summon: { cd: 4.6, type: 'charger', n: 5 },
      ring: { cd: 3.6, n: 26, speed: 300, dmg: 15 },
      dash: { cd: 6.0, dur: 0.8, spd: 700, wind: 0.5 },
      beam: { cd: 6.4, wind: 0.85, dur: 1.4, dmg: 26 },
      spiral: { cd: 7.0, dur: 2.2, rate: 0.09, speed: 320, dmg: 14, arms: 4 },
    },
  };

  /* ===================== 精英词缀 ===================== */
  const AFFIXES = {
    rage: { id: 'rage', name: T('狂暴'), color: '#ff5a3c', desc: T('移速 +45%') },
    armor: { id: 'armor', name: T('重甲'), color: '#9fb6c4', desc: T('减伤 50%') },
    volatile: { id: 'volatile', name: T('爆裂'), color: '#ffd23f', desc: T('死亡时爆炸') },
    split: { id: 'split', name: T('分裂'), color: '#b6ff3a', desc: T('死亡时分裂') },
  };

  /* ===================== 波次时间轴 ===================== */
  const WAVES = [
    { t: 0,   pool: [['crawler', 1]],                                              rate: 2.2,  cap: 30 },
    { t: 36,  pool: [['crawler', 3], ['swarm', 1]],                                 rate: 3.2,  cap: 44 },
    { t: 72,  pool: [['crawler', 3], ['swarm', 2], ['charger', 1]],                 rate: 4.2,  cap: 56 },
    { t: 108, pool: [['swarm', 3], ['charger', 2], ['spitter', 1]],                 rate: 5.2,  cap: 68 },
    { t: 144, pool: [['charger', 2], ['spitter', 2], ['splitter', 1]],              rate: 6.2,  cap: 80 },
    { t: 180, pool: [['charger', 2], ['spitter', 2], ['splitter', 2], ['tank', 1]], rate: 7.2,  cap: 92 },
    { t: 216, pool: [['swarm', 4], ['charger', 2], ['bomber', 1], ['tank', 1]],     rate: 8.2,  cap: 104 },
    { t: 252, pool: [['charger', 3], ['spitter', 3], ['splitter', 2], ['bomber', 2]], rate: 9.2, cap: 114 },
    { t: 288, pool: [['swarm', 5], ['charger', 3], ['spitter', 2], ['bomber', 2], ['tank', 2]], rate: 10.2, cap: 124 },
  ];

  /* ===================== 关卡 ===================== */
  // 每关约 5.5 分钟，关内 3 阶段，末尾 1 只 Boss，击破通关
  const STAGE_TIME = 330;
  const STAGES = [
    { id: 0, name: T('第一区 · 锈带'),   short: T('锈带'), color: '#3ff2e0', bg: '#0a0f14',
      boss: 'brood',  phaseNames: [T('游荡'), T('集结'), T('母巢')] },
    { id: 1, name: T('第二区 · 孢子林'), short: T('孢子林'), color: '#7dffb0', bg: '#0a1410',
      boss: 'weaver', phaseNames: [T('孢子'), T('蔓延'), T('织网')] },
    { id: 2, name: T('第三区 · 熔炉'),   short: T('熔炉'), color: '#ffb340', bg: '#140f08',
      boss: 'colossus', phaseNames: [T('灼热'), T('熔流'), T('巨像')] },
  ];



  const RUN_TIME = STAGE_TIME; // 每关时长（兼容旧引用）
  const ENDLESS_BOSS_CD = 150; // 无尽模式 Boss 间隔

  /* ===================== 经验曲线 ===================== */
  function xpNeed(level) {
    return Math.floor(4 + level * 2.8 + Math.pow(level, 1.5) * 0.55);
  }

  /* ===================== 难度曲线 ===================== */
  function hpScale(t) { return 1 + (t / 60) * 0.21 + Math.pow(t / 60, 1.1) * 0.06; }
  function dmgScale(t) { return 1 + (t / 60) * 0.045; }

  /* 精英出现概率：2:30 后逐步提升 */
  function eliteChance(t) {
    if (t < 150) return 0;
    return Math.min(0.17, (t - 150) / 2400);
  }

  /* ===================== 永久强化（元进度） ===================== */
  const META = {
    might:   { id:'might',   g:T('攻 势'), name:T('核心过载'), icon:'▲', max:5, cost:[80,160,280,440,640],   desc:T('初始伤害 +6%') },
    crit:    { id:'crit',    g:T('攻 势'), name:T('精准协议'), icon:'◎', max:5, cost:[100,200,340,520,760],  desc:T('初始暴击率 +3%') },
    area:    { id:'area',    g:T('攻 势'), name:T('扩散矩阵'), icon:'◇', max:5, cost:[110,220,370,570,820],  desc:T('武器范围 +6%') },
    proj:    { id:'proj',    g:T('攻 势'), name:T('多重发射'), icon:'⋔', max:2, cost:[600,1400],              desc:T('初始投射物 +1') },
    vigor:   { id:'vigor',   g:T('生 存'), name:T('强化装甲'), icon:'▣', max:5, cost:[80,160,280,440,640],   desc:T('初始生命 +14') },
    armor:   { id:'armor',   g:T('生 存'), name:T('复合护甲'), icon:'▧', max:4, cost:[140,280,460,680],       desc:T('初始减伤 +3%') },
    regen:   { id:'regen',   g:T('生 存'), name:T('纳米修复'), icon:'✚', max:4, cost:[160,320,520,760],       desc:T('每秒回复 +0.4') },
    revive:  { id:'revive',  g:T('生 存'), name:T('备用机体'), icon:'❖', max:1, cost:[900],                   desc:T('额外复活一次') },
    haste:   { id:'haste',   g:T('辅 助'), name:T('启动加速'), icon:'⚡', max:5, cost:[80,160,280,440,640],   desc:T('初始攻速 +4%') },
    magnet:  { id:'magnet',  g:T('辅 助'), name:T('磁力场'),   icon:'⊙', max:5, cost:[80,160,280,440,640],   desc:T('拾取范围 +12%') },
    xp:      { id:'xp',      g:T('辅 助'), name:T('数据缓存'), icon:'▤', max:5, cost:[90,180,310,480,700],   desc:T('经验获取 +8%') },
    reroll:  { id:'reroll',  g:T('辅 助'), name:T('重抽模块'), icon:'↻', max:2, cost:[350,900],               desc:T('每局免费重抽 +1') },
    startlv: { id:'startlv', g:T('辅 助'), name:T('预载核心'), icon:'★', max:3, cost:[500,1200,2400],         desc:T('开局等级 +1') },
    fortune: { id:'fortune', g:T('辅 助'), name:T('回收协议'), icon:'¥', max:5, cost:[100,200,340,520,760],  desc:T('星币获取 +15%') },
  };

  // 成就：结算时判定，首次完成发放星币奖励
  const ACHV = [
    { id:'first',   name:T('初次清剿'), desc:T('完成第一局清剿'),       icon:'①', reward:50,  check:(g)=>true },
    { id:'kill1k',  name:T('虫群克星'), desc:T('单局击杀 1000 只'),     icon:'✕', reward:120, check:(g)=>g.player.kills>=1000 },
    { id:'kill5k',  name:T('绞肉机'),   desc:T('单局击杀 5000 只'),     icon:'✕', reward:400, check:(g)=>g.player.kills>=5000 },
    { id:'lv50',    name:T('完全体'),   desc:T('单局达到 50 级'),       icon:'⬆', reward:150, check:(g)=>g.player.level>=50 },
    { id:'lv80',    name:T('超越极限'), desc:T('单局达到 80 级'),       icon:'⬆', reward:350, check:(g)=>g.player.level>=80 },
    { id:'boss1',   name:T('猎手'),     desc:T('击破首只 Boss'),        icon:'✦', reward:80,  check:(g)=>g.bossKilled>=1 },
    { id:'boss5',   name:T('清道夫'),   desc:T('累计击破 5 只 Boss'),   icon:'✦', reward:300, check:(g)=>g._bossTotalAll>=5 },
    { id:'win1',    name:T('协议达成'), desc:T('首次通关'),             icon:'◆', reward:300, check:(g)=>g._won },
    { id:'speed',   name:T('闪电战'),   desc:T('3 分钟内通关'),         icon:'⚡', reward:400, check:(g)=>g._won && g.time<=180 },
    { id:'nohit',   name:T('完美机体'), desc:T('通关且全程未受伤'),     icon:'◈', reward:600, check:(g)=>g._won && g.player.hitsTaken===0 },
    { id:'rich',    name:T('回收专家'), desc:T('单局获得 500 星币'),    icon:'¥', reward:200, check:(g)=>g.gold>=500 },
    { id:'endless', name:T('无尽行者'), desc:T('深入无尽 2 分钟'),      icon:'∞', reward:200, check:(g)=>g.endless && g.time>N.STAGE_TIME+120 },
  ];

  /* ===================== 局内补给站（Boss 击破后开启） ===================== */
  // cost 按关卡递增：越往后越贵，逼玩家在「绕路捡钱」和「硬闯」之间做选择
  const SUPPLY = [
    { id:'repair', name:T('战地维修'), icon:'✚', color:'#7dffb0', cost:[60, 100, 140],
      desc:T('回复 55% 最大生命'), tip:T('血量见底时最划算') },
    { id:'module', name:T('军械补给'), icon:'✧', color:'#3ff2e0', cost:[100, 150, 200],
      desc:T('免费三选一强化（不计等级）'), tip:T('白嫖一张卡') },
    { id:'reroll', name:T('重抽扩容'), icon:'↻', color:'#ffb340', cost:[65, 95, 130],
      desc:T('重抽次数 +3'), tip:T('后续两次升级更从容') },
    { id:'overload', name:T('超载充能'), icon:'◈', color:'#ffd23f', cost:[80, 115, 155],
      desc:T('立即充满超载条 · 3 秒无敌'), tip:T('留给下一只 Boss') },
  ];

  /* ===================== 每日挑战 ===================== */
  // 同一天所有人拿到同一套词条：由日期哈希做种子
  const DAILY_MODS = [
    { id:'swift',   name:T('虫群加速'), icon:'»', mul:{ espd:1.22 },              desc:T('敌人移速 +22%') },
    { id:'tough',   name:T('几丁质化'), icon:'▣', mul:{ ehp:1.30 },               desc:T('敌人生命 +30%') },
    { id:'swarm',   name:T('过载孵化'), icon:'⁂', mul:{ rate:1.28 },              desc:T('刷怪密度 +28%') },
    { id:'famine',  name:T('贫矿地带'), icon:'▽', mul:{ xp:0.82 },                desc:T('经验获取 -18%') },
    { id:'greed',   name:T('废土淘金'), icon:'¥', mul:{ gold:1.6 },               desc:T('星币获取 +60%') },
    { id:'bossy',   name:T('巨型个体'), icon:'▲', mul:{ bhp:1.35, bdmg:1.1 },     desc:T('Boss 生命 +35%') },
    { id:'glass',   name:T('轻装突进'), icon:'⚡', mul:{ spd:1.12, dmgTaken:1.2 }, desc:T('移速 +12%，受伤 +20%') },
    { id:'elite',   name:T('精英泛滥'), icon:'✦', mul:{ elite:1.8 },              desc:T('精英出现率 +80%') },
    { id:'lucky',   name:T('幸运回路'), icon:'★', mul:{ xp:1.15, gold:1.2 },      desc:T('经验 +15%，星币 +20%') },
    { id:'haste',   name:T('超频虫群'), icon:'⌁', mul:{ espd:1.15, rate:1.15 },    desc:T('敌人更快更密') },
  ];

  function seedOf(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  const Daily = {
    // 返回当日固定配置：{date, seed, mods:[...], label}
    info(date) {
      const d = date || N.dayStr();
      const seed = seedOf('neonswarm|' + d);
      const rng = N.mulberry32(seed);
      const pool = DAILY_MODS.slice();
      const mods = [];
      for (let i = 0; i < 3 && pool.length; i++) {
        const k = (rng() * pool.length) | 0;
        mods.push(pool.splice(k, 1)[0]);
      }
      return { date: d, seed: seed, mods: mods };
    },
    // 汇总词条倍率
    mul(mods) {
      const m = { espd:1, ehp:1, rate:1, xp:1, gold:1, bhp:1, bdmg:1, spd:1, dmgTaken:1, elite:1 };
      for (const it of mods || []) {
        for (const k in it.mul) m[k] = (m[k] || 1) * it.mul[k];
      }
      return m;
    },
  };

  /* ===================== 羁绊（好感度解锁角色专属被动） ===================== */
  // lv 门槛：20 / 45 / 70，满 100 额外星币加成
  const BOND = {
    rei: [
      { lv:20, name:T('协议同步'), desc:T('全部伤害 +10%'),        mods:{ dmg:0.10 } },
      { lv:45, name:T('冷静判断'), desc:T('暴击率 +8%，重抽 +1'),  mods:{ crit:0.08, reroll:1 } },
      { lv:70, name:T('零号过载'), desc:T('超载充能 +35%'),        mods:{ odRate:0.35 } },
    ],
    hime: [
      { lv:20, name:T('烈焰扩散'), desc:T('技能范围 +12%'),        mods:{ area:0.12 } },
      { lv:45, name:T('嗜血'),     desc:T('击杀回复 0.5 生命'),    mods:{ lifesteal:0.5 } },
      { lv:70, name:T('红莲突进'), desc:T('移速 +10%，伤害 +8%'),  mods:{ spd:0.10, dmg:0.08 } },
    ],
    mio: [
      { lv:20, name:T('数据嗅觉'), desc:T('经验 +12%'),            mods:{ xp:0.12 } },
      { lv:45, name:T('并行线程'), desc:T('弹丸 +1'),              mods:{ proj:1 } },
      { lv:70, name:T('磁力回廊'), desc:T('拾取范围 +35%'),        mods:{ magnet:0.35 } },
    ],
    aure: [
      { lv:20, name:T('加固焊点'), desc:T('最大生命 +12%'),        mods:{ hp:0.12 } },
      { lv:45, name:T('纳米工坊'), desc:T('每秒回复 +0.9'),        mods:{ regen:0.9 } },
      { lv:70, name:T('回收大师'), desc:T('星币获取 +25%'),        mods:{ gold:0.25 } },
    ],
  };

  // 根据好感度汇总羁绊加成
  function bondMods(charId, love) {
    const list = BOND[charId] || [];
    const out = { dmg:0, hp:0, regen:0, crit:0, magnet:0, xp:0, area:0, spd:0, proj:0, reroll:0, odRate:0, lifesteal:0, gold:0, tiers:[] };
    for (const b of list) {
      if ((love || 0) < b.lv) continue;
      out.tiers.push(b);
      for (const k in b.mods) out[k] = (out[k] || 0) + b.mods[k];
    }
    return out;
  }


  N.WEAPONS = WEAPONS;
  N.EVOLVE = EVOLVE;
  N.PASSIVES = PASSIVES;
  N.ENEMIES = ENEMIES;
  N.AFFIXES = AFFIXES;
  N.WAVES = WAVES;
  N.RUN_TIME = RUN_TIME;
  N.STAGES = STAGES;
  N.STAGE_TIME = STAGE_TIME;
  N.ENDLESS_BOSS_CD = ENDLESS_BOSS_CD;
  N.xpNeed = xpNeed;
  N.hpScale = hpScale;
  N.dmgScale = dmgScale;
  N.eliteChance = eliteChance;
  // 战姬角色：每人有独立定位、初始武器、属性倾向、解锁条件与好感度
  const CHARS = [
    { id:'rei',  name:T('零'),   code:'REI',  title:T('脉冲 · 先锋'),   color:'#3ff2e0',
      desc:T('第七区清剿部队的仿生机师。冷静、高效，脉冲步枪是她最信赖的伙伴。'),
      tagline:T('「 protocol 启动。开始清剿。」'),
      weapon:'pulse', passive:'damage',
      mods:{ dmg:0, hp:0, spd:0, crit:0, area:0, magnet:0, regen:0, xp:0 },
      unlock:{ type:'free' } },
    { id:'hime', name:T('绯'),   code:'HIME', title:T('烈焰 · 强袭'),   color:'#ff5a3c',
      desc:T('前线与旗舰的突击手。红发如刃，双能刃撕开虫群时她会露出危险的笑。'),
      tagline:T('「太慢了——让开，该我了。」'),
      weapon:'field', passive:'area',
      mods:{ dmg:0.12, hp:-0.1, spd:0.06, crit:0.04, area:0.15, magnet:0, regen:0, xp:0 },
      unlock:{ type:'kills', need:3000, label:T('累计击杀 3000') } },
    { id:'mio',  name:T('澪'),   code:'MIO',  title:T('雷电 ·  nidus'), color:'#c77dff',
      desc:T('网络战天才，能入侵虫群神经。无人机群围绕她飞舞，像紫色的数据流。'),
      tagline:T('「电路的尽头，是答案。」'),
      weapon:'drone', passive:'proj',
      mods:{ dmg:-0.05, hp:0, spd:0, crit:0.08, area:0, magnet:0.2, regen:0, xp:0.15 },
      unlock:{ type:'achv', need:'boss1', label:T('击破首只 Boss') } },
    { id:'aure', name:T('汞'),   code:'AURE', title:T('合金 · 支援'),   color:'#ffb340',
      desc:T('后勤改装兵，把废土零件变成武器。乐观是她最后的装甲，锤子是真家伙。'),
      tagline:T('「别担心，修得好！」'),
      weapon:'mine', passive:'regen',
      mods:{ dmg:0, hp:0.25, spd:-0.04, crit:0, area:0, magnet:0.1, regen:1.2, xp:0.1 },
      unlock:{ type:'gold', need:3000, label:T('累计获得 3000 星币') } },
  ];

  N.META = META;
  N.ACHV = ACHV;
  N.CHARS = CHARS;
  N.SUPPLY = SUPPLY;
  N.DAILY_MODS = DAILY_MODS;
  N.Daily = Daily;
  N.BOND = BOND;
  N.bondMods = bondMods;
  N.seedOf = seedOf;
})(window);
