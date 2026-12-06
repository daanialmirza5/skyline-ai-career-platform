// Human-in-the-loop queue. Agents PROPOSE; an officer approves, rejects or overrides. Only approved actions
// execute — and both the proposal and the decision are written to the audit chain.
import { all, get, run, insert, J, S, tx } from './db.js';
import { uid, now, bad, notFound } from './util.js';
import * as audit from './audit.js';
import * as elig from './eligibility.js';
import { queue } from './outbox.js';
import { impactRatios } from './fairness.js';
import { ROLE_MAP, SKILL_MAP } from '../public/js/data.js';

export function propose(tenantId, { kind, title, agent, payload, explanation }) {
  if (kind === 'training' || kind === 'at_risk') {
    const dup = get("SELECT id FROM approvals WHERE tenant_id = ? AND kind = ? AND status = 'pending' AND title = ?", tenantId, kind, title);
    if (dup) return { id: dup.id, duplicate: true };
  }
  const row = { id: uid('ap_'), tenant_id: tenantId, kind, title, agent, payload: S(payload), explanation: S(explanation), status: 'pending', created_at: now() };
  insert('approvals', row);
  audit.append(tenantId, { id: agent || 'agent', role: 'agent' }, `proposal.${kind}`, row.id, { title });
  return row;
}

export const list = (tenantId, status) =>
  all(`SELECT * FROM approvals WHERE tenant_id = ? ${status ? 'AND status = ?' : ''} ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 200`, tenantId, ...(status ? [status] : []))
    .map((a) => ({ ...a, payload: J(a.payload, {}), explanation: J(a.explanation, {}) }));

