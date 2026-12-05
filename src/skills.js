// Evidence-gated skill state machine.
//   Claimed → Observed → Evidence-linked → Verified → Expired
// A skill is NEVER "verified" without a strong, fresh piece of evidence: a passed Prove-it check,
// a mentor attestation, or a proctored assessment score ≥ 70%. Evidence is the source of truth;
// skill_state is a materialised view recomputed whenever evidence changes.
import { all, get, run, insert, J, S, tx } from './db.js';
import { uid, now, daysBetween, clamp, round } from './util.js';
import { SKILL_MAP, ROLE_MAP } from '../public/js/data.js';
import { bus } from './events.js';

export const STATES = ['claimed', 'observed', 'evidence_linked', 'verified', 'expired'];
export const STATE_LABEL = { claimed: 'Claimed', observed: 'Observed', evidence_linked: 'Evidence-linked', verified: 'Verified', expired: 'Expired' };
export const STATE_RANK = { none: 0, claimed: 1, expired: 1, observed: 2, evidence_linked: 3, verified: 4 };
export const VALIDITY_DAYS = 365;

const STRONG = (e) => e.kind === 'proveit' || e.kind === 'mentor' || (e.kind === 'assessment' && (e.score ?? 0) >= 0.7);

export const KIND_LABEL = {
  claim: 'Self-declared', repo: 'GitHub repository', commits: 'Commit history', leetcode: 'LeetCode', certificate: 'Certificate',
  assessment: 'Assessment', proveit: 'Prove-it check', mentor: 'Mentor attestation', lab: 'Lab / coursework', competition: 'Competition',
};

/** Pure function: evidence list for ONE skill → state, level, confidence and a plain-language reason. */
export function derive(evs, at = Date.now()) {
  if (!evs.length) return null;
  const claims = evs.filter((e) => e.kind === 'claim');
  const real = evs.filter((e) => e.kind !== 'claim');
  const strong = real.filter(STRONG).sort((a, b) => new Date(b.observed_at) - new Date(a.observed_at));
  const freshStrong = strong.filter((e) => daysBetween(e.observed_at, at) <= VALIDITY_DAYS);
  const level = clamp(Math.max(0, ...evs.map((e) => e.level || 0)), 0, 5);
  const distinctRefs = new Set(real.map((e) => `${e.kind}:${e.ref || e.id}`)).size;

  if (freshStrong.length) {
    const v = freshStrong[0];
    const expires = new Date(new Date(v.observed_at).getTime() + VALIDITY_DAYS * 86400000).toISOString();
    return {
      state: 'verified', level: Math.max(level, 2), confidence: round(clamp(0.72 + 0.08 * freshStrong.length + 0.03 * distinctRefs, 0, 0.98)),
      verified_at: v.observed_at, expires_at: expires, evidence_count: real.length,
      reason: `Verified by ${KIND_LABEL[v.kind].toLowerCase()} (${v.source || v.kind}) on ${v.observed_at.slice(0, 10)}. Valid until ${expires.slice(0, 10)}.`,
    };
  }
  if (strong.length) {
    return {
      state: 'expired', level, confidence: 0.35, verified_at: strong[0].observed_at, expires_at: null, evidence_count: real.length,
      reason: `Was verified on ${strong[0].observed_at.slice(0, 10)}, but proof older than ${VALIDITY_DAYS} days expires. Re-verify with a Prove-it check or a skill check.`,
    };
  }
  if (distinctRefs >= 2) {
    return { state: 'evidence_linked', level, confidence: round(clamp(0.5 + 0.05 * distinctRefs, 0, 0.7)), evidence_count: real.length,
      reason: `${distinctRefs} independent pieces of evidence are linked. Pass a Prove-it check or a skill check (≥70%) to verify it.` };
  }
  if (real.length) {
    return { state: 'observed', level, confidence: 0.4, evidence_count: real.length,
      reason: `Seen in ${KIND_LABEL[real[0].kind].toLowerCase()} (${real[0].source || real[0].ref || ''}). Link one more independent proof to reach Evidence-linked.` };
  }
  return { state: 'claimed', level: claims[0]?.level || 1, confidence: 0.15, evidence_count: 0,
    reason: 'Self-declared only — no proof yet. Connect GitHub, add a certificate or take a skill check.' };
}

