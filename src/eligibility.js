// Declarative, versioned eligibility rules. Officers write rules once; every decision stores the rule
// version, the exact inputs and their SHA-256, so any decision can be reproduced and appealed.
import { get, all, run, insert, J, S, tx } from './db.js';
import { uid, now, sha256, bad, notFound } from './util.js';
import { states, STATE_RANK, STATE_LABEL } from './skills.js';
import { latestReport } from './mockdrive.js';
import { SKILL_MAP } from '../public/js/data.js';
import * as audit from './audit.js';

export const FIELDS = {
  cgpa: { label: 'CGPA', type: 'number', ops: ['>=', '<=', '>'] },
  backlogs: { label: 'Active backlogs', type: 'number', ops: ['<=', '=='] },
  branch: { label: 'Branch', type: 'list', ops: ['in'] },
  year: { label: 'Year', type: 'number', ops: ['==', '>='] },
  mock: { label: 'Latest Mock Drive score (%)', type: 'number', ops: ['>='] },
  skill: { label: 'Skill state', type: 'skill', ops: ['state>='] },
};

/** Validate + normalise a rules array. */
export function validateRules(rules) {
  if (!Array.isArray(rules) || !rules.length) throw bad('Add at least one rule.');
  return rules.map((r, i) => {
    const f = FIELDS[r.field];
    if (!f) throw bad(`Rule ${i + 1}: unknown field "${r.field}"`);
    if (!f.ops.includes(r.op)) throw bad(`Rule ${i + 1}: operator ${r.op} not allowed for ${f.label}`);
    if (f.type === 'number' && !Number.isFinite(Number(r.value))) throw bad(`Rule ${i + 1}: value must be a number`);
    if (f.type === 'list' && (!Array.isArray(r.value) || !r.value.length)) throw bad(`Rule ${i + 1}: choose at least one value`);
    if (f.type === 'skill' && (!SKILL_MAP[r.skill] || !STATE_RANK[r.value])) throw bad(`Rule ${i + 1}: choose a skill and a minimum state`);
    return { id: r.id || `r${i + 1}`, field: r.field, op: r.op, value: f.type === 'number' ? Number(r.value) : r.value, ...(r.skill ? { skill: r.skill } : {}) };
  });
}

export const describe = (r) => {
  if (r.field === 'branch') return `Branch in ${r.value.join(', ')}`;
  if (r.field === 'skill') return `${SKILL_MAP[r.skill]?.name} is ${STATE_LABEL[r.value]} or better`;
  return `${FIELDS[r.field].label} ${r.op} ${r.value}`;
};

/** Save a new version of a ruleset (never edits an old version). */
export function saveVersion(tenantId, ruleset, rules, actor) {
  const clean = validateRules(rules);
  const last = get('SELECT version FROM rule_versions WHERE tenant_id = ? AND ruleset = ? ORDER BY version DESC LIMIT 1', tenantId, ruleset);
  const row = { id: uid('rv_'), tenant_id: tenantId, ruleset, version: (last?.version || 0) + 1, rules: S(clean), hash: sha256(clean), created_by: actor?.name || 'system', created_at: now() };
  insert('rule_versions', row);
  audit.append(tenantId, actor, 'rules.version', ruleset, { version: row.version, hash: row.hash, rules: clean.map(describe) });
  return { ...row, rules: clean };
}

export const versions = (tenantId, ruleset) =>
  all('SELECT * FROM rule_versions WHERE tenant_id = ? AND ruleset = ? ORDER BY version DESC', tenantId, ruleset).map((v) => ({ ...v, rules: J(v.rules, []), text: J(v.rules, []).map(describe) }));
export const version = (tenantId, id) => {
  const v = get('SELECT * FROM rule_versions WHERE tenant_id = ? AND id = ?', tenantId, id);
  return v ? { ...v, rules: J(v.rules, []) } : null;
};

/** Inputs snapshot for one student (exactly what the rules read). */
export function inputsFor(tenantId, student) {
  const st = states(tenantId, student.id);
  const rep = latestReport(tenantId, student.id);
  return {
    cgpa: student.cgpa, backlogs: student.backlogs, branch: student.branch, year: student.year,
    mock: rep?.overall ?? J(student.flags, {}).mockScore ?? null,
    skills: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, v.state])),
  };
}

/** Pure evaluation with plain-language reasons. */
export function evaluate(rules, inp) {
  const results = rules.map((r) => {
    let pass, actual;
    switch (r.field) {
      case 'branch': actual = inp.branch; pass = r.value.includes(inp.branch); break;
      case 'skill': actual = inp.skills?.[r.skill] || 'none'; pass = (STATE_RANK[actual] || 0) >= STATE_RANK[r.value] && actual !== 'expired'; break;
      default: {
        actual = inp[r.field];
        const a = Number(actual);
        pass = actual != null && (r.op === '>=' ? a >= r.value : r.op === '<=' ? a <= r.value : r.op === '>' ? a > r.value : a === r.value);
      }
    }
    const shown = r.field === 'skill' ? (STATE_LABEL[actual] || 'no evidence') : actual ?? 'not available';
    return { rule: r.id, text: describe(r), pass, actual: shown, explain: pass ? `✓ ${describe(r)} (you: ${shown})` : `✗ ${describe(r)} — you: ${shown}` };
  });
  return { eligible: results.every((x) => x.pass), results };
}

/** Evaluate + persist a reproducible decision. */
export function decide(tenantId, drive, student) {
  const v = version(tenantId, drive.rule_version_id);
  if (!v) throw notFound('Drive has no rule version');
  const inputs = inputsFor(tenantId, student);
  const out = evaluate(v.rules, inputs);
  const prev = get('SELECT * FROM decisions WHERE tenant_id = ? AND drive_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1', tenantId, drive.id, student.id);
  const ihash = sha256(inputs);
  const override = prev?.override ? J(prev.override) : null;
  if (!prev || prev.inputs_hash !== ihash || prev.rule_version_id !== v.id) {
    insert('decisions', { id: uid('dc_'), tenant_id: tenantId, drive_id: drive.id, user_id: student.id, eligible: out.eligible ? 1 : 0, results: S(out.results), rule_version_id: v.id, inputs: S(inputs), inputs_hash: ihash, override: override ? S(override) : null, created_at: now() });
  }
  return { ...out, eligible: override?.eligible ?? out.eligible, override, ruleVersion: v.version, ruleVersionId: v.id, inputsHash: ihash, inputs };
}

/** Re-run a stored decision from its saved inputs + rule version → proves reproducibility. */
export function reproduce(tenantId, decisionId) {
  const d = get('SELECT * FROM decisions WHERE tenant_id = ? AND id = ?', tenantId, decisionId);
  if (!d) throw notFound('Decision not found');
  const v = version(tenantId, d.rule_version_id);
  const inputs = J(d.inputs);
  const again = evaluate(v.rules, inputs);
  return { decisionId, storedEligible: !!d.eligible, recomputedEligible: again.eligible, identical: !!d.eligible === again.eligible && sha256(inputs) === d.inputs_hash, ruleVersion: v.version, inputsHash: d.inputs_hash };
}

export function setOverride(tenantId, driveId, userId, override) {
  const d = get('SELECT id FROM decisions WHERE tenant_id = ? AND drive_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1', tenantId, driveId, userId);
  if (d) run('UPDATE decisions SET override = ? WHERE id = ?', S(override), d.id);
}
