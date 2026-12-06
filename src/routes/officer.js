// T&P officer API. All reads and writes are scoped to the officer's own college (req.user.tenant_id).
import { router } from './api.js';
import { all, get, run, insert, J, S } from '../db.js';
import { bad, notFound, now, uid, pct, round, mean, daysBetween } from '../util.js';
import * as skills from '../skills.js';
import * as agents from '../agents.js';
import * as approvals from '../approvals.js';
import * as elig from '../eligibility.js';
import * as audit from '../audit.js';
import * as outbox from '../outbox.js';
import * as graph from '../graph.js';
import { impactRatios } from '../fairness.js';
import { latestReport } from '../mockdrive.js';
import { TOPIC_LABEL } from '../aptitude.js';
import { PROBLEMS, validateProblem, runSandboxed } from '../coding.js';
import { ROLE_MAP, ROLES, SKILL_MAP, SKILLS } from '../../public/js/data.js';

const r = router();
const T = (req) => req.user.tenant_id;
const actor = (req) => ({ id: req.user.id, role: 'officer', name: req.user.name });
const KEY_SKILLS = ['dsa', 'sql', 'python', 'java', 'js', 'apis', 'git', 'ml', 'docker', 'cloud', 'llm', 'systemdesign'];
const BRANCHES = ['CSE', 'IT', 'AIML', 'ENTC', 'MECH'];

function cohort(t, branch = null) { return all(`SELECT * FROM users WHERE tenant_id = ? AND role = 'student' AND year = 4 ${branch ? 'AND branch = ?' : ''}`, t, ...(branch ? [branch] : [])); }

/** Mock-drive aggregates: average per round, top weak topics, attempts. */
export function mockAggregates(t, branch = null) {
  const reps = all(`SELECT m.report FROM mock_attempts m JOIN users u ON u.id = m.user_id WHERE m.tenant_id = ? AND m.stage = 'done' ${branch ? 'AND u.branch = ?' : ''}`, t, ...(branch ? [branch] : [])).map((r) => J(r.report)).filter(Boolean);
  const rounds = ['aptitude', 'machine', 'interview'].map((id, i) => {
    const vals = reps.map((r) => r.rounds?.[i]).filter(Boolean);
    return { id, label: vals[0]?.label || id, avg: vals.length ? round(mean(vals.map((v) => v.score)), 1) : null, max: vals[0]?.max || [30, 20, 10][i] };
  });
  const weak = {};
  reps.forEach((r) => (r.weakTopics || []).forEach((w) => { const k = `${w.round} · ${w.label}`; weak[k] = (weak[k] || 0) + 1; }));
  return { attempts: reps.length, overallAvg: reps.length ? round(mean(reps.map((r) => r.overall)), 1) : null, rounds, topWeak: Object.entries(weak).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([topic, n]) => ({ topic, n, pct: pct(n, reps.length) })) };
}