export function evidenceFor(tenantId, userId, skillId) {
  const p = [tenantId, userId];
  let sql = 'SELECT * FROM evidence WHERE tenant_id = ? AND user_id = ?';
  if (skillId) { sql += ' AND skill_id = ?'; p.push(skillId); }
  return all(`${sql} ORDER BY observed_at DESC`, ...p).map((e) => ({ ...e, detail: J(e.detail, {}) }));
}

/** Recompute the materialised skill_state rows for one student. */
export function recompute(tenantId, userId) {
  const evs = evidenceFor(tenantId, userId);
  const bySkill = {};
  evs.forEach((e) => (bySkill[e.skill_id] ||= []).push(e));
  tx(() => {
    run('DELETE FROM skill_state WHERE tenant_id = ? AND user_id = ?', tenantId, userId);
    for (const [skill, list] of Object.entries(bySkill)) {
      const d = derive(list);
      if (!d) continue;
      run(`INSERT INTO skill_state (tenant_id, user_id, skill_id, state, level, confidence, evidence_count, verified_at, expires_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)`, tenantId, userId, skill, d.state, d.level, d.confidence, d.evidence_count, d.verified_at || null, d.expires_at || null, now());
    }
  });
  bus.emit('student.changed', { tenantId, userId });
  return bySkill;
}

export function addEvidence(tenantId, userId, ev) {
  const row = {
    id: uid('ev_'), tenant_id: tenantId, user_id: userId, skill_id: ev.skill_id, kind: ev.kind,
    source: ev.source || null, ref: ev.ref || null, url: ev.url || null, level: ev.level ?? null, score: ev.score ?? null,
    detail: S(ev.detail || {}), observed_at: ev.observed_at || now(), created_at: now(),
  };
  insert('evidence', row);
  return row;
}

/** Full skill profile for one student, with reasons and evidence trail. */
export function profile(tenantId, userId) {
  const evs = evidenceFor(tenantId, userId);
  const bySkill = {};
  evs.forEach((e) => (bySkill[e.skill_id] ||= []).push(e));
  return Object.entries(bySkill).map(([skill, list]) => {
    const d = derive(list);
    return {
      skill, name: SKILL_MAP[skill]?.name || skill, cat: SKILL_MAP[skill]?.cat, ...d, label: STATE_LABEL[d.state],
      evidence: list.map((e) => ({ id: e.id, kind: e.kind, kindLabel: KIND_LABEL[e.kind] || e.kind, source: e.source, ref: e.ref, url: e.url, level: e.level, score: e.score, observed_at: e.observed_at, detail: e.detail })),
    };
  }).sort((a, b) => STATE_RANK[b.state] - STATE_RANK[a.state] || b.level - a.level);
}

export const states = (tenantId, userId) =>
  Object.fromEntries(all('SELECT * FROM skill_state WHERE tenant_id = ? AND user_id = ?', tenantId, userId).map((r) => [r.skill_id, r]));

/**
 * Role readiness from VERIFIED evidence only (evidence-linked counts half). Returns per-requirement rows with
 * reason codes — the same function powers student gap view, recruiter matching and the placement predictor.
 */
export function readiness(roleId, st) {
  const role = ROLE_MAP[roleId];
  if (!role) return { pct: 0, rows: [] };
  let got = 0, tot = 0;
  const rows = role.reqs.map((r) => {
    const s = st[r.skill];
    const credit = !s ? 0 : s.state === 'verified' ? 1 : s.state === 'evidence_linked' ? 0.5 : s.state === 'observed' ? 0.25 : 0;
    const have = s ? Math.min(s.level || 0, 5) : 0;
    const part = Math.min(1, have / r.level) * credit;
    got += part * r.w; tot += r.w;
    return { skill: r.skill, name: SKILL_MAP[r.skill]?.name, need: r.level, have: round(have, 1), weight: r.w, state: s?.state || 'none', credit, met: credit === 1 && have >= r.level };
  });
  return { pct: Math.round((got / tot) * 100), rows };
}
