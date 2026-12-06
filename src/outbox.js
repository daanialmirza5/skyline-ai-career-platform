// Transactional outbox → n8n. Messages are written in the same request that creates them, then a worker
// delivers them to an n8n webhook (which owns SMTP/Gmail/WhatsApp credentials). Without N8N_WEBHOOK_URL the
// worker records them in a local delivery log, so the flow is demonstrable end to end.
import { all, run, insert, get, J, S } from './db.js';
import { uid, now } from './util.js';

export const status = { provider: process.env.N8N_WEBHOOK_URL ? 'n8n' : 'local-log', webhook: process.env.N8N_WEBHOOK_URL || null, lastError: null, delivered: 0 };

export function queue(tenantId, msg) {
  const row = { id: uid('ob_'), tenant_id: tenantId, kind: msg.kind, to_email: msg.to, to_name: msg.name || null, subject: msg.subject, body: msg.body, status: 'queued', ref: msg.ref || null, created_at: now() };
  insert('outbox', row);
  return row;
}

async function deliver(m) {
  if (!status.webhook) return { provider: 'local-log' };
  const r = await fetch(status.webhook, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Skyline-Secret': process.env.N8N_SHARED_SECRET || '' },
    body: JSON.stringify({ outboxId: m.id, tenant: m.tenant_id, kind: m.kind, to: m.to_email, name: m.to_name, subject: m.subject, body: m.body, ref: m.ref,
      replyHook: `${process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3100'}/api/hooks/n8n/reply` }),
    signal: AbortSignal.timeout(Number(process.env.N8N_TIMEOUT_MS || 30000)),
  });
  if (!r.ok) throw new Error(`n8n webhook returned ${r.status}`);
  return { provider: 'n8n', response: await r.json().catch(() => ({})) };
}

let busy = false;
export async function tick() {
  if (busy) return;
  busy = true;
  try {
    const batch = all("SELECT * FROM outbox WHERE status IN ('queued','retry') AND attempts < 8 ORDER BY created_at LIMIT 24");
    const one = async (m) => {
      try {
        const res = await deliver(m);
        run("UPDATE outbox SET status = 'sent', provider = ?, sent_at = ?, attempts = attempts + 1, error = NULL WHERE id = ?", res.provider, now(), m.id);
        status.delivered++;
      } catch (e) {
        status.lastError = e.message;
        run("UPDATE outbox SET status = ?, attempts = attempts + 1, error = ? WHERE id = ?", m.attempts >= 7 ? 'failed' : 'retry', e.message, m.id);
      }
    };
    for (let i = 0; i < batch.length; i += 4) await Promise.all(batch.slice(i, i + 4).map(one)); // 4 deliveries in parallel
  } finally { busy = false; }
}

export function startWorker(ms = 2000) { const t = setInterval(() => tick().catch(() => {}), ms); t.unref?.(); return t; }

/** Reply tracking: n8n's IMAP trigger posts replies here; we classify intent for the officer. */
export function recordReply(tenantId, outboxId, from, text) {
  const m = get('SELECT * FROM outbox WHERE id = ? AND tenant_id = ?', outboxId, tenantId);
  if (!m) return null;
  const t = String(text || '').toLowerCase();
  const intent = /not (be )?(able|interested)|decline|no openings|unable|regret/.test(t) ? 'declined' : /interested|happy to|confirm|yes|schedule|slot|visit/.test(t) ? 'interested' : 'needs-review';
  const reply = { from, text: String(text).slice(0, 4000), intent, at: now() };
  run("UPDATE outbox SET reply = ?, status = 'replied' WHERE id = ?", S(reply), outboxId);
  if (m.ref && m.kind === 'bulk_invite') run("UPDATE companies SET status = ? WHERE id = ? AND tenant_id = ?", intent === 'interested' ? 'interested' : intent === 'declined' ? 'declined' : 'replied', m.ref, tenantId);
  return reply;
}

export const list = (tenantId, limit = 200) => all('SELECT * FROM outbox WHERE tenant_id = ? ORDER BY created_at DESC LIMIT ?', tenantId, limit).map((m) => ({ ...m, reply: J(m.reply) }));
