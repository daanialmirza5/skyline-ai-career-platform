// Recruiter API — officer-approved access only; sees VERIFIED evidence of consenting students, never raw scores.
import { router } from './api.js';
import { get, J } from '../db.js';
import { bad, notFound } from '../util.js';
import * as graph from '../graph.js';
import * as skills from '../skills.js';
import * as audit from '../audit.js';
import { propose } from '../approvals.js';
import { SKILL_MAP, ROLES, ROLE_MAP } from '../../public/js/data.js';

const r = router();
const T = (req) => req.user.tenant_id;

r.post('/search', async (req) => {
  const sk = (Array.isArray(req.body.skills) ? req.body.skills : []).filter((s) => SKILL_MAP[s]).slice(0, 8);
  if (!sk.length) throw bad('Choose at least one skill');
  const minState = ['verified', 'evidence_linked'].includes(req.body.minState) ? req.body.minState : 'verified';
  const out = await graph.searchTalent(T(req), sk, { minState, limit: 30 });
  audit.append(T(req), { id: req.user.id, role: 'recruiter', name: req.user.name }, 'recruiter.search', req.user.org, { skills: sk, minState, results: out.rows.length, engine: out.engine });
  return {
    engine: out.engine,
    results: out.rows.map((x) => ({
      id: x.id, name: x.name, branch: x.branch, cgpa: x.cgpa, matched: x.matched.length, of: sk.length,
      reasons: x.matched.map((m) => `${SKILL_MAP[m.skill]?.name}: ${m.state.replace('_', '-')} · level ${Math.round(m.level * 10) / 10} · confidence ${Math.round((m.confidence || 0) * 100)}%`),
      proofs: (x.proofs || []).slice(0, 4).map((p) => `${SKILL_MAP[p.skill]?.name} ← ${p.source}`),
    })),
  };
});
r.get('/candidate/:id', (req) => {
  const u = get("SELECT * FROM users WHERE id = ? AND tenant_id = ? AND role = 'student'", req.params.id, T(req));
  if (!u || J(u.consent, {}).recruiterVisible === false) throw notFound('Candidate not available');
  audit.logAccess(T(req), u.id, { name: `${req.user.name} (${req.user.org})`, role: 'recruiter' }, 'Recruiter viewed verified profile');
  const prof = skills.profile(T(req), u.id).filter((p) => ['verified', 'evidence_linked'].includes(p.state));
  return { id: u.id, name: u.name, branch: u.branch, cgpa: u.cgpa, target: ROLE_MAP[u.target_role]?.name, skills: prof.map((p) => ({ name: p.name, state: p.state, label: p.label, level: p.level, confidence: p.confidence, reason: p.reason, evidence: p.evidence.filter((e) => e.kind !== 'claim').map((e) => ({ kind: e.kindLabel, source: e.source, at: e.observed_at?.slice(0, 10), url: e.url })) })) };
});
r.post('/candidate/:id/request', (req) => {
  const u = get("SELECT id, name FROM users WHERE id = ? AND tenant_id = ? AND role = 'student'", req.params.id, T(req));
  if (!u) throw notFound('Candidate not available');
  const role = ROLE_MAP[req.body.roleId];
  return propose(T(req), { kind: 'recruiter_request', title: `${req.user.org} requests an interview with ${u.name}`, agent: 'recruiter', payload: { studentId: u.id, org: req.user.org, roleName: role?.name }, explanation: { summary: `${req.user.name} (${req.user.org}) found ${u.name} via verified-skill search${role ? ` for ${role.name}` : ''}.`, factors: [String(req.body.note || '').slice(0, 300)].filter(Boolean) } });
});
r.get('/meta', () => ({ skills: Object.values(SKILL_MAP).map((s) => ({ id: s.id, name: s.name, cat: s.cat })), roles: ROLES.map((x) => ({ id: x.id, name: x.name, reqs: x.reqs.map((q) => q.skill) })) }));

export default r;
