// Append-only, tamper-evident audit trail. Each entry stores the SHA-256 of the previous entry, so
// editing or deleting any row breaks the chain from that point on — verify() pinpoints where.
import { get, all, run } from './db.js';
import { sha256, now } from './util.js';

const GENESIS = '0'.repeat(64);
const digest = (e) => sha256([e.tenant_id, e.seq, e.ts, e.actor, e.actor_role, e.action, e.entity, e.data, e.prev_hash].join('|'));

export function append(tenantId, actor, action, entity, data = {}) {
  const last = get('SELECT seq, hash FROM audit WHERE tenant_id = ? ORDER BY seq DESC LIMIT 1', tenantId);
  const e = {
    tenant_id: tenantId, seq: (last?.seq || 0) + 1, ts: now(),
    actor: actor?.id || actor?.name || String(actor || 'system'), actor_role: actor?.role || 'system',
    action, entity: entity || '', data: JSON.stringify(data ?? {}), prev_hash: last?.hash || GENESIS,
  };
  e.hash = digest(e);
  run('INSERT INTO audit (tenant_id, seq, ts, actor, actor_role, action, entity, data, prev_hash, hash) VALUES (?,?,?,?,?,?,?,?,?,?)',
    e.tenant_id, e.seq, e.ts, e.actor, e.actor_role, e.action, e.entity, e.data, e.prev_hash, e.hash);
  return e;
}

export function verify(tenantId) {
  const rows = all('SELECT * FROM audit WHERE tenant_id = ? ORDER BY seq', tenantId);
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev) return { ok: false, count: rows.length, brokenAt: r.seq, reason: 'Link to previous entry does not match' };
    if (digest(r) !== r.hash) return { ok: false, count: rows.length, brokenAt: r.seq, reason: 'Entry content was modified after it was written' };
    prev = r.hash;
  }
  return { ok: true, count: rows.length, head: prev };
}

export const list = (tenantId, { limit = 200, action, actorRole } = {}) => {
  let sql = 'SELECT * FROM audit WHERE tenant_id = ?';
  const p = [tenantId];
  if (action) { sql += ' AND action LIKE ?'; p.push(`${action}%`); }
  if (actorRole) { sql += ' AND actor_role = ?'; p.push(actorRole); }
  return all(`${sql} ORDER BY seq DESC LIMIT ?`, ...p, limit).map((r) => ({ ...r, data: JSON.parse(r.data || '{}') }));
};

/** DPDP transparency: record every time an officer/recruiter/agent reads a student's data. */
export function logAccess(tenantId, studentId, actor, purpose) {
  run('INSERT INTO access_log (tenant_id, student_id, actor, actor_role, purpose, ts) VALUES (?,?,?,?,?,?)',
    tenantId, studentId, actor?.name || actor?.id || 'system', actor?.role || 'system', purpose, now());
}
