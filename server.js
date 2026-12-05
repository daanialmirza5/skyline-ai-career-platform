// Skyline Campus — agentic placement-intelligence platform.
import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { open, all, get, J } from './src/db.js';
import { seed } from './src/seed.js';
import { session, issue, clear, requireRole } from './src/auth.js';
import { router } from './src/routes/api.js';
import student from './src/routes/student.js';
import officer from './src/routes/officer.js';
import recruiter from './src/routes/recruiter.js';
import * as graph from './src/graph.js';
import * as outbox from './src/outbox.js';
import * as agents from './src/agents.js';
import * as approvals from './src/approvals.js';
import * as audit from './src/audit.js';
import { aiEnabled, MODEL } from './src/ai.js';
import { HttpError, notFound, bad, forbidden } from './src/util.js';
import { ROLE_MAP } from './public/js/data.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3100);

open();
if (seed()) console.log('  Seeded demo data for 2 colleges');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '300kb' }));
app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); next(); });
app.use(session);

const pub = router();
pub.get('/status', () => ({
  ai: aiEnabled(), model: aiEnabled() ? MODEL : null,
  graph: { engine: graph.status.engine, connected: graph.status.connected, nodes: graph.status.nodes, synced: graph.status.synced, error: graph.status.error ? 'unreachable' : null },
  automation: { provider: outbox.status.provider, delivered: outbox.status.delivered },
  sandbox: 'node-permission-model', db: 'sqlite (row-scoped by tenant)',
}));
pub.get('/tenants', () => all('SELECT id, name, city, code FROM tenants ORDER BY name').map((t) => ({
  ...t,
  personas: all("SELECT id, role, name, title, org, branch, target_role, approved, flags FROM users WHERE tenant_id = ? AND (role != 'student' OR flags LIKE '%hero%') ORDER BY CASE role WHEN 'student' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END", t.id)
    .map((u) => ({ id: u.id, role: u.role, name: u.name, title: u.title || (u.role === 'student' ? `${u.branch} · final year · aiming for ${ROLE_MAP[u.target_role]?.name}` : u.org), approved: !!u.approved })),
  students: get("SELECT COUNT(*) AS n FROM users WHERE tenant_id = ? AND role = 'student'", t.id).n,
})));
pub.post('/auth/login', (req, res) => {
  const u = get('SELECT * FROM users WHERE id = ?', String(req.body.userId || ''));
  if (!u) throw notFound('User not found');
  issue(res, u);
  audit.append(u.tenant_id, { id: u.id, role: u.role, name: u.name }, 'auth.login', u.id, {});
  return { id: u.id, role: u.role, name: u.name, tenant: u.tenant_id };
});
pub.post('/auth/logout', (req, res) => { clear(res); return { ok: true }; });
pub.get('/auth/me', (req) => {
  if (!req.user) return { user: null };
  const t = get('SELECT id, name, city, code FROM tenants WHERE id = ?', req.user.tenant_id);
  const u = req.user;
  return { user: { id: u.id, role: u.role, name: u.name, title: u.title, org: u.org, branch: u.branch, approved: !!u.approved, target: u.target_role }, tenant: t };
});

// n8n → app webhooks (shared-secret protected)
const hooks = router();
hooks.use((req, _res, next) => {
  const secret = process.env.N8N_SHARED_SECRET;
  if (!secret || req.get('X-Skyline-Secret') !== secret) throw forbidden('Bad webhook secret');
  next();
});
hooks.post('/n8n/reply', (req) => {
  const t = get('SELECT id FROM tenants WHERE id = ?', String(req.body.tenant || ''));
  if (!t) throw bad('Unknown tenant');
  const reply = outbox.recordReply(t.id, req.body.outboxId, req.body.from, req.body.text);
  if (!reply) throw notFound('Message not found');
  audit.append(t.id, { id: 'n8n', role: 'automation' }, 'outreach.reply', req.body.outboxId, { intent: reply.intent, via: 'n8n' });
  return reply;
});
hooks.post('/n8n/inbound-email', async (req) => {
  const t = get('SELECT id FROM tenants WHERE id = ?', String(req.body.tenant || ''));
  if (!t) throw bad('Unknown tenant');
  const { data, source } = await agents.parseDriveEmail(String(req.body.text || ''));
  const slot = agents.proposeSlot(t.id, data.dates || []);
  if (!slot.date) return { extracted: data, proposal: null, reason: slot.tried };
  const p = approvals.propose(t.id, { kind: 'drive', title: `Schedule ${data.company} drive on ${slot.date} (${slot.slot})`, agent: 'drive-scheduler-agent (n8n inbox)', payload: { ...data, date: slot.date, slot: slot.slot, source: 'n8n-inbox' }, explanation: { summary: `Recruiter email received via n8n IMAP trigger and parsed by ${source === 'claude' ? 'Claude' : 'the rule-based parser'}.`, factors: slot.tried.map((x) => `${x.date}: ${x.ok ? '✓' : '✗'} ${x.why}`), confidence: source === 'claude' ? 0.9 : 0.75 } });
  return { extracted: data, proposal: { id: p.id, title: p.title } };
});

app.use('/api', pub);
app.use('/api/hooks', hooks);
app.use('/api/me', requireRole('student'), student);
app.use('/api/officer', requireRole('officer'), officer);
app.use('/api/recruiter', requireRole('recruiter'), recruiter);
app.use('/api', (req) => { throw notFound(`No API route ${req.method} ${req.path}`); });

app.use(express.static(join(__dirname, 'public'), { extensions: ['html'] }));
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(join(__dirname, 'public', 'index.html')));

app.use((err, req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...(err.extra ? { details: err.extra } : {}) });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

export default app;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  app.listen(PORT, async () => {
    console.log(`\n  Skyline Campus → http://localhost:${PORT}`);
    console.log(`  AI: ${aiEnabled() ? MODEL : 'local engine (set ANTHROPIC_API_KEY for Claude)'}`);
    outbox.startWorker();
    await graph.init();
    if (graph.status.connected) { await graph.syncAll().catch((e) => console.warn('[graph] sync failed', e.message)); console.log(`  Graph: Neo4j (${graph.status.nodes} nodes)`); }
    else console.log('  Graph: SQL fallback (set NEO4J_URI for Neo4j)');
    console.log(`  Automation: ${outbox.status.provider}\n`);
  });
}