r.get('/dashboard', (req) => dashboardData(T(req)));
export function dashboardData(t, branch = null) {
  const students = cohort(t, branch);
  const st = all('SELECT user_id, skill_id, state, verified_at FROM skill_state WHERE tenant_id = ?', t);
  const byUser = {};
  st.forEach((s) => ((byUser[s.user_id] ||= {})[s.skill_id] = s));
  const alumni = all('SELECT * FROM alumni WHERE tenant_id = ?', t);
  const placementRate = pct(alumni.filter((a) => a.placed).length, alumni.filter((a) => !a.higher_studies).length);
  // verified skill coverage: share of (student × target-role requirement) pairs that are verified
  let pairs = 0, verifiedPairs = 0, closed30 = 0;
  const readinessList = students.map((s) => {
    const role = ROLE_MAP[s.target_role];
    role?.reqs.forEach((q) => { pairs++; const x = byUser[s.id]?.[q.skill]; if (x?.state === 'verified') { verifiedPairs++; if (x.verified_at && daysBetween(x.verified_at) <= 30) closed30++; } });
    return { id: s.id, name: s.name, branch: s.branch, target: s.target_role, readiness: skills.readiness(s.target_role, byUser[s.id] || {}).pct, flags: J(s.flags, {}) };
  });
  const unverifiedPairs = pairs - verifiedPairs;
  const drivesDone = all("SELECT id FROM drives WHERE tenant_id = ? AND status = 'completed'", t).map((d) => d.id);
  const apps = drivesDone.length ? all(`SELECT status, created_at FROM applications WHERE tenant_id = ? AND drive_id IN (${drivesDone.map(() => '?').join(',')})`, t, ...drivesDone) : [];
  const shortlisted = apps.filter((a) => ['shortlisted', 'selected'].includes(a.status)).length;
  const offers = apps.filter((a) => a.status === 'selected').length;
  const invites = all("SELECT status, reply FROM outbox WHERE tenant_id = ? AND kind = 'bulk_invite'", t);
  const interested = invites.filter((i) => J(i.reply)?.intent === 'interested').length;
  const searches = get("SELECT COUNT(*) AS n FROM audit WHERE tenant_id = ? AND action = 'recruiter.search' AND ts >= ?", t, new Date(Date.now() - 30 * 86400000).toISOString()).n;
  const shortlistDecisions = all("SELECT created_at, decided_at FROM approvals WHERE tenant_id = ? AND kind = 'shortlist' AND status = 'approved'", t);
  const tts = shortlistDecisions.length ? round(mean(shortlistDecisions.map((a) => daysBetween(a.created_at, a.decided_at))) * 24, 1) : null;

  const branchList = branch ? [branch] : BRANCHES;
  const matrix = KEY_SKILLS.map((sk) => ({
    skill: sk, name: SKILL_MAP[sk].name,
    branches: Object.fromEntries(branchList.map((b) => {
      const inB = students.filter((s) => s.branch === b);
      const v = inB.filter((s) => byUser[s.id]?.[sk]?.state === 'verified').length;
      const strong = inB.filter((s) => ['verified', 'evidence_linked'].includes(byUser[s.id]?.[sk]?.state)).length;
      return [b, { n: inB.length, verified: pct(v, inB.length), weak: round(100 - pct(strong, inB.length), 1) }];
    })),
  }));
  const snaps = all("SELECT week, branch, weak FROM snapshots WHERE tenant_id = ? AND skill_id = 'sql' ORDER BY week", t);
  const tenant = get('SELECT * FROM tenants WHERE id = ?', t);
  return {
    tenant: { name: tenant.name, city: tenant.city, code: tenant.code },
    kpis: {
      placementRate: { value: placementRate, label: 'Placement rate', sub: `Batch 2026 · ${alumni.filter((a) => a.placed).length} placed` },
      verifiedCoverage: { value: pct(verifiedPairs, pairs), label: 'Verified skill coverage', sub: `${verifiedPairs} of ${pairs} role requirements proven` },
      gapClosure: { value: pct(closed30, unverifiedPairs + closed30), label: 'Skill-gap closure (30 days)', sub: `${closed30} gaps closed with proof` },
      shortlistToOffer: { value: pct(offers, shortlisted), label: 'Shortlist-to-offer', sub: `${offers} offers from ${shortlisted} shortlisted` },
      timeToShortlist: { value: tts, label: 'Time-to-shortlist', sub: tts == null ? 'Run an AI shortlist to measure' : 'hours, proposal → approval', unit: 'h' },
      recruiterEngagement: { value: Math.round(60 * (invites.length ? interested / invites.length : 0) + 40 * Math.min(1, searches / 20)), label: 'Recruiter engagement', sub: `${interested}/${invites.length} interested · ${searches} talent searches` },
    },
    cohort: students.length, matrix, branches: branchList, scope: branch ? `${branch} department` : 'Whole college',
    sqlTrend: branchList.map((b) => ({ branch: b, points: snaps.filter((s) => s.branch === b).map((s) => ({ week: s.week, weak: s.weak })) })),
    needHelp: readinessList.sort((a, b) => a.readiness - b.readiness || (b.flags.atRisk ? 1 : 0) - (a.flags.atRisk ? 1 : 0)).slice(0, 8),
    mock: mockAggregates(t, branch),
    pending: branch ? 0 : get("SELECT COUNT(*) AS n FROM approvals WHERE tenant_id = ? AND status = 'pending'", t).n,
    recent: branch ? [] : audit.list(t, { limit: 8 }),
  };
}

