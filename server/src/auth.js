// 会话认证：token 只把 sha256 存入数据库，明文只返回给客户端一次
import crypto from 'node:crypto';
import { nowIso } from './db.js';

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function createSession(db, { memberId, familyId } = {}) {
  if (!memberId || !familyId) throw new Error('创建会话缺少成员或家庭');
  const token = crypto.randomBytes(32).toString('hex');
  const now = nowIso();
  db.prepare(
    'INSERT INTO sessions (token_hash, member_id, family_id, created_at, last_seen) VALUES (?, ?, ?, ?, ?)'
  ).run(hashToken(token), memberId, familyId, now, now);
  return token;
}

// 校验会话：按 last_seen 滚动计算有效期（SESSION_TTL_DAYS），过期即删除
export function readSession(db, token, { ttlDays = 30 } = {}) {
  if (!token) return null;
  const hash = hashToken(token);
  const row = db
    .prepare(
      `SELECT s.token_hash, s.member_id, s.family_id, s.last_seen, m.name, m.role
       FROM sessions s
       JOIN members m ON m.id = s.member_id
       WHERE s.token_hash = ?`
    )
    .get(hash);
  if (!row) return null;

  const lastSeen = new Date(row.last_seen || 0).getTime();
  const ttlMs = Math.max(1, Number(ttlDays) || 30) * 24 * 60 * 60 * 1000;
  if (!Number.isFinite(lastSeen) || Date.now() - lastSeen > ttlMs) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash);
    return null;
  }

  db.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ?').run(nowIso(), hash);
  return { memberId: row.member_id, familyId: row.family_id, name: row.name, role: row.role };
}
