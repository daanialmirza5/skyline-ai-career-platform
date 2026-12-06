// Hierarchical roles: department head (branch-scoped inside one college) and university admin (aggregates across
// the university's colleges — never student-level data).
import { router } from './api.js';
import { all, get, J } from '../db.js';
import { notFound, bad, pct, round, mean, uid } from '../util.js';
import * as skills from '../skills.js';
import * as audit from '../audit.js';
import { verify } from '../audit.js';
import { impactRatios } from '../fairness.js';
import { dashboardData, cohortReport, cohortCsv, mockAggregates } from './officer.js';
import { latestReport } from '../mockdrive.js';
import { ROLE_MAP, SKILL_MAP } from '../../public/js/data.js';

/* ================= Department head (HOD) ================= */
export const dept = router();
const T = (req) => req.user.tenant_id;
const B = (req) => req.user.dept_branch;
const actor = (req) => ({ id: req.user.id, role: 'dept', name: req.user.name });

dept.get('/dashboard', (req) => dashboardData(T(req), B(req)));
dept.get('/students', (req) => all("SELECT * FROM users WHERE tenant_id = ? AND role = 'student' AND branch = ? ORDER BY name", T(req), B(req)).map((u) => {
  const st = skills.states(T(req), u.id);
  return { id: u.id, name: u.name, branch: u.branch, cgpa: u.cgpa, backlogs: u.backlogs, target: u.target_role, readiness: skills.readiness(u.target_role, st).pct, verified: Object.values(st).filter((s) => s.state === 'verified').length, flags: J(u.flags, {}) };
}));
dept.get('/students/:id', (req) => {
  const u = get("SELECT * FROM users WHERE id = ? AND tenant_id = ? AND role = 'student' AND branch = ?", req.params.id, T(req), B(req));
  if (!u) throw notFound('Student not found in your department');
  audit.logAccess(T(req), u.id, req.user, `HOD review (${B(req)} department)`);
  const st = skills.states(T(req), u.id);
  return { id: u.id, name: u.name, branch: u.branch, cgpa: u.cgpa, backlogs: u.backlogs, target: u.target_role, flags: J(u.flags, {}), skills: skills.profile(T(req), u.id), readiness: skills.readiness(u.target_role, st), report: latestReport(T(req), u.id), feedback: [] };
});
dept.post('/students/:id/attest', (req) => {
  const u = get("SELECT id FROM users WHERE id = ? AND tenant_id = ? AND role = 'student' AND branch = ?", req.params.id, T(req), B(req));
  if (!u) throw notFound('Student not found in your department');
  if (!SKILL_MAP[req.body.skill]) throw bad('Choose a skill');
  const note = String(req.body.note || '').trim();
  if (note.length < 10) throw bad('Add a short note on what you observed.');
  skills.addEvidence(T(req), u.id, { skill_id: req.body.skill, kind: 'mentor', source: `HOD attestation · ${req.user.name}`, ref: uid('ma_'), score: 1, level: 3, detail: { note } });
  skills.recompute(T(req), u.id);
  audit.append(T(req), actor(req), 'evidence.mentor.attest', u.id, { skill: req.body.skill, note });
  return { ok: true };
});
dept.get('/reports/cohort', (req) => cohortReport(T(req), B(req)));
dept.get('/reports/cohort.csv', (req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${B(req)}-cohort-report.csv"`);
  res.send(cohortCsv(cohortReport(T(req), B(req))));
});

/* ================= University admin ================= */
export const university = router();
university.get('/overview', (req) => {
  const uni = get('SELECT * FROM universities WHERE id = ?', req.user.university_id);
  if (!uni) throw notFound('University not found');
  const colleges = all('SELECT * FROM tenants WHERE university_id = ? ORDER BY name', uni.id).map((t) => {
    const students = all("SELECT id, target_role FROM users WHERE tenant_id = ? AND role = 'student' AND year = 4", t.id);
    const st = all("SELECT user_id, skill_id, state FROM skill_state WHERE tenant_id = ?", t.id);
    const byUser = {};
    st.forEach((s) => ((byUser[s.user_id] ||= {})[s.skill_id] = s));
    let pairs = 0, ver = 0;
    students.forEach((s) => ROLE_MAP[s.target_role]?.reqs.forEach((q) => { pairs++; if (byUser[s.id]?.[q.skill]?.state === 'verified') ver++; }));
    const alumni = all('SELECT placed, higher_studies, ctc FROM alumni WHERE tenant_id = ?', t.id);
    const placed = alumni.filter((a) => a.placed);
    const drives = all("SELECT id FROM drives WHERE tenant_id = ?", t.id);
    let flags = 0;
    drives.forEach((d) => {
      const apps = all('SELECT a.status, u.gender, u.category, u.branch FROM applications a JOIN users u ON u.id = a.user_id WHERE a.tenant_id = ? AND a.drive_id = ? AND a.status != ?', t.id, d.id, 'applied');
      if (apps.length) flags += impactRatios(apps.map((a) => ({ ...a, selected: ['shortlisted', 'selected'].includes(a.status) }))).flags.length;
    });
    const chain = verify(t.id);
    const m = mockAggregates(t.id);
    return {
      id: t.id, name: t.name, city: t.city, code: t.code, students: students.length,
      placementRate: pct(placed.length, alumni.filter((a) => !a.higher_studies).length), medianCtc: placed.length ? placed.map((a) => a.ctc).sort((a, b) => a - b)[Math.floor(placed.length / 2)] : null,
      verifiedCoverage: pct(ver, pairs), mockAvg: m.overallAvg, mockAttempts: m.attempts,
      upcomingDrives: get("SELECT COUNT(*) AS n FROM drives WHERE tenant_id = ? AND status = 'scheduled'", t.id).n,
      pendingApprovals: get("SELECT COUNT(*) AS n FROM approvals WHERE tenant_id = ? AND status = 'pending'", t.id).n,
      mentoring: all("SELECT flags FROM users WHERE tenant_id = ? AND role = 'student'", t.id).filter((u) => J(u.flags, {}).atRisk).length,
      fairnessFlags: flags, auditIntact: chain.ok, auditEntries: chain.count,
    };
  });
  const tot = (k) => colleges.reduce((s, c) => s + (c[k] || 0), 0);
  return {
    university: uni, colleges,
    totals: { colleges: colleges.length, students: tot('students'), upcomingDrives: tot('upcomingDrives'), pendingApprovals: tot('pendingApprovals'), fairnessFlags: tot('fairnessFlags'),
      placementRate: round(mean(colleges.map((c) => c.placementRate)), 1), verifiedCoverage: round(mean(colleges.map((c) => c.verifiedCoverage)), 1) },
    note: 'Aggregates only. Student-level data never leaves each college tenant.',
  };
});