const EXECUTORS = {
  // Officer-approved training intervention: learning items for every unverified final-year student + notice.
  training(t, p, actor) {
    const students = all("SELECT u.id, u.name, u.email FROM users u LEFT JOIN skill_state s ON s.user_id = u.id AND s.tenant_id = u.tenant_id AND s.skill_id = ? WHERE u.tenant_id = ? AND u.role = 'student' AND u.year = 4 AND (s.state IS NULL OR s.state != 'verified')", p.skill, t);
    students.forEach((s) => {
      insert('learning_items', { id: uid('li_'), tenant_id: t, user_id: s.id, skill_id: p.skill, kind: 'check', title: `T&P bootcamp: ${SKILL_MAP[p.skill]?.name} — finish with the skill check`, detail: S({ produces: 'Verified state if you score ≥70%', why: 'Assigned by your T&P cell after an industry-demand alert' }), status: 'todo', source: 'officer', created_at: now() });
      queue(t, { kind: 'training', to: s.email, name: s.name, subject: `${SKILL_MAP[p.skill]?.name} bootcamp assigned`, body: `Hi ${s.name.split(' ')[0]}, your T&P cell has scheduled a ${SKILL_MAP[p.skill]?.name} bootcamp. Complete the skill check in Skyline Campus to verify it.`, ref: p.skill });
    });
    return { assigned: students.length };
  },
  // Label students at-risk ONLY after a human confirms; assign a mentor.
  at_risk(t, p, actor) {
    p.students.forEach((s) => {
      const u = get('SELECT flags FROM users WHERE id = ? AND tenant_id = ?', s.id, t);
      if (!u) return;
      run('UPDATE users SET flags = ? WHERE id = ? AND tenant_id = ?', S({ ...J(u.flags, {}), atRisk: true, mentor: p.mentor || actor.name, atRiskAt: now() }), s.id, t);
    });
    return { labelled: p.students.length, mentor: p.mentor || actor.name };
  },
  drive(t, p, actor) {
    const dup = get("SELECT id, date FROM drives WHERE tenant_id = ? AND lower(company) = lower(?) AND date = ? AND status != 'cancelled'", t, p.company, p.date);
    if (dup) return { duplicateOf: dup.id, note: 'Drive already exists — nothing created' };
    const rules = [];
    if (p.eligibility?.cgpa) rules.push({ field: 'cgpa', op: '>=', value: p.eligibility.cgpa });
    if (p.eligibility?.noBacklogs) rules.push({ field: 'backlogs', op: '<=', value: 0 });
    if (p.eligibility?.branches?.length) rules.push({ field: 'branch', op: 'in', value: p.eligibility.branches });
    if (!rules.length) rules.push({ field: 'year', op: '==', value: 4 });
    const ruleset = `drive:${p.company.toLowerCase().replace(/\W+/g, '-')}-${p.date}`;
    const v = elig.saveVersion(t, ruleset, rules, actor);
    const id = uid('dr_');
    insert('drives', { id, tenant_id: t, company: p.company, role_id: p.roleId, title: p.title || ROLE_MAP[p.roleId]?.name, ctc: p.ctc, date: p.date, slot: p.slot, venue: 'Seminar Hall A', rounds: S(p.rounds || []), status: 'scheduled', ruleset, rule_version_id: v.id, source: p.source || 'agent', created_by: actor.name, created_at: now() });
    return { driveId: id, ruleVersion: v.version };
  },
  shortlist(t, p, actor) {
    tx(() => p.candidates.forEach((c) => run('UPDATE applications SET status = ?, match = ?, reasons = ?, updated_at = ? WHERE id = ? AND tenant_id = ?', c.selected ? 'shortlisted' : 'not_shortlisted', c.match, S(c.reasons || []), now(), c.appId, t)));
    const apps = all('SELECT a.status, u.gender, u.category, u.branch FROM applications a JOIN users u ON u.id = a.user_id WHERE a.tenant_id = ? AND a.drive_id = ?', t, p.driveId)
      .map((a) => ({ ...a, selected: a.status === 'shortlisted' }));
    const fair = impactRatios(apps);
    if (!fair.ok) propose(t, { kind: 'fairness', title: `Fairness review: ${p.company} shortlist`, agent: 'fairness-monitor', payload: { driveId: p.driveId, flags: fair.flags }, explanation: { summary: `Selection-rate ratio below 0.8 for ${fair.flags.map((f) => `${f.dimLabel}: ${f.group} (${f.ratio})`).join(', ')}`, rule: 'Four-fifths (80%) adverse-impact rule', confidence: 0.9 } });
    return { shortlisted: p.candidates.filter((c) => c.selected).length, fairness: fair.ok ? 'pass' : 'flagged' };
  },
  appeal(t, p, actor, approve, note) {
    elig.setOverride(t, p.driveId, p.userId, { eligible: approve, by: actor.name, note, at: now() });
    return { eligibleAfterReview: approve };
  },
  fairness(t, p, actor, approve, note) { return { acknowledged: true, note }; },
  interview_q(t, p) { run("UPDATE interview_bank SET status = 'approved' WHERE id = ? AND tenant_id = ?", p.questionId, t); return { approved: p.questionId }; },
  recruiter_request(t, p, actor) {
    const s = get('SELECT name, email FROM users WHERE id = ? AND tenant_id = ?', p.studentId, t);
    if (s) queue(t, { kind: 'interview_invite', to: s.email, name: s.name, subject: `${p.org} would like to interview you`, body: `Hi ${s.name.split(' ')[0]}, ${p.org} found your verified profile and requested an interview for ${p.roleName || 'a role'}. Your T&P cell approved it.`, ref: p.studentId });
    return { invited: !!s };
  },
};

export function decide(tenantId, id, actor, approve, note = '') {
  const a = get('SELECT * FROM approvals WHERE id = ? AND tenant_id = ?', id, tenantId);
  if (!a) throw notFound('Approval not found');
  if (a.status !== 'pending') throw bad('Already decided');
  const payload = J(a.payload, {});
  let result = null;
  if (approve || a.kind === 'appeal') result = EXECUTORS[a.kind]?.(tenantId, payload, actor, approve, note) ?? null;
  run('UPDATE approvals SET status = ?, decided_by = ?, decided_at = ?, note = ? WHERE id = ?', approve ? 'approved' : 'rejected', actor.name, now(), note, id);
  audit.append(tenantId, actor, `decision.${a.kind}`, id, { approve, note, result, title: a.title });
  return { status: approve ? 'approved' : 'rejected', result };
}
