-- NEONMOLT D1 数据库结构
-- 在 Cloudflare 控制台创建 D1 后，用 `npx wrangler d1 execute neonmolt --file=schema.sql --remote` 初始化

-- 埋点事件表
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ev TEXT NOT NULL,          -- 事件名：boot/open/ret_d1/run_start/run_end/death/card/...
  ts INTEGER NOT NULL,       -- 客户端时间戳（毫秒）
  ip TEXT,                   -- 服务端记录的来源 IP
  channel TEXT,              -- 渠道：crazygames / itch / local
  data TEXT                  -- 完整事件 JSON（含白名单字段）
);
CREATE INDEX IF NOT EXISTS idx_events_ev ON events(ev);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
CREATE INDEX IF NOT EXISTS idx_events_channel ON events(channel);

-- 排行榜表
CREATE TABLE IF NOT EXISTS ranks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mode TEXT NOT NULL,        -- endless / daily
  char TEXT,                 -- 角色 id
  time INTEGER NOT NULL,     -- 成绩（秒）
  kills INTEGER,
  level INTEGER,
  threat INTEGER,            -- 无尽威胁等级
  date TEXT,                 -- 每日挑战日期 YYYY-MM-DD
  ip TEXT,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ranks_mode ON ranks(mode, time DESC);

-- 榜单写入频率限制表
CREATE TABLE IF NOT EXISTS rank_writes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rw_ip_ts ON rank_writes(ip, ts);
