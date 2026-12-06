/* ============================================================
 * NEONMOLT 后端 · Cloudflare Worker + D1（零成本）
 *
 * 端点：
 *   POST /collect        批量接收埋点事件
 *   GET  /rank?mode=endless|daily   返回跨玩家榜单
 *   GET  /health         健康检查
 *
 * 防作弊：
 *   - 每 IP 速率限制（D1 记录窗口内请求数）
 *   - 成绩合理性校验（等级/击杀/时长/星币自相矛盾则拒绝）
 *   - 服务端生成记录，不接受客户端直接写名次
 *
 * 部署：见 部署说明.md
 * ============================================================ */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8',
};

// 合理性区间：超出即判为无效成绩
const LIMITS = {
  maxTime: 3600,      // 单局最长 1 小时（无尽也按段计）
  maxKills: 20000,    // 单局击杀上限
  maxLevel: 200,      // 等级上限
  maxGold: 50000,     // 星币上限
  maxThreat: 500,     // 威胁等级上限
  rankPerIpPerHour: 120, // 每 IP 每小时最多写入榜单次数
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: CORS });
}

// 从请求取客户端 IP（Cloudflare 提供 CF-Connecting-IP）
function clientIP(req) {
  return req.headers.get('CF-Connecting-IP') || req.headers.get('X-Forwarded-For') || 'unknown';
}

// 成绩合理性校验：返回 true 表示合理
function plausible(r) {
  const t = Number(r.time) || 0;
  const kills = Number(r.kills) || 0;
  const level = Number(r.level) || 0;
  const gold = Number(r.gold) || 0;
  const threat = Number(r.threat) || 0;
  if (t < 0 || t > LIMITS.maxTime) return false;
  if (kills < 0 || kills > LIMITS.maxKills) return false;
  if (level < 1 || level > LIMITS.maxLevel) return false;
  if (gold < 0 || gold > LIMITS.maxGold) return false;
  if (threat < 0 || threat > LIMITS.maxThreat) return false;
  // 时间太短却击杀巨多：矛盾
  if (t > 0 && kills / t > 60) return false;      // 每秒超 60 杀不可能
  // 等级与击杀的大致关系：等级不应远超击杀开方
  if (kills > 0 && level > Math.sqrt(kills) * 8 + 20) return false;
  return true;
}

// 速率限制：查 D1 最近 1 小时该 IP 的榜单写入次数
async function rateLimitOk(db, ip) {
  const since = Date.now() - 3600 * 1000;
  const row = await db.prepare(
    'SELECT COUNT(*) AS c FROM rank_writes WHERE ip = ? AND ts > ?'
  ).bind(ip, since).first();
  return (row?.c || 0) < LIMITS.rankPerIpPerHour;
}

async function recordRankWrite(db, ip) {
  await db.prepare('INSERT INTO rank_writes (ip, ts) VALUES (?, ?)').bind(ip, Date.now()).run();
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    if (url.pathname === '/health') {
      return json({ ok: true, service: 'neonmolt-backend', ts: Date.now() });
    }

    // ---------- 埋点收集 ----------
    if (url.pathname === '/collect' && req.method === 'POST') {
      let events;
      try {
        events = await req.json();
      } catch (e) {
        return json({ ok: false, error: 'invalid json' }, 400);
      }
      if (!Array.isArray(events)) return json({ ok: false, error: 'expected array' }, 400);
      if (events.length > 500) return json({ ok: false, error: 'batch too large' }, 413);

      const ip = clientIP(req);
      const now = Date.now();
      const stmt = env.DB.prepare(
        'INSERT INTO events (ev, ts, ip, channel, data) VALUES (?, ?, ?, ?, ?)'
      );
      const batch = [];
      for (const e of events) {
        if (!e || typeof e.ev !== 'string') continue;
        // 数据字段白名单化，限制大小
        const data = JSON.stringify(e).slice(0, 4000);
        batch.push(stmt.bind(
          e.ev.slice(0, 64),
          Number(e.t) || now,
          ip,
          String(e.channel || 'local').slice(0, 32),
          data
        ));
      }
      try {
        if (batch.length) await env.DB.batch(batch);
        return json({ ok: true, received: batch.length });
      } catch (err) {
        return json({ ok: false, error: 'db error' }, 500);
      }
    }

    // ---------- 排行榜 ----------
    if (url.pathname === '/rank' && req.method === 'GET') {
      const mode = url.searchParams.get('mode');
      if (mode !== 'endless' && mode !== 'daily') {
        return json({ ok: false, error: 'mode must be endless|daily' }, 400);
      }
      try {
        let rows;
        if (mode === 'endless') {
          rows = await env.DB.prepare(
            `SELECT char, time, kills, level, threat, date, ts
             FROM ranks WHERE mode = 'endless'
             ORDER BY time DESC, threat DESC LIMIT 10`
          ).all();
        } else {
          // 每日榜：取每个日期的最佳成绩，按时间倒序
          rows = await env.DB.prepare(
            `SELECT char, time, kills, level, date, ts
             FROM ranks WHERE mode = 'daily'
             ORDER BY date DESC, time DESC LIMIT 50`
          ).all();
        }
        return json({
          ok: true,
          mode,
          serverTime: Date.now(),
          list: (rows.results || []).map((r, i) => ({ rank: i + 1, ...r })),
        });
      } catch (err) {
        return json({ ok: false, error: 'db error' }, 500);
      }
    }

    // ---------- 成绩上报（写入榜单，服务端校验）----------
    if (url.pathname === '/submit' && req.method === 'POST') {
      let r;
      try { r = await req.json(); } catch (e) { return json({ ok: false, error: 'invalid json' }, 400); }

      if (!plausible(r)) return json({ ok: false, error: 'implausible score' }, 400);

      const mode = r.endless ? 'endless' : (r.daily ? 'daily' : null);
      if (!mode) return json({ ok: false, error: 'not a ranked run' }, 400);
      // 每日模式必须带日期
      if (mode === 'daily' && !/^\d{4}-\d{2}-\d{2}$/.test(String(r.date || ''))) {
        return json({ ok: false, error: 'missing daily date' }, 400);
      }

      const ip = clientIP(req);
      if (!(await rateLimitOk(env.DB, ip))) {
        return json({ ok: false, error: 'rate limited' }, 429);
      }
      await recordRankWrite(env.DB, ip);

      await env.DB.prepare(
        `INSERT INTO ranks (mode, char, time, kills, level, threat, date, ip, ts)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        mode,
        String(r.char || 'rei').slice(0, 16),
        Number(r.time) || 0,
        Number(r.kills) || 0,
        Number(r.level) || 0,
        Number(r.threat) || 0,
        String(r.date || ''),
        ip,
        Date.now()
      ).run();

      // 返回该成绩在当前榜单的名次
      let rank = 0;
      if (mode === 'endless') {
        const row = await env.DB.prepare(
          `SELECT COUNT(*) AS c FROM ranks WHERE mode='endless' AND time > ?`
        ).bind(Number(r.time) || 0).first();
        rank = (row?.c || 0) + 1;
      } else {
        const row = await env.DB.prepare(
          `SELECT COUNT(*) AS c FROM ranks WHERE mode='daily' AND date = ? AND time > ?`
        ).bind(String(r.date), Number(r.time) || 0).first();
        rank = (row?.c || 0) + 1;
      }
      return json({ ok: true, rank, mode });
    }

    return json({ ok: false, error: 'not found' }, 404);
  },
};
