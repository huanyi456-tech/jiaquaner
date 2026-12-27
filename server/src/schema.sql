-- 家圈儿后端数据库结构（SQLite）
-- 约定：所有金额字段均为整数「分」，对外展示时再换算成「元」

CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY NOT NULL,
  family_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL,
  family_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS funds (
  id TEXT PRIMARY KEY NOT NULL,
  family_id TEXT NOT NULL,
  title TEXT NOT NULL,
  purpose TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target_cents INTEGER NOT NULL,
  deadline TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'raising',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY NOT NULL,
  out_trade_no TEXT NOT NULL UNIQUE,
  family_id TEXT NOT NULL,
  fund_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  anonymous INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  channel TEXT NOT NULL DEFAULT 'alipay',
  trade_no TEXT,
  paid_at TEXT,
  refunded_at TEXT,
  raw_notify TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_accounts (
  code TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  normal_side TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY NOT NULL,
  family_id TEXT NOT NULL,
  entry_no INTEGER NOT NULL,
  entry_date TEXT NOT NULL,
  memo TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (source_type, source_id)
);

CREATE TABLE IF NOT EXISTS journal_lines (
  id TEXT PRIMARY KEY NOT NULL,
  entry_id TEXT NOT NULL,
  account_code TEXT NOT NULL,
  fund_id TEXT,
  debit_cents INTEGER NOT NULL DEFAULT 0,
  credit_cents INTEGER NOT NULL DEFAULT 0,
  CHECK (debit_cents >= 0 AND credit_cents >= 0 AND (debit_cents = 0 OR credit_cents = 0))
);

CREATE TABLE IF NOT EXISTS aid_cases (
  id TEXT PRIMARY KEY NOT NULL,
  family_id TEXT NOT NULL,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  category TEXT NOT NULL,
  need TEXT NOT NULL,
  story TEXT NOT NULL DEFAULT '',
  target_cents INTEGER NOT NULL DEFAULT 0,
  contact TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS aid_records (
  id TEXT PRIMARY KEY NOT NULL,
  family_id TEXT NOT NULL,
  case_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  type TEXT NOT NULL,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL DEFAULT '',
  entry_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_members_family ON members (family_id);
CREATE INDEX IF NOT EXISTS idx_funds_family ON funds (family_id);
CREATE INDEX IF NOT EXISTS idx_orders_family ON orders (family_id);
CREATE INDEX IF NOT EXISTS idx_orders_fund ON orders (fund_id);
CREATE INDEX IF NOT EXISTS idx_journal_entries_family ON journal_entries (family_id, entry_no);
CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines (entry_id);
CREATE INDEX IF NOT EXISTS idx_aid_cases_family ON aid_cases (family_id);
CREATE INDEX IF NOT EXISTS idx_aid_records_case ON aid_records (case_id);
