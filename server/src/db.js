// 数据库连接与事务工具：使用 Node 内置 node:sqlite（实验特性，会有 experimental 警告，可忽略）
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_FILE = path.join(SRC_DIR, 'schema.sql');

// 初始化时写入的会计科目
export const DEFAULT_ACCOUNTS = [
  { code: '1001', name: '支付宝在途资金', type: 'asset', normalSide: 'debit' },
  { code: '1002', name: '银行存款', type: 'asset', normalSide: 'debit' },
  { code: '2001', name: '众筹项目专项资金', type: 'liability', normalSide: 'credit' },
  { code: '5601', name: '帮扶支出', type: 'expense', normalSide: 'debit' }
];

// 记录每个连接的事务嵌套深度，避免 withTransaction 重复 BEGIN
const txDepth = new WeakMap();

export function nowIso() {
  return new Date().toISOString();
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function openDatabase(dbFile) {
  const location = String(dbFile || ':memory:');
  if (location !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(location)), { recursive: true });
  }
  const db = new DatabaseSync(location);
  db.exec('PRAGMA foreign_keys = ON');
  if (location !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL');
  }
  db.exec(fs.readFileSync(SCHEMA_FILE, 'utf8'));

  // 科目使用 INSERT OR IGNORE，重复初始化不会产生脏数据
  const insert = db.prepare('INSERT OR IGNORE INTO ledger_accounts (code, name, type, normal_side) VALUES (?, ?, ?, ?)');
  for (const account of DEFAULT_ACCOUNTS) {
    insert.run(account.code, account.name, account.type, account.normalSide);
  }
  return db;
}

// 同步事务包装：BEGIN IMMEDIATE / COMMIT / ROLLBACK
// 只支持同步函数；已在事务中时直接执行，由最外层统一提交
export function withTransaction(db, fn) {
  if (txDepth.get(db)) return fn();
  db.exec('BEGIN IMMEDIATE');
  txDepth.set(db, 1);
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // 事务可能已被 SQLite 自动回滚，忽略
    }
    throw error;
  } finally {
    txDepth.set(db, 0);
  }
}
