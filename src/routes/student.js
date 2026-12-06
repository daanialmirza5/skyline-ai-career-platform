// Student API — everything is scoped to req.user.tenant_id and req.user.id from the signed session.
import { router } from './api.js';
import { all, get, run, J, S } from '../db.js';
import { bad, notFound, now, uid } from '../util.js';
import * as skills from '../skills.js';
import * as ev from '../evidence.js';
import * as mock from '../mockdrive.js';
import * as pv from '../proveit.js';
import * as elig from '../eligibility.js';
import * as graph from '../graph.js';
import * as audit from '../audit.js';
import { propose } from '../approvals.js';
import { runSandboxed, PROBLEM_MAP } from '../coding.js';
import { rateLimit } from '../auth.js';
import { targetCompanies } from '../agents.js';
import * as vc from '../credentials.js';
import { ROLE_MAP, ROLES, SKILL_MAP } from '../../public/js/data.js';

const r = router();
const T = (req) => req.user.tenant_id;
const me = (req) => ({ id: req.user.id, role: 'student', name: req.user.name });
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, branch: u.branch, year: u.year, cgpa: u.cgpa, backlogs: u.backlogs, target: u.target_role, github: u.github, leetcode: u.leetcode, consent: J(u.consent, {}), flags: J(u.flags, {}) });

r.get('/profile', (req) => {
  const u = req.user;
  const prof = skills.profile(T(req), u.id);
  const st = skills.states(T(req), u.id);
  const rd = skills.readiness(u.target_role, st);
  const counts = Object.fromEntries(skills.STATES.map((s) => [s, prof.filter((p) => p.state === s).length]));
  const learning = all('SELECT * FROM learning_items WHERE tenant_id = ? AND user_id = ? ORDER BY status DESC, created_at', T(req), u.id).map((l) => ({ ...l, detail: J(l.detail, {}) }));
  const tenant = get('SELECT name, city FROM tenants WHERE id = ?', T(req));
  return { user: publicUser(u), tenant, skills: prof, counts, readiness: rd, learning, latestReport: mock.latestReport(T(req), u.id), mockHistory: mock.history(T(req), u.id), roles: ROLES.map(({ id, name }) => ({ id, name })) };
});

r.post('/target', (req) => {
  if (!ROLE_MAP[req.body.roleId]) throw bad('Unknown role');
  run('UPDATE users SET target_role = ? WHERE id = ? AND tenant_id = ?', req.body.roleId, req.user.id, T(req));
  audit.append(T(req), me(req), 'profile.target', req.user.id, { role: req.body.roleId });
  return { ok: true };
});

