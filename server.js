// Skyline Campus — agentic placement-intelligence platform.
import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { open, all, get, run, insert, J } from './src/db.js';
import { seed } from './src/seed.js';
import { session, issue, clear, requireRole, verifyPassword, hashPassword, passwordProblem, rateLimit, apiLimiter } from './src/auth.js';
import { dept, university } from './src/routes/org.js';
import { issuerProfile, verifyCredential } from './src/credentials.js';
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
// Behind a hosting proxy (Render, Railway, Fly), set TRUST_PROXY=1 so rate limits see the real client IP.
const TRUST = process.env.TRUST_PROXY;
app.set('trust proxy', TRUST ? (/^\d+$/.test(TRUST) ? Number(TRUST) : TRUST) : 'loopback');
app.use(express.json({ limit: '300kb' }));
app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); next(); });
app.use(session);

const pub = router();
pub.get('/status', () => ({
  ai: aiEnabled(), model: aiEnabled() ? MODEL : null,
  graph: { engine: graph.status.engine, connected: graph.status.connected, nodes: graph.status.nodes, rels: graph.status.rels, synced: graph.status.synced, degraded: graph.status.degraded, error: graph.status.error ? 'unreachable' : null },
  automation: { provider: outbox.status.provider, delivered: outbox.status.delivered },
  sandbox: 'node-permission-model', db: 'sqlite (row-scoped by tenant)',
}));
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Skyline@2026';
pub.get('/tenants', () => ({
  colleges: all('SELECT id, name, city, code FROM tenants ORDER BY name').map((t) => ({ ...t, students: get("SELECT COUNT(*) AS n FROM users WHERE tenant_id = ? AND role = 'student'", t.id).n })),
  // demo accounts are seeded with a shared demo password so judges can explore every role
  demo: { password: DEMO_PASSWORD, accounts: all("SELECT u.email, u.role, u.name, u.title, u.org, u.branch, u.dept_branch, u.approved, t.code FROM users u JOIN tenants t ON t.id = u.tenant_id WHERE u.password_hash IS NOT NULL AND u.flags LIKE '%demo%' ORDER BY t.code, CASE u.role WHEN 'student' THEN 0 WHEN 'officer' THEN 1 WHEN 'dept' THEN 2 WHEN 'recruiter' THEN 3 ELSE 4 END") },
}));
pub.post('/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const lim = rateLimit(`login:${req.ip}:${email}`, 10, 10 * 60000);
  if (!lim.ok) throw new HttpError(429, `Too many attempts — try again in ${Math.ceil(lim.retryInSec / 60)} min`);
  const u = email ? get('SELECT * FROM users WHERE lower(email) = ? AND password_hash IS NOT NULL', email) : null;
  if (!u || !verifyPassword(req.body.password, u.password_hash)) throw new HttpError(401, 'Email or password is incorrect.');
  issue(res, u);
  run('UPDATE users SET last_login = ? WHERE id = ?', new Date().toISOString(), u.id);
  audit.append(u.tenant_id, { id: u.id, role: u.role, name: u.name }, 'auth.login', u.id, {});
  return { id: u.id, role: u.role, name: u.name, tenant: u.tenant_id };
});
pub.post('/auth/signup', (req, res) => {
  const lim = rateLimit(`signup:${req.ip}`, 5, 60 * 60000);
  if (!lim.ok) throw new HttpError(429, 'Too many sign-ups from this network — try later.');
  const code = String(req.body.joinCode || '').trim().toUpperCase();
  const tenant = all('SELECT id, name, config FROM tenants').find((t) => (J(t.config, {}).joinCode || '').toUpperCase() === code);
  if (!tenant) throw bad('That college join code is not valid. Ask your T&P cell for it.');
  const name = String(req.body.name || '').trim(), email = String(req.body.email || '').trim().toLowerCase();
  if (name.length < 3) throw bad('Enter your full name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email.');
  const problem = passwordProblem(req.body.password);
  if (problem) throw bad(problem);
  if (get('SELECT id FROM users WHERE lower(email) = ?', email)) throw bad('An account with this email already exists.');
  const branch = ['CSE', 'IT', 'AIML', 'ENTC', 'MECH'].includes(req.body.branch) ? req.body.branch : 'CSE';
  const id = `u_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  insert('users', { id, tenant_id: tenant.id, role: 'student', name, email, branch, year: 4, gender: null, category: null, cgpa: Number(req.body.cgpa) || null, backlogs: 0, target_role: ROLE_MAP[req.body.target] ? req.body.target : 'sde', password_hash: hashPassword(req.body.password), consent: JSON.stringify({ recruiterVisible: false, analytics: true, notices: true, at: new Date().toISOString() }), flags: JSON.stringify({ cgpaPending: true }), created_at: new Date().toISOString() });
  const u = get('SELECT * FROM users WHERE id = ?', id);
  issue(res, u);
  audit.append(tenant.id, { id, role: 'student', name }, 'auth.signup', id, { branch, note: 'CGPA self-reported; pending verification by T&P' });
  return { id, role: 'student', name, tenant: tenant.id };
});
pub.post('/auth/password', (req) => {
  if (!req.user) throw new HttpError(401, 'Sign in first');
  if (!verifyPassword(req.body.current, req.user.password_hash)) throw bad('Current password is incorrect.');
  const problem = passwordProblem(req.body.next);
  if (problem) throw bad(problem);
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(req.body.next), req.user.id);
  audit.append(req.user.tenant_id, { id: req.user.id, role: req.user.role, name: req.user.name }, 'auth.password.change', req.user.id, {});
  return { ok: true };
});
pub.post('/auth/logout', (req, res) => { clear(res); return { ok: true }; });
pub.get('/auth/me', (req) => {
  if (!req.user) return { user: null };
  const t = get('SELECT id, name, city, code FROM tenants WHERE id = ?', req.user.tenant_id);
  const u = req.user;
  const uni = u.university_id ? get('SELECT id, name, city FROM universities WHERE id = ?', u.university_id) : null;
  return { user: { id: u.id, role: u.role, name: u.name, title: u.title, org: u.org, branch: u.branch, dept: u.dept_branch, approved: !!u.approved, target: u.target_role, email: u.email }, tenant: t, university: uni };
});
// public credential verification (no login): anyone can check a Skyline-issued credential
pub.post('/public/verify-credential', (req) => verifyCredential(req.body?.credential || req.body));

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

app.use('/api', apiLimiter);
app.use('/api', pub);
app.use('/api/hooks', hooks);
app.use('/api/me', requireRole('student'), student);
app.use('/api/officer', requireRole('officer'), officer);
app.use('/api/recruiter', requireRole('recruiter'), recruiter);
app.use('/api/dept', requireRole('dept'), dept);
app.use('/api/university', requireRole('university'), university);
app.get('/issuers/:tenantId', (req, res) => { try { res.json(issuerProfile(req.params.tenantId)); } catch { res.status(404).json({ error: 'Unknown issuer' }); } });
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
    console.log(`  Automation: ${outbox.status.provider}`);
    if (process.env.NEO4J_URI) {
      console.log('  Graph: connecting to Neo4j in the background (SQL graph serves meanwhile)\n');
      graph.start({ onReady: (s) => console.log(`  Graph: Neo4j ready · ${s.nodes} nodes, ${s.rels} relationships synced`) });
    } else console.log('  Graph: SQL graph (set NEO4J_URI for Neo4j)\n');
  });
}