/* ---------- cohort report (Excel/CSV + printable) ---------- */
export function cohortReport(t, branch = null) {
  const students = cohort(t, branch);
  const rows = students.map((s) => {
    const st = skills.states(t, s.id);
    const rep = latestReport(t, s.id);
    const flags = J(s.flags, {});
    return {
      name: s.name, branch: s.branch, cgpa: s.cgpa, backlogs: s.backlogs, target: ROLE_MAP[s.target_role]?.name || '',
      readiness: skills.readiness(s.target_role, st).pct, verified: Object.values(st).filter((x) => x.state === 'verified').length,
      mock: rep?.overall ?? flags.mockScore ?? null, aptitude: rep?.rounds?.[0]?.score ?? null, machine: rep?.rounds?.[1]?.score ?? null, interview: rep?.rounds?.[2]?.score ?? null,
      weak: (rep?.weakSkills || []).map((k) => SKILL_MAP[k]?.name || k).join('; '), mentor: flags.atRisk ? (flags.mentor || 'yes') : '',
    };
  });
  return { generatedAt: now(), scope: branch ? `${branch} department` : 'Whole college', count: rows.length, mock: mockAggregates(t, branch), needHelp: [...rows].sort((a, b) => a.readiness - b.readiness).slice(0, 15), rows };
}
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
export function cohortCsv(rep) {
  const head = ['Student', 'Branch', 'CGPA', 'Backlogs', 'Target role', 'Readiness %', 'Verified skills', 'Mock %', 'Aptitude /30', 'Machine /20', 'Interview /10', 'Weak skills', 'Mentor'];
  return '﻿' + [head, ...rep.rows.map((r) => [r.name, r.branch, r.cgpa, r.backlogs, r.target, r.readiness, r.verified, r.mock, r.aptitude, r.machine, r.interview, r.weak, r.mentor])].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
r.get('/reports/cohort', (req) => { audit.append(T(req), actor(req), 'report.cohort', 'json', {}); return cohortReport(T(req)); });
r.get('/reports/cohort.csv', (req, res) => {
  audit.append(T(req), actor(req), 'report.cohort', 'csv', {});
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="cohort-report-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(cohortCsv(cohortReport(T(req))));
});

/* ---------- students ---------- */
r.get('/students', (req) => {
  const q = String(req.query.q || '').toLowerCase();
  const rows = all("SELECT * FROM users WHERE tenant_id = ? AND role = 'student' ORDER BY name", T(req)).filter((u) => !q || u.name.toLowerCase().includes(q) || u.branch.toLowerCase() === q);
  return rows.slice(0, 200).map((u) => { const st = skills.states(T(req), u.id); return { id: u.id, name: u.name, branch: u.branch, cgpa: u.cgpa, backlogs: u.backlogs, target: u.target_role, readiness: skills.readiness(u.target_role, st).pct, verified: Object.values(st).filter((s) => s.state === 'verified').length, flags: J(u.flags, {}) }; });
});
r.get('/students/:id', (req) => {
  const u = get("SELECT * FROM users WHERE id = ? AND tenant_id = ? AND role = 'student'", req.params.id, T(req));
  if (!u) throw notFound('Student not found');
  audit.logAccess(T(req), u.id, req.user, 'T&P review of student profile');
  const st = skills.states(T(req), u.id);
  const feedback = all('SELECT f.decision, f.note, f.created_at, r.name AS recruiter, r.org FROM recruiter_feedback f JOIN users r ON r.id = f.recruiter_id WHERE f.tenant_id = ? AND f.student_id = ? ORDER BY f.created_at DESC', T(req), u.id);
  return { id: u.id, name: u.name, branch: u.branch, cgpa: u.cgpa, backlogs: u.backlogs, target: u.target_role, flags: J(u.flags, {}), skills: skills.profile(T(req), u.id), readiness: skills.readiness(u.target_role, st), report: latestReport(T(req), u.id), feedback };
});
r.post('/students/:id/attest', (req) => {
  const u = get("SELECT id, name FROM users WHERE id = ? AND tenant_id = ? AND role = 'student'", req.params.id, T(req));
  if (!u) throw notFound('Student not found');
  if (!SKILL_MAP[req.body.skill]) throw bad('Choose a skill');
  const note = String(req.body.note || '').trim();
  if (note.length < 10) throw bad('Add a short note on what you observed (lab work, project review, viva).');
  skills.addEvidence(T(req), u.id, { skill_id: req.body.skill, kind: 'mentor', source: `Mentor attestation · ${req.user.name}`, ref: uid('ma_'), score: 1, level: Math.min(5, Math.max(2, Number(req.body.level) || 3)), detail: { note } });
  skills.recompute(T(req), u.id);
  audit.append(T(req), actor(req), 'evidence.mentor.attest', u.id, { skill: req.body.skill, note });
  return { ok: true };
});

/* ---------- agents ---------- */
r.get('/agents/skillgap', (req) => agents.profileIndustry(T(req)));
r.post('/agents/skillgap/propose', (req) => {
  const rep = agents.profileIndustry(T(req));
  const a = rep.alerts.find((x) => x.skill === req.body.skill);
  if (!a) throw bad('No active alert for that skill');
  const out = approvals.propose(T(req), { kind: 'training', title: `Schedule ${a.name} bootcamp for final-year batch`, agent: 'industry-skill-gap-profiler', payload: { skill: a.skill }, explanation: { summary: a.message, factors: [`Demand in last 90 days: ${a.demand}% of ${rep.jdsAnalysed} job posts`, `Trend: ${a.trend >= 0 ? '+' : ''}${a.trend} pts vs previous 90 days`, `Verified in batch: ${a.coverage}% (evidence-linked: ${a.linkedCoverage}%)`], recommendation: a.recommendation, confidence: a.confidence } });
  return out;
});
r.post('/jds', (req) => {
  const text = String(req.body.text || '').trim();
  if (text.length < 40) throw bad('Paste the full job description');
  const sk = agents.skillsInText(text);
  const title = String(req.body.title || text.split('\n')[0]).slice(0, 120);
  insert('jds', { id: uid('jd_'), tenant_id: T(req), company: String(req.body.company || 'Pasted JD').slice(0, 80), title, role_id: agents.guessRole(sk, title), skills: S(sk), text: text.slice(0, 8000), source: 'pasted by officer', posted_at: now() });
  audit.append(T(req), actor(req), 'jd.add', title, { skills: sk });
  return { skills: sk.map((k) => SKILL_MAP[k]?.name), role: ROLE_MAP[agents.guessRole(sk, title)]?.name };
});
r.get('/agents/predict', (req) => agents.predictPlacement(T(req), { refresh: req.query.refresh === '1' }));
r.post('/agents/predict/propose', (req) => {
  const ids = Array.isArray(req.body.studentIds) ? req.body.studentIds : [];
  const pred = agents.predictPlacement(T(req));
  const chosen = pred.atRisk.filter((p) => ids.includes(p.id));
  if (!chosen.length) throw bad('Select at least one student');
  return approvals.propose(T(req), { kind: 'at_risk', title: `Assign mentors to ${chosen.length} at-risk students`, agent: 'predictive-placement-agent', payload: { students: chosen.map((p) => ({ id: p.id, name: p.name, p: p.p })), mentor: req.body.mentor || null }, explanation: { summary: `Model forecasts batch placement at ${pred.forecast}%. These students have predicted placement probability below 50%.`, factors: chosen.slice(0, 6).map((p) => `${p.name}: ${Math.round(p.p * 100)}% — ${p.drivers.map((d) => d.feature).join(', ') || 'low readiness'}`), model: `Logistic regression trained on ${pred.model.trainedOn} alumni · holdout AUC ${pred.model.auc}`, confidence: pred.model.auc } });
});
r.post('/agents/drive-email', async (req) => {
  const text = String(req.body.text || '');
  if (text.trim().length < 60) throw bad('Paste the recruiter email');
  const { data, source } = await agents.parseDriveEmail(text);
  if (!data.dates?.length) throw bad('No dates found in the email', { extracted: data });
  const dup = agents.existingDrive(T(req), data.company, data.dates);
  if (dup) return { extracted: data, source, slot: { date: null, slot: null, tried: [{ date: dup.date, ok: false, why: `${dup.company} is already booked on this date — not proposing a duplicate drive` }] }, proposal: null, duplicate: dup };
  const slot = agents.proposeSlot(T(req), data.dates);
  if (!slot.date) return { extracted: data, source, slot, proposal: null };
  const payload = { ...data, date: slot.date, slot: slot.slot, source: 'email-agent' };
  const p = approvals.propose(T(req), { kind: 'drive', title: `Schedule ${data.company} drive on ${slot.date} (${slot.slot})`, agent: 'drive-scheduler-agent', payload, explanation: { summary: `Read the recruiter email (${source === 'claude' ? 'Claude' : 'rule-based parser'}) and picked the first clash-free slot.`, factors: [`Role: ${data.title || ROLE_MAP[data.roleId]?.name}${data.ctc ? ` · ${data.ctc} LPA` : ''}`, `Eligibility: ${[data.eligibility?.cgpa && `CGPA ≥ ${data.eligibility.cgpa}`, data.eligibility?.noBacklogs && 'no backlogs', data.eligibility?.branches?.length && data.eligibility.branches.join('/')].filter(Boolean).join(', ') || 'none stated'}`, ...slot.tried.map((x) => `${x.date}: ${x.ok ? '✓' : '✗'} ${x.why}`)], confidence: source === 'claude' ? 0.9 : 0.75 } });
  return { extracted: data, source, slot, proposal: p };
});

/* ---------- approvals ---------- */
r.get('/approvals', (req) => approvals.list(T(req), req.query.status));
r.post('/approvals/:id', (req) => approvals.decide(T(req), req.params.id, actor(req), !!req.body.approve, String(req.body.note || '').slice(0, 500)));

/* ---------- drives & rules ---------- */
r.get('/drives', (req) => {
  const drives = all('SELECT * FROM drives WHERE tenant_id = ? ORDER BY date', T(req));
  return drives.map((d) => {
    const c = Object.fromEntries(all('SELECT status, COUNT(*) AS n FROM applications WHERE tenant_id = ? AND drive_id = ? GROUP BY status', T(req), d.id).map((x) => [x.status, x.n]));
    const v = elig.version(T(req), d.rule_version_id);
    return { ...d, rounds: J(d.rounds, []), counts: c, ruleVersion: v?.version, rules: (v?.rules || []).map(elig.describe) };
  });
});
r.post('/drives', (req) => {
  const b = req.body;
  if (!b.company || !ROLE_MAP[b.roleId] || !/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) throw bad('Company, role and date are required');
  const clash = agents.proposeSlot(T(req), [b.date]);
  if (!clash.date) throw bad(`Clash: ${clash.tried[0]?.why}`);
  return approvals.decide(T(req), approvals.propose(T(req), { kind: 'drive', title: `Manual drive: ${b.company}`, agent: 'officer', payload: { company: b.company, roleId: b.roleId, title: ROLE_MAP[b.roleId].name, ctc: Number(b.ctc) || null, date: b.date, slot: clash.slot, rounds: b.rounds || [], eligibility: { cgpa: Number(b.cgpa) || null, noBacklogs: !!b.noBacklogs, branches: b.branches || [] }, source: 'officer' }, explanation: { summary: 'Created manually by the T&P officer.' } }).id, actor(req), true, 'Created manually');
});
r.get('/drives/:id', (req) => {
  const d = get('SELECT * FROM drives WHERE id = ? AND tenant_id = ?', req.params.id, T(req));
  if (!d) throw notFound('Drive not found');
  const apps = all(`SELECT a.*, u.name, u.branch, u.cgpa, u.gender, u.category FROM applications a JOIN users u ON u.id = a.user_id AND u.tenant_id = a.tenant_id WHERE a.tenant_id = ? AND a.drive_id = ? ORDER BY a.match DESC, u.name`, T(req), d.id).map((a) => ({ ...a, reasons: J(a.reasons, []) }));
  const fair = impactRatios(apps.filter((a) => a.status !== 'applied').map((a) => ({ ...a, selected: ['shortlisted', 'selected'].includes(a.status) })));
  return { ...d, rounds: J(d.rounds, []), applications: apps, versions: elig.versions(T(req), d.ruleset), currentVersion: elig.version(T(req), d.rule_version_id)?.version, fairness: apps.some((a) => a.status !== 'applied') ? fair : null, fields: elig.FIELDS };
});
r.put('/drives/:id/rules', (req) => {
  const d = get('SELECT * FROM drives WHERE id = ? AND tenant_id = ?', req.params.id, T(req));
  if (!d) throw notFound('Drive not found');
  const v = elig.saveVersion(T(req), d.ruleset, req.body.rules, actor(req));
  run('UPDATE drives SET rule_version_id = ? WHERE id = ?', v.id, d.id);
  return { version: v.version, rules: v.rules.map(elig.describe) };
});
r.post('/drives/:id/evaluate', (req) => {
  const d = get('SELECT * FROM drives WHERE id = ? AND tenant_id = ?', req.params.id, T(req));
  if (!d) throw notFound('Drive not found');
  const students = cohort(T(req));
  const out = students.map((s) => ({ s, dec: elig.decide(T(req), d, s) }));
  const failCounts = {};
  out.filter((o) => !o.dec.eligible).forEach((o) => o.dec.results.filter((x) => !x.pass).forEach((x) => { failCounts[x.text] = (failCounts[x.text] || 0) + 1; }));
  audit.append(T(req), actor(req), 'drive.evaluate', d.id, { eligible: out.filter((o) => o.dec.eligible).length, of: students.length });
  const sample = out.find((o) => !o.dec.eligible) || out[0];
  const decisionId = get('SELECT id FROM decisions WHERE tenant_id = ? AND drive_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1', T(req), d.id, sample.s.id)?.id;
  return { eligible: out.filter((o) => o.dec.eligible).length, total: students.length, topFailures: Object.entries(failCounts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([rule, n]) => ({ rule, n })), sampleDecision: decisionId ? elig.reproduce(T(req), decisionId) : null, eligibleList: out.filter((o) => o.dec.eligible).slice(0, 40).map((o) => ({ id: o.s.id, name: o.s.name, branch: o.s.branch, cgpa: o.s.cgpa })) };
});
r.post('/drives/:id/shortlist', (req) => {
  const d = get('SELECT * FROM drives WHERE id = ? AND tenant_id = ?', req.params.id, T(req));
  if (!d) throw notFound('Drive not found');
  const cands = agents.shortlistCandidates(T(req), d, { threshold: Number(req.body.threshold) || 10, share: Math.min(0.9, Math.max(0.1, Number(req.body.share) || 0.4)) });
  if (!cands.length) throw bad('No applications yet');
  const preview = impactRatios(cands.map((c) => ({ ...c, selected: c.propose })));
  const p = approvals.propose(T(req), { kind: 'shortlist', title: `Shortlist ${cands.filter((c) => c.propose).length}/${cands.length} for ${d.company}`, agent: 'shortlisting-agent', payload: { driveId: d.id, company: d.company, candidates: cands.map((c) => ({ appId: c.appId, userId: c.userId, name: c.name, match: c.match, reasons: c.reasons, selected: c.propose })) }, explanation: { summary: `Ranked ${cands.length} applicants by verified-skill match to ${ROLE_MAP[d.role_id]?.name}. No hidden scores: each candidate carries reason codes.`, factors: cands.slice(0, 5).map((c) => `${c.name} · ${c.match}% — ${c.reasons.slice(0, 2).join('; ')}`), fairnessPreview: preview.flags.length ? preview.flags.map((f) => `${f.dimLabel} ${f.group}: ratio ${f.ratio}`) : ['Four-fifths check passes on the proposed list'], confidence: 0.8 } });
  return { proposal: p, candidates: cands, fairness: preview };
});
r.post('/decisions/:id/reproduce', (req) => elig.reproduce(T(req), req.params.id));

/* ---------- mock drive setup: question-bank management ---------- */
const tenantCfg = (t) => J(get('SELECT config FROM tenants WHERE id = ?', t)?.config, {});
r.put('/mock-setup/topics', (req) => {
  const disabled = (Array.isArray(req.body.disabled) ? req.body.disabled : []).filter((x) => TOPIC_LABEL[x]);
  if (Object.keys(TOPIC_LABEL).length - disabled.length < 5) throw bad('Keep at least 5 aptitude topics enabled.');
  const cfg = tenantCfg(T(req)); cfg.disabledTopics = disabled;
  run('UPDATE tenants SET config = ? WHERE id = ?', S(cfg), T(req));
  audit.append(T(req), actor(req), 'mockbank.topics', 'aptitude', { disabled });
  return { disabled };
});
r.post('/mock-setup/aptitude', (req) => {
  const q = String(req.body.q || '').trim(), options = (req.body.options || []).map((o) => String(o).trim()).filter(Boolean);
  const answer = Number(req.body.answer);
  if (q.length < 10 || options.length !== 4 || new Set(options).size !== 4 || !(answer >= 0 && answer < 4)) throw bad('Write the question, 4 distinct options and mark the correct one.');
  const row = { id: uid('aq_'), tenant_id: T(req), topic: TOPIC_LABEL[req.body.topic] ? req.body.topic : 'custom', q, options: S(options), answer, explain: String(req.body.explain || '').slice(0, 300), status: 'active', created_by: req.user.name, created_at: now() };
  insert('aptitude_custom', row);
  audit.append(T(req), actor(req), 'mockbank.aptitude.add', row.id, { q: q.slice(0, 80) });
  return { id: row.id };
});
r.post('/mock-setup/aptitude/:id', (req) => {
  const n = run('UPDATE aptitude_custom SET status = ? WHERE id = ? AND tenant_id = ?', req.body.active ? 'active' : 'archived', req.params.id, T(req)).changes;
  if (!n) throw notFound();
  audit.append(T(req), actor(req), 'mockbank.aptitude.status', req.params.id, { active: !!req.body.active });
  return { ok: true };
});
r.post('/mock-setup/problems', async (req) => {
  let p;
  try { p = validateProblem(req.body); } catch (e) { throw bad(e.message); }
  // quality gate: the officer's reference solution must pass every test in the sandbox before the problem goes live
  const ref = String(req.body.reference || '');
  if (!ref.trim()) throw bad('Paste a reference solution — every test must pass before the problem is published.');
  const check = await runSandboxed(ref, 'solve', p.tests.map((t) => ({ args: t.args, expected: t.expected })));
  const failed = (check.results || []).filter((x) => !x.pass).length;
  if (check.error || failed || !(check.results || []).length) throw bad(`Reference solution failed ${check.error ? `(${check.error})` : `${failed} test(s)`} — fix the tests or the solution.`);
  const row = { id: uid('cp_'), tenant_id: T(req), title: p.title, level: p.level, pattern: p.pattern, statement: p.statement, tests: S({ signature: p.signature, cases: p.tests }), status: 'active', created_by: req.user.name, created_at: now() };
  insert('coding_custom', row);
  audit.append(T(req), actor(req), 'mockbank.problem.add', row.id, { title: p.title, tests: p.tests.length });
  return { id: row.id, tests: p.tests.length };
});
r.post('/mock-setup/problems/:id', (req) => {
  const n = run('UPDATE coding_custom SET status = ? WHERE id = ? AND tenant_id = ?', req.body.active ? 'active' : 'archived', req.params.id, T(req)).changes;
  if (!n) throw notFound();
  audit.append(T(req), actor(req), 'mockbank.problem.status', req.params.id, { active: !!req.body.active });
  return { ok: true };
});
r.get('/mock-setup', (req) => ({
  disabledTopics: tenantCfg(T(req)).disabledTopics || [],
  aptitudeCustom: all('SELECT * FROM aptitude_custom WHERE tenant_id = ? ORDER BY created_at DESC', T(req)).map((q) => ({ ...q, options: J(q.options, []) })),
  problemsCustom: all('SELECT id, title, level, pattern, status, tests, created_by, created_at FROM coding_custom WHERE tenant_id = ? ORDER BY created_at DESC', T(req)).map((c) => { const s = J(c.tests, {}); return { ...c, tests: (s.cases || []).length, hidden: (s.cases || []).filter((x) => x.hidden).length, signature: s.signature }; }),
  mock: mockAggregates(T(req)),
  aptitudeTopics: Object.entries(TOPIC_LABEL).map(([id, label]) => ({ id, label })), problems: PROBLEMS.map((p) => ({ id: p.id, title: p.title, level: p.level, pattern: p.pattern, tests: p.tests.length, hidden: p.tests.filter((t) => t.hidden).length })),
  interview: all('SELECT * FROM interview_bank WHERE tenant_id = ? ORDER BY status DESC, role_id', T(req)).map((q) => ({ ...q, key_points: J(q.key_points, []) })),
  reports: all("SELECT m.id, m.total, m.role_id, m.finished_at, u.name, u.branch FROM mock_attempts m JOIN users u ON u.id = m.user_id WHERE m.tenant_id = ? AND m.stage = 'done' ORDER BY m.finished_at DESC LIMIT 50", T(req)),
}));
r.post('/interview/generate', async (req) => {
  if (!ROLE_MAP[req.body.roleId]) throw bad('Choose a role');
  const { data, source } = await agents.generateInterviewQuestions(req.body.roleId, 3);
  data.forEach((q) => insert('interview_bank', { id: uid('iq_'), tenant_id: T(req), role_id: req.body.roleId, q: q.q, focus: q.focus, key_points: S(q.keyPoints), status: 'pending', source: source === 'claude' ? 'ai-draft' : 'template-draft', created_at: now() }));
  audit.append(T(req), { id: 'interview-generator', role: 'agent' }, 'interview.generate', req.body.roleId, { count: data.length, source });
  return { added: data.length, source };
});
r.post('/interview/:id', (req) => {
  const status = req.body.approve ? 'approved' : 'rejected';
  const changes = run('UPDATE interview_bank SET status = ? WHERE id = ? AND tenant_id = ?', status, req.params.id, T(req)).changes;
  if (!changes) throw notFound();
  audit.append(T(req), actor(req), `interview.${status}`, req.params.id, {});
  return { status };
});

/* ---------- outreach (n8n) ---------- */
r.get('/companies', (req) => all('SELECT * FROM companies WHERE tenant_id = ? ORDER BY status, name', T(req)));
r.post('/outreach', (req) => {
  const ids = Array.isArray(req.body.companyIds) ? req.body.companyIds : [];
  const subject = String(req.body.subject || '').trim(), body = String(req.body.body || '').trim();
  if (!ids.length || !subject || body.length < 20) throw bad('Choose companies and write the invitation');
  const tenant = get('SELECT name FROM tenants WHERE id = ?', T(req));
  const cos = all(`SELECT * FROM companies WHERE tenant_id = ? AND id IN (${ids.map(() => '?').join(',')})`, T(req), ...ids);
  cos.forEach((c) => outbox.queue(T(req), { kind: 'bulk_invite', to: c.email, name: c.contact, subject: subject.replaceAll('{{company}}', c.name), body: body.replaceAll('{{company}}', c.name).replaceAll('{{contact}}', c.contact).replaceAll('{{college}}', tenant.name), ref: c.id }));
  run(`UPDATE companies SET status = 'invited' WHERE tenant_id = ? AND id IN (${ids.map(() => '?').join(',')}) AND status IN ('new','engaged')`, T(req), ...ids);
  audit.append(T(req), actor(req), 'outreach.send', 'bulk_invite', { companies: cos.length, provider: outbox.status.provider });
  outbox.tick();
  return { queued: cos.length, provider: outbox.status.provider };
});
r.get('/outbox', (req) => ({ status: outbox.status, messages: outbox.list(T(req)) }));
r.post('/outbox/:id/reply', (req) => {
  const reply = outbox.recordReply(T(req), req.params.id, req.body.from || 'recruiter', req.body.text || '');
  if (!reply) throw notFound('Message not found');
  audit.append(T(req), actor(req), 'outreach.reply', req.params.id, { intent: reply.intent, via: 'manual' });
  return reply;
});

/* ---------- fairness, audit, reports, recruiters, graph ---------- */
r.get('/fairness', (req) => all("SELECT * FROM drives WHERE tenant_id = ? AND id IN (SELECT drive_id FROM applications WHERE tenant_id = ? AND status != 'applied')", T(req), T(req)).map((d) => {
  const apps = all('SELECT a.status, u.gender, u.category, u.branch FROM applications a JOIN users u ON u.id = a.user_id WHERE a.tenant_id = ? AND a.drive_id = ? AND a.status != ?', T(req), d.id, 'applied');
  return { drive: { id: d.id, company: d.company, date: d.date, title: d.title }, applicants: apps.length, ...impactRatios(apps.map((a) => ({ ...a, selected: ['shortlisted', 'selected'].includes(a.status) }))) };
}));
r.get('/audit', (req) => audit.list(T(req), { limit: Number(req.query.limit) || 150, action: req.query.action || undefined, actorRole: req.query.role || undefined }));
r.get('/audit/verify', (req) => audit.verify(T(req)));
function naac(t) {
  const alumni = all('SELECT * FROM alumni WHERE tenant_id = ?', t);
  const tenant = get('SELECT * FROM tenants WHERE id = ?', t);
  const placed = alumni.filter((a) => a.placed);
  const ctcs = placed.map((a) => a.ctc).sort((a, b) => a - b);
  const median = ctcs.length ? ctcs[Math.floor(ctcs.length / 2)] : 0;
  const branches = ['CSE', 'IT', 'AIML', 'ENTC', 'MECH'].map((b) => { const inB = alumni.filter((a) => a.branch === b); const p = inB.filter((a) => a.placed); return { branch: b, graduates: inB.length, placed: p.length, higherStudies: inB.filter((a) => a.higher_studies).length, rate: pct(p.length, inB.filter((a) => !a.higher_studies).length), medianCtc: p.length ? p.map((a) => a.ctc).sort((x, y) => x - y)[Math.floor(p.length / 2)] : null }; });
  return { institution: tenant.name, city: tenant.city, batch: 2026, generatedAt: now(), graduates: alumni.length, placed: placed.length, higherStudies: alumni.filter((a) => a.higher_studies).length, placementRate: pct(placed.length, alumni.filter((a) => !a.higher_studies).length), medianCtc: median, highestCtc: ctcs.at(-1) || 0, recruiters: new Set(placed.map((a) => a.company)).size, branches, note: 'Format aligned to NIRF "Graduation Outcome" and NAAC Criterion 5.2 (student progression) data points.' };
}
r.get('/reports/naac', (req) => { audit.append(T(req), actor(req), 'report.naac', 'batch-2026', {}); return naac(T(req)); });
r.get('/reports/naac.csv', (req, res) => {
  const d = naac(T(req));
  const rows = [['Branch', 'Graduates', 'Placed', 'Higher studies', 'Placement rate %', 'Median CTC (LPA)'], ...d.branches.map((b) => [b.branch, b.graduates, b.placed, b.higherStudies, b.rate, b.medianCtc ?? '']), ['TOTAL', d.graduates, d.placed, d.higherStudies, d.placementRate, d.medianCtc]];
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="naac-nirf-placements-${d.batch}.csv"`);
  res.send(rows.map((r2) => r2.join(',')).join('\n'));
});
r.get('/recruiters', (req) => all("SELECT id, name, org, email, title, approved, created_at FROM users WHERE tenant_id = ? AND role = 'recruiter'", T(req)));
r.post('/recruiters/:id', (req) => {
  const n = run("UPDATE users SET approved = ? WHERE id = ? AND tenant_id = ? AND role = 'recruiter'", req.body.approved ? 1 : 0, req.params.id, T(req)).changes;
  if (!n) throw notFound();
  audit.append(T(req), actor(req), req.body.approved ? 'recruiter.grant' : 'recruiter.revoke', req.params.id, {});
  return { ok: true };
});
r.get('/graph/leverage', (req) => graph.skillLeverage(T(req)));

export default r;