r.post('/github', async (req) => {
  if (req.body.consent !== true) throw bad('Please confirm consent for read-only access to your public repositories.');
  const c = J(req.user.consent, {});
  run('UPDATE users SET consent = ? WHERE id = ? AND tenant_id = ?', S({ ...c, github: true, githubAt: now() }), req.user.id, T(req));
  const out = await ev.ingestGithub(T(req), req.user.id, req.body.username);
  audit.append(T(req), me(req), 'evidence.github.sync', req.user.id, { username: out.username, repos: out.analysed.length, skills: out.skills });
  return out;
});
r.delete('/github', (req) => {
  const removed = ev.revokeGithub(T(req), req.user.id);
  const c = J(req.user.consent, {});
  run('UPDATE users SET consent = ? WHERE id = ? AND tenant_id = ?', S({ ...c, github: false, githubRevokedAt: now() }), req.user.id, T(req));
  audit.append(T(req), me(req), 'consent.github.revoke', req.user.id, { evidenceRemoved: removed });
  return { removed };
});
r.post('/leetcode', async (req) => {
  const out = await ev.ingestLeetcode(T(req), req.user.id, req.body.username);
  audit.append(T(req), me(req), 'evidence.leetcode.sync', req.user.id, { solved: out.solved });
  return out;
});
r.post('/evidence', (req) => {
  const { kind, skill_id, source, url, level } = req.body;
  if (!['certificate', 'lab', 'competition', 'claim'].includes(kind)) throw bad('Unsupported evidence type');
  if (!SKILL_MAP[skill_id]) throw bad('Choose a skill');
  if (kind !== 'claim' && !String(source || '').trim()) throw bad('Describe the evidence (e.g. certificate name and issuer)');
  if (url && !/^https:\/\//.test(url)) throw bad('Links must start with https://');
  const row = skills.addEvidence(T(req), req.user.id, { kind, skill_id, source: kind === 'claim' ? 'Self-declared on profile' : String(source).slice(0, 160), url: url || null, level: Math.min(5, Math.max(1, Number(level) || 2)) });
  skills.recompute(T(req), req.user.id);
  audit.append(T(req), me(req), `evidence.add.${kind}`, row.id, { skill: skill_id });
  return { ok: true };
});
r.post('/consent', (req) => {
  const allowed = ['recruiterVisible', 'analytics', 'notices', 'leetcode'];
  const c = J(req.user.consent, {});
  for (const k of allowed) if (k in req.body) c[k] = !!req.body[k];
  c.updatedAt = now();
  run('UPDATE users SET consent = ? WHERE id = ? AND tenant_id = ?', S(c), req.user.id, T(req));
  audit.append(T(req), me(req), 'consent.update', req.user.id, Object.fromEntries(allowed.map((k) => [k, c[k]])));
  skills.recompute(T(req), req.user.id);
  return { consent: c };
});
r.get('/export', (req) => {
  const t = T(req), u = req.user.id;
  audit.append(t, me(req), 'privacy.export', u, {});
  return {
    exportedAt: now(), user: publicUser(req.user), evidence: all('SELECT * FROM evidence WHERE tenant_id = ? AND user_id = ?', t, u), skillStates: all('SELECT * FROM skill_state WHERE tenant_id = ? AND user_id = ?', t, u),
    mockDrives: all('SELECT id, role_id, total, report, created_at FROM mock_attempts WHERE tenant_id = ? AND user_id = ?', t, u), applications: all('SELECT * FROM applications WHERE tenant_id = ? AND user_id = ?', t, u),
    decisions: all('SELECT * FROM decisions WHERE tenant_id = ? AND user_id = ?', t, u), accessLog: all('SELECT * FROM access_log WHERE tenant_id = ? AND student_id = ?', t, u),
  };
});
r.get('/access-log', (req) => all('SELECT actor, actor_role, purpose, ts FROM access_log WHERE tenant_id = ? AND student_id = ? ORDER BY id DESC LIMIT 50', T(req), req.user.id));
r.get('/graph', (req) => graph.studentGraph(T(req), req.user.id));

/* ---------- Prove-it ---------- */
r.post('/proveit', (req) => pv.createChallenge(T(req), req.user, req.body.skill));
r.post('/proveit/:id', (req) => pv.submit(T(req), req.user, req.params.id, req.body || {}));

/* ---------- Mock drive ---------- */
r.get('/mock', (req) => mock.history(T(req), req.user.id));
r.post('/mock', (req) => mock.start(T(req), req.user.id, req.body.roleId || req.user.target_role));
r.get('/mock/:id', (req) => mock.publicAttempt(T(req), req.user.id, req.params.id));
r.post('/mock/:id/aptitude', (req) => mock.submitAptitude(T(req), req.user.id, req.params.id, req.body.answers));
r.post('/mock/:id/machine', (req) => mock.submitMachine(T(req), req.user.id, req.params.id, req.body.codes));
r.post('/mock/:id/interview', (req) => mock.submitInterview(T(req), req.user.id, req.params.id, req.body.responses));
r.post('/run', async (req) => {
  const p = PROBLEM_MAP[req.body.problemId] || mock.customProblems(T(req)).find((x) => x.id === req.body.problemId);
  if (!p) throw notFound('Problem not found');
  const lim = rateLimit(`run:${req.user.id}`, 30, 60000);
  if (!lim.ok) throw bad(`Too many runs — wait ${lim.retryInSec}s`);
  const out = await runSandboxed(req.body.code || '', p.fn, p.tests.filter((t) => !t.hidden).map((t) => ({ args: t.args, expected: t.expected })));
  return out;
});

/* ---------- learning + skill checks ---------- */
r.get('/learning', (req) => all('SELECT * FROM learning_items WHERE tenant_id = ? AND user_id = ? ORDER BY status DESC, created_at', T(req), req.user.id).map((l) => ({ ...l, detail: J(l.detail, {}) })));
r.post('/learning/rebuild', (req) => ({ items: mock.buildLearningPath(T(req), req.user.id, req.user.target_role, mock.latestReport(T(req), req.user.id)).length }));
r.post('/learning/:id/done', (req) => {
  const it = get('SELECT * FROM learning_items WHERE id = ? AND tenant_id = ? AND user_id = ?', req.params.id, T(req), req.user.id);
  if (!it) throw notFound();
  if (it.kind === 'check') throw bad('Finish this by passing the skill check.');
  run("UPDATE learning_items SET status = 'done', done_at = ? WHERE id = ?", now(), it.id);
  return { ok: true };
});
r.get('/skillcheck/:skill', (req) => mock.skillCheckPaper(req.params.skill));
r.post('/skillcheck/:skill', (req) => mock.gradeSkillCheck(T(req), req.user.id, req.params.skill, req.body.answers || {}));

/* ---------- drives & eligibility ---------- */
r.get('/drives', (req) => {
  const drives = all("SELECT * FROM drives WHERE tenant_id = ? AND status = 'scheduled' ORDER BY date", T(req));
  return drives.map((d) => {
    const dec = elig.decide(T(req), d, req.user);
    const app = get('SELECT status FROM applications WHERE tenant_id = ? AND drive_id = ? AND user_id = ?', T(req), d.id, req.user.id);
    const appeal = get("SELECT status, note FROM approvals WHERE tenant_id = ? AND kind = 'appeal' AND payload LIKE ? ORDER BY created_at DESC LIMIT 1", T(req), `%"driveId":"${d.id}","userId":"${req.user.id}"%`);
    return { id: d.id, company: d.company, title: d.title, role: d.role_id, ctc: d.ctc, date: d.date, slot: d.slot, venue: d.venue, rounds: J(d.rounds, []), decision: { eligible: dec.eligible, results: dec.results, ruleVersion: dec.ruleVersion, inputsHash: dec.inputsHash, override: dec.override }, application: app?.status || null, appeal };
  });
});
r.post('/drives/:id/apply', (req) => {
  const d = get("SELECT * FROM drives WHERE id = ? AND tenant_id = ? AND status = 'scheduled'", req.params.id, T(req));
  if (!d) throw notFound('Drive not found');
  const dec = elig.decide(T(req), d, req.user);
  if (!dec.eligible) throw bad('You are not eligible for this drive. You can appeal the decision.', { results: dec.results });
  run("INSERT OR IGNORE INTO applications (id, tenant_id, drive_id, user_id, status, reasons, created_at, updated_at) VALUES (?,?,?,?, 'applied', '[]', ?, ?)", uid('app_'), T(req), d.id, req.user.id, now(), now());
  audit.append(T(req), me(req), 'drive.apply', d.id, { company: d.company, ruleVersion: dec.ruleVersion, inputsHash: dec.inputsHash });
  return { ok: true };
});
r.post('/drives/:id/appeal', (req) => {
  const d = get('SELECT * FROM drives WHERE id = ? AND tenant_id = ?', req.params.id, T(req));
  if (!d) throw notFound('Drive not found');
  const reason = String(req.body.reason || '').trim();
  if (reason.length < 15) throw bad('Explain your appeal in at least a sentence.');
  const dec = elig.decide(T(req), d, req.user);
  const failed = dec.results.filter((x) => !x.pass).map((x) => x.explain);
  const a = propose(T(req), { kind: 'appeal', title: `Eligibility appeal: ${req.user.name} · ${d.company}`, agent: 'student', payload: { driveId: d.id, userId: req.user.id, company: d.company }, explanation: { summary: `Failed: ${failed.join('; ')}. Student says: "${reason.slice(0, 600)}"`, rule: `Rule v${dec.ruleVersion} · inputs ${dec.inputsHash.slice(0, 12)}`, confidence: null } });
  return { ok: true, id: a.id };
});

/* ---------- best-fit target companies + per-company gap ---------- */
r.get('/companies', (req) => targetCompanies(T(req), req.user));

/* ---------- verifiable credentials (Open Badges 3.0 / W3C VC 2.0) ---------- */
r.get('/credentials', (req) => vc.listFor(T(req), req.user.id));
r.post('/credentials', (req) => {
  const cred = vc.issue(T(req), req.user.id, req.body.skill);
  audit.append(T(req), me(req), 'credential.issue', req.body.skill, { id: cred.id });
  return cred;
});
r.get('/credentials/:id', (req) => vc.getCredential(T(req), req.user.id, req.params.id) || (() => { throw notFound('Credential not found'); })());

/* ---------- DPDP: right to erasure ---------- */
r.post('/erase', (req) => {
  if (req.body.confirm !== 'ERASE') throw bad('Type ERASE to confirm.');
  const t = T(req), u = req.user.id;
  const counts = {};
  for (const table of ['evidence', 'skill_state', 'mock_attempts', 'learning_items', 'applications', 'proveit', 'credentials', 'recruiter_feedback']) {
    counts[table] = run(`DELETE FROM ${table} WHERE tenant_id = ? AND ${table === 'recruiter_feedback' ? 'student_id' : 'user_id'} = ?`, t, u).changes;
  }
  run("UPDATE users SET name = 'Erased student', email = NULL, github = NULL, leetcode = NULL, password_hash = NULL, consent = '{}', flags = '{\"erased\":true}' WHERE id = ? AND tenant_id = ?", u, t);
  // the audit chain is append-only and keeps the fact of erasure (legal record), never the erased content
  audit.append(t, { id: u, role: 'student' }, 'privacy.erase', u, { counts });
  res_clear(req);
  return { erased: true, counts };
});
const res_clear = (req) => { req.res?.setHeader('Set-Cookie', 'sc_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'); };

/* ---------- one-click resume (from evidence, never a PDF upload) ---------- */
r.get('/resume', (req) => {
  const prof = skills.profile(T(req), req.user.id);
  const strong = prof.filter((p) => ['verified', 'evidence_linked'].includes(p.state));
  const repos = [...new Map(prof.flatMap((p) => p.evidence.filter((e) => e.kind === 'repo' && e.url && !e.ref?.endsWith('/*')).map((e) => [e.ref, { name: e.ref.split('/')[1], url: e.url, desc: e.detail?.description, skills: prof.filter((q) => q.evidence.some((x) => x.ref === e.ref)).map((q) => q.name), stars: e.detail?.stars }]))).values()].slice(0, 4);
  const certs = prof.flatMap((p) => p.evidence.filter((e) => e.kind === 'certificate').map((e) => e.source));
  const lc = prof.find((p) => p.skill === 'dsa')?.evidence.find((e) => e.kind === 'leetcode');
  const rep = mock.latestReport(T(req), req.user.id);
  const tenant = get('SELECT name, city FROM tenants WHERE id = ?', T(req));
  audit.append(T(req), me(req), 'resume.generate', req.user.id, { skills: strong.length });
  return { user: publicUser(req.user), tenant, target: ROLE_MAP[req.user.target_role]?.name, verified: strong.filter((p) => p.state === 'verified').map((p) => ({ name: p.name, level: p.level, reason: p.reason })), linked: strong.filter((p) => p.state === 'evidence_linked').map((p) => ({ name: p.name, level: p.level })), repos, certs: [...new Set(certs)], leetcode: lc?.detail || null, mock: rep ? { overall: rep.overall, role: rep.roleName, rounds: rep.rounds.map((x) => ({ label: x.label, score: x.score, max: x.max })) } : null, generatedAt: now() };
});

export default r;
