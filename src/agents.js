// Agents. Each one does the "boring work" and returns a PROPOSAL with evidence, contributing factors and
// confidence. Anything that affects a student's candidacy goes to the officer approval queue (approvals.js).
import { all, get, J } from './db.js';
import { round, pct, sigmoid, mean, daysBetween, rng, now } from './util.js';
import { states, readiness, STATE_RANK } from './skills.js';
import { latestReport } from './mockdrive.js';
import { structured, withFallback, obj, str, num, arr, int } from './ai.js';
import { ROLES, ROLE_MAP, SKILLS, SKILL_MAP } from '../public/js/data.js';

/* =============== shared: JD / text → skills =============== */
const SYN = {
  python: ['python'], js: ['javascript', ' js ', 'es6'], typescript: ['typescript'], react: ['react'], node: ['node', 'express'],
  sql: ['sql', 'mysql', 'postgres', 'dbms', 'database'], html_css: ['html', 'css'], git: ['git'], dsa: ['data structures', 'algorithm', 'dsa', 'problem solving', 'competitive programming'],
  math: ['linear algebra', 'calculus', 'mathematics'], stats: ['statistic', 'probability'], pandas: ['pandas', 'numpy', 'data analysis'],
  dataviz: ['power bi', 'tableau', 'visuali', 'dashboard'], ml: ['machine learning', 'scikit', 'ml models'], dl: ['deep learning', 'pytorch', 'tensorflow', 'neural'],
  llm: ['llm', 'generative ai', 'genai', 'rag', 'prompt', 'langchain'], docker: ['docker', 'container', 'kubernetes'], linux: ['linux', 'shell', 'bash'],
  cloud: ['aws', 'azure', 'gcp', 'cloud'], cicd: ['ci/cd', 'cicd', 'jenkins', 'github actions', 'devops'], networking: ['networking', 'tcp', 'computer networks'],
  security: ['security', 'owasp', 'vapt'], mobile: ['android', 'flutter', 'react native', 'kotlin', 'ios'], figma: ['figma'], ux_research: ['user research', 'ux research', 'usability'],
  apis: ['rest', 'api'], systemdesign: ['system design', 'scalab', 'distributed'], testing: ['testing', 'unit test', 'selenium', 'qa '],
  communication: ['communication', 'presentation', 'stakeholder'], java: ['java ', 'java,', 'spring', 'j2ee'], cpp: ['c++', ' c ', 'c/c++', 'stl'],
  oop: ['oop', 'object oriented', 'object-oriented'], os: ['operating system', ' os '], aptitude: ['aptitude', 'quantitative', 'logical reasoning'],
};
export function skillsInText(text) {
  const t = ` ${String(text).toLowerCase().replace(/[\n\r]/g, ' ')} `;
  return Object.entries(SYN).filter(([, words]) => words.some((w) => t.includes(w))).map(([k]) => k);
}
const TITLE_ROLE = [
  [/data analyst|business analyst|\banalyst\b/, 'data_analyst'], [/data scien/, 'data_sci'], [/machine learning|ml engineer|ai engineer|\bai\/ml\b|\bml\b/, 'ai_ml'],
  [/full ?stack/, 'fullstack'], [/front ?end|ui developer|web developer/, 'frontend'], [/back ?end|api developer/, 'backend'], [/devops|cloud|\bsre\b|site reliability/, 'devops'],
  [/security|cyber|soc analyst/, 'cyber'], [/android|ios|mobile|flutter/, 'mobile'], [/ui\/ux|\bux\b|product designer/, 'uiux'], [/software|\bsde\b|developer|engineer|programmer|trainee/, 'sde'],
];
export function guessRole(skills, title = '') {
  const t = title.toLowerCase();
  const byTitle = TITLE_ROLE.find(([re]) => re.test(t));
  if (byTitle) return byTitle[1];
  let best = 'sde', score = -1;
  for (const r of ROLES) { const s = r.reqs.filter((q) => skills.includes(q.skill)).reduce((a, q) => a + q.w, 0); if (s > score) { score = s; best = r.id; } }
  return best;
}

/* =============== 1. Industry Skill-Gap Profiler =============== */
export function profileIndustry(tenantId) {
  const jds = all('SELECT * FROM jds WHERE tenant_id IS NULL OR tenant_id = ?', tenantId).map((j) => ({ ...j, skills: J(j.skills, []) }));
  const recent = jds.filter((j) => daysBetween(j.posted_at) <= 90);
  const prior = jds.filter((j) => daysBetween(j.posted_at) > 90 && daysBetween(j.posted_at) <= 180);
  const students = all("SELECT id FROM users WHERE tenant_id = ? AND role = 'student' AND year = 4", tenantId);
  const n = students.length || 1;
  const verified = Object.fromEntries(all("SELECT skill_id, COUNT(*) AS c FROM skill_state ss JOIN users u ON u.id = ss.user_id WHERE ss.tenant_id = ? AND u.year = 4 AND ss.state = 'verified' GROUP BY skill_id", tenantId).map((r) => [r.skill_id, r.c]));
  const linked = Object.fromEntries(all("SELECT skill_id, COUNT(*) AS c FROM skill_state ss JOIN users u ON u.id = ss.user_id WHERE ss.tenant_id = ? AND u.year = 4 AND ss.state IN ('verified','evidence_linked') GROUP BY skill_id", tenantId).map((r) => [r.skill_id, r.c]));
  const rows = SKILLS.map((s) => {
    const d = pct(recent.filter((j) => j.skills.includes(s.id)).length, recent.length);
    const p = pct(prior.filter((j) => j.skills.includes(s.id)).length, prior.length);
    const cov = pct(verified[s.id] || 0, n);
    return { skill: s.id, name: s.name, demand: d, prior: p, trend: round(d - p, 1), coverage: cov, linkedCoverage: pct(linked[s.id] || 0, n), gap: round(d - cov, 1) };
  }).filter((r) => r.demand > 0 || r.prior > 0).sort((a, b) => b.gap - a.gap);
  const alerts = rows.filter((r) => r.demand >= 20 && r.gap >= 15).slice(0, 6).map((r) => ({
    ...r,
    message: `${r.demand}% of recent job posts ask for ${r.name}${r.trend > 0 ? ` (up ${r.trend} pts in 90 days)` : ''}, but only ${r.coverage}% of the final-year batch has it verified.`,
    recommendation: `Run a ${r.name} bootcamp with a graded skill check before the next drive window.`,
    confidence: round(Math.min(0.95, 0.5 + recent.length / 400 + r.gap / 200), 2),
  }));
  return { jdsAnalysed: recent.length, priorJds: prior.length, cohort: n, rows, alerts, rising: [...rows].sort((a, b) => b.trend - a.trend).slice(0, 5) };
}

/* =============== 2. Predictive Placement Analytics =============== */
const FEATURES = [
  { id: 'readiness', label: 'Verified role readiness' }, { id: 'mock', label: 'Mock Drive score' }, { id: 'learning', label: 'Learning-path progress' },
  { id: 'cgpa', label: 'CGPA' }, { id: 'backlog', label: 'Has active backlogs' },
];
const vec = (r) => [r.readiness / 100, r.mock / 100, r.learning, (r.cgpa - 7) / 1.5, r.backlogs > 0 ? 1 : 0];

function trainLogistic(X, y, { epochs = 1500, lr = 0.5, l2 = 0.01 } = {}) {
  const d = X[0].length;
  let w = new Array(d).fill(0), b = 0;
  for (let e = 0; e < epochs; e++) {
    const gw = new Array(d).fill(0); let gb = 0;
    for (let i = 0; i < X.length; i++) {
      const err = sigmoid(X[i].reduce((s, x, j) => s + x * w[j], b)) - y[i];
      for (let j = 0; j < d; j++) gw[j] += err * X[i][j];
      gb += err;
    }
    w = w.map((wj, j) => wj - lr * (gw[j] / X.length + l2 * wj));
    b -= lr * (gb / X.length);
  }
  return { w, b };
}
function auc(scores, labels) {
  const pos = scores.filter((_, i) => labels[i] === 1), neg = scores.filter((_, i) => labels[i] === 0);
  if (!pos.length || !neg.length) return null;
  let c = 0;
  for (const p of pos) for (const q of neg) c += p > q ? 1 : p === q ? 0.5 : 0;
  return round(c / (pos.length * neg.length), 3);
}

const modelCache = new Map();
export function trainPlacementModel(tenantId) {
  const alumni = all('SELECT * FROM alumni WHERE tenant_id = ? AND higher_studies = 0', tenantId);
  if (alumni.length < 30) return null;
  const R = rng(`split:${tenantId}`);
  const rows = R.shuffle(alumni);
  const cut = Math.floor(rows.length * 0.75);
  const train = rows.slice(0, cut), test = rows.slice(cut);
  const m = trainLogistic(train.map(vec), train.map((r) => r.placed));
  const score = (r) => sigmoid(vec(r).reduce((s, x, j) => s + x * m.w[j], m.b));
  const testScores = test.map(score);
  const acc = round(mean(test.map((r, i) => ((testScores[i] >= 0.5 ? 1 : 0) === r.placed ? 1 : 0))), 3);
  const model = {
    ...m, features: FEATURES, trainedOn: train.length, testedOn: test.length, auc: auc(testScores, test.map((r) => r.placed)), accuracy: acc,
    baseRate: round(mean(alumni.map((r) => r.placed)), 3), batch: alumni[0]?.batch, trainedAt: now(),
    means: FEATURES.map((_, j) => mean(train.map((r) => vec(r)[j]))),
  };
  modelCache.set(tenantId, model);
  return model;
}

export function liveFeatures(tenantId, student) {
  const st = states(tenantId, student.id);
  const rd = readiness(student.target_role || 'sde', st).pct;
  const rep = latestReport(tenantId, student.id);
  const flags = J(student.flags, {});
  const li = get("SELECT SUM(status = 'done') AS done, COUNT(*) AS n FROM learning_items WHERE tenant_id = ? AND user_id = ?", tenantId, student.id);
  const learning = li?.n ? li.done / li.n : flags.learning ?? 0;
  return { readiness: rd, mock: rep?.overall ?? flags.mockScore ?? 40, learning, cgpa: student.cgpa, backlogs: student.backlogs };
}

export function predictPlacement(tenantId, { refresh = false } = {}) {
  const model = (!refresh && modelCache.get(tenantId)) || trainPlacementModel(tenantId);
  if (!model) return { error: 'Not enough historical outcomes to train (need ≥ 30 alumni records).' };
  const students = all("SELECT * FROM users WHERE tenant_id = ? AND role = 'student' AND year = 4", tenantId);
  const preds = students.map((s) => {
    const f = liveFeatures(tenantId, s);
    const x = vec(f);
    const p = sigmoid(x.reduce((acc, v, j) => acc + v * model.w[j], model.b));
    const contrib = FEATURES.map((ft, j) => ({ feature: ft.label, impact: round(model.w[j] * (x[j] - model.means[j]), 3), value: ft.id === 'readiness' || ft.id === 'mock' ? `${Math.round(f[ft.id])}%` : ft.id === 'learning' ? `${Math.round(f.learning * 100)}%` : ft.id === 'cgpa' ? f.cgpa : f.backlogs }))
      .sort((a, b) => a.impact - b.impact);
    const flags = J(s.flags, {});
    return { id: s.id, name: s.name, branch: s.branch, target: s.target_role, p: round(p, 3), features: f, drivers: contrib.filter((c) => c.impact < -0.05).slice(0, 3), strengths: [...contrib].reverse().filter((c) => c.impact > 0.05).slice(0, 2), atRiskConfirmed: !!flags.atRisk, mentor: flags.mentor || null };
  });
  const forecast = round(mean(preds.map((p) => p.p)) * 100, 1);
  const atRisk = preds.filter((p) => p.p < 0.5).sort((a, b) => a.p - b.p);
  return {
    forecast, cohort: preds.length, atRiskCount: atRisk.length, atRisk, predictions: preds,
    model: { auc: model.auc, accuracy: model.accuracy, trainedOn: model.trainedOn, testedOn: model.testedOn, baseRate: model.baseRate, batch: model.batch, trainedAt: model.trainedAt,
      coefficients: FEATURES.map((f, j) => ({ feature: f.label, weight: round(model.w[j], 3) })), intercept: round(model.b, 3) },
  };
}

/* =============== 3. Drive Scheduler (reads a recruiter's email) =============== */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function parseDriveEmailLocal(text) {
  const t = String(text);
  const lower = t.toLowerCase();
  // company: "We at X" phrase → signature's last line → sender's email domain
  const phrase = t.match(/\b(?:we at|here at|team at|on behalf of)\s+([A-Z][A-Za-z0-9&.\-]*(?:\s+[A-Z][A-Za-z0-9&.\-]*){0,3})/)?.[1];
  const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
  const sigIdx = lines.findIndex((l) => /^(regards|thanks|thank you|sincerely|best|warm regards)\b/i.test(l));
  const sigLine = sigIdx >= 0 ? lines.at(-1) : null;
  const sig = sigLine && sigLine !== lines[sigIdx] ? sigLine.split(',').pop().trim() : null;
  const domain = t.match(/^\s*from:\s*.*?@([a-z0-9-]+)\./im)?.[1]?.replace(/^\w/, (c) => c.toUpperCase());
  const company = phrase || (sig && /^[A-Z][\w&.\- ]{1,40}$/.test(sig) && !/^(hr|team|talent acquisition)$/i.test(sig) ? sig : null) || domain || 'Unknown company';
  const title = t.match(/(?:role|position|profile|hiring for|hiring an?|hiring)\s*[:\-–]?\s*(?:the\s+)?([A-Za-z /&+.()-]{3,60}?)(?:\n|,|\.|\s+with|\s+for|\s+on|\s+at)/i)?.[1]?.trim() || null;
  const ctc = Number(t.match(/(\d+(?:\.\d+)?)\s*(?:lpa|lakhs?|l\.p\.a)/i)?.[1]) || null;
  const cgpa = Number(t.match(/(?:cgpa|cpi|gpa)[^\d]{0,25}(\d(?:\.\d+)?)/i)?.[1] || t.match(/(\d(?:\.\d+)?)\s*(?:cgpa|cpi)/i)?.[1]) || null;
  const noBacklogs = /no (?:active |live |current )?backlogs?|zero backlogs?/i.test(t);
  const branches = ['CSE', 'IT', 'AIML', 'ENTC', 'MECH'].filter((b) => new RegExp(`\\b${b}\\b`, 'i').test(t) || (b === 'CSE' && /computer (science|engineering)/i.test(t)) || (b === 'ENTC' && /electronics/i.test(t)) || (b === 'IT' && /information technology/i.test(t)) || (b === 'AIML' && /\bai\s*(&|and)\s*ml\b|artificial intelligence/i.test(t)) || (b === 'MECH' && /mechanical/i.test(t)));
  const year = new Date().getFullYear();
  const dates = [];
  for (const m of t.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*(\d{4})?/gi)) dates.push([Number(m[3] || year), MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)), Number(m[1])]);
  for (const m of t.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?!\d)(?:st|nd|rd|th)?,?\s*(\d{4})?/gi)) dates.push([Number(m[3] || year), MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)), Number(m[2])]);
  for (const m of t.matchAll(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/g)) dates.push([Number(m[3]), Number(m[2]) - 1, Number(m[1])]);
  const today = new Date().toISOString().slice(0, 10);
  const iso = [...new Set(dates.filter(([y, mo, d]) => mo >= 0 && d >= 1 && d <= 31).map(([y, mo, d]) => {
    let dt = new Date(Date.UTC(y, mo, d));
    if (dt.toISOString().slice(0, 10) < today) dt = new Date(Date.UTC(y + 1, mo, d)); // no year given → next occurrence
    return dt.toISOString().slice(0, 10);
  }))].filter((d) => d >= today).sort();
  const rounds = ['aptitude', 'technical', 'coding', 'group discussion', 'hr'].filter((r) => lower.includes(r));
  const skills = skillsInText(t);
  return { company: company.replace(/\s+(pvt|private|ltd|limited|inc)\.?$/i, '').trim(), title, roleId: guessRole(skills, title || ''), ctc, dates: iso, eligibility: { cgpa, noBacklogs, branches }, rounds, skills };
}

export async function parseDriveEmail(text) {
  return withFallback(
    async () => {
      const d = await structured({
        effort: 'low',
        schema: obj({
          company: str, title: str, roleId: { type: 'string', enum: ROLES.map((r) => r.id) }, ctc: { anyOf: [num, { type: 'null' }] },
          dates: arr(str), eligibility: obj({ cgpa: { anyOf: [num, { type: 'null' }] }, noBacklogs: { type: 'boolean' }, branches: arr({ type: 'string', enum: ['CSE', 'IT', 'AIML', 'ENTC', 'MECH'] }) }),
          rounds: arr(str), skills: arr({ type: 'string', enum: SKILLS.map((s) => s.id) }),
        }),
        prompt: `Extract campus-drive details from this recruiter email. Dates as ISO YYYY-MM-DD (assume the next occurrence after today ${new Date().toISOString().slice(0, 10)} if no year). ctc in LPA or null. roleId = closest role.\n\n"""${String(text).slice(0, 6000)}"""`,
      });
      return d;
    },
    () => parseDriveEmailLocal(text),
  );
}

/** Is this company already booked within ±21 days? (prevents double-booking from repeated emails) */
export function existingDrive(tenantId, company, dates = []) {
  const rows = all("SELECT id, company, date, status FROM drives WHERE tenant_id = ? AND status != 'cancelled' AND lower(company) = lower(?)", tenantId, String(company || '').trim());
  return rows.find((r) => !dates.length || dates.some((d) => Math.abs(daysBetween(r.date, d)) <= 21)) || null;
}

/** Pick the first offered date that has no clash (≤1 other drive that day, not in blackout). */
export function proposeSlot(tenantId, dates) {
  const tenant = get('SELECT config FROM tenants WHERE id = ?', tenantId);
  const blackout = J(tenant?.config, {}).blackout || [];
  const taken = all("SELECT date, slot, company FROM drives WHERE tenant_id = ? AND status != 'cancelled'", tenantId);
  const tried = [];
  const today = new Date().toISOString().slice(0, 10);
  for (const d of dates) {
    if (d < today) { tried.push({ date: d, ok: false, why: 'Date is in the past' }); continue; }
    const day = taken.filter((x) => x.date === d);
    const inBlackout = blackout.find((b) => d >= b.from && d <= b.to);
    if (inBlackout) { tried.push({ date: d, ok: false, why: `Blocked: ${inBlackout.label}` }); continue; }
    if (day.length >= 2) { tried.push({ date: d, ok: false, why: `Already 2 drives (${day.map((x) => x.company).join(', ')})` }); continue; }
    const slot = day.some((x) => x.slot === 'morning') ? 'afternoon' : 'morning';
    tried.push({ date: d, ok: true, why: day.length ? `${day[0].company} has the ${day[0].slot}; ${slot} is free` : 'No other drives that day' });
    return { date: d, slot, tried };
  }
  return { date: null, slot: null, tried };
}

/* =============== 4. Shortlisting agent =============== */
/**
 * Rank applicants by verified-skill match. Proposes the top `share` of applicants (default 40%) whose match is at
 * least `threshold` — ranking only on evidence for the role's requirements, never on gender, category or branch.
 */
export function shortlistCandidates(tenantId, drive, { threshold = 20, share = 0.4 } = {}) {
  const apps = all(`SELECT a.*, u.name, u.branch, u.gender, u.category, u.cgpa FROM applications a JOIN users u ON u.id = a.user_id AND u.tenant_id = a.tenant_id
    WHERE a.tenant_id = ? AND a.drive_id = ?`, tenantId, drive.id);
  const ranked = apps.map((a) => {
    const st = states(tenantId, a.user_id);
    const rd = readiness(drive.role_id, st);
    const reasons = rd.rows.filter((r) => r.credit > 0).sort((x, y) => y.weight - x.weight).slice(0, 4)
      .map((r) => `${r.name}: ${r.state.replace('_', '-')} (level ${r.have}/${r.need})`);
    const missing = rd.rows.filter((r) => r.credit === 0 && r.weight >= 2).map((r) => r.name);
    return { userId: a.user_id, appId: a.id, name: a.name, branch: a.branch, gender: a.gender, category: a.category, cgpa: a.cgpa, match: rd.pct, reasons, missing, propose: false };
  }).sort((x, y) => y.match - x.match);
  const k = Math.ceil(ranked.length * share);
  ranked.forEach((c, i) => { c.propose = i < k && c.match >= threshold; });
  return ranked;
}

/* =============== Target companies + per-company skill gap =============== */
export function targetCompanies(tenantId, student, limit = 8) {
  const st = states(tenantId, student.id);
  const credit = (sk) => { const s = st[sk]; return !s ? 0 : s.state === 'verified' ? 1 : s.state === 'evidence_linked' ? 0.5 : s.state === 'observed' ? 0.25 : 0; };
  const target = ROLE_MAP[student.target_role];
  const companies = {};
  const add = (name, skills, src, extra = {}) => {
    const c = (companies[name] ||= { company: name, demand: {}, roles: new Set(), sources: new Set(), drive: null });
    skills.forEach((k) => { c.demand[k] = (c.demand[k] || 0) + 1; });
    c.sources.add(src);
    if (extra.role) c.roles.add(extra.role);
    if (extra.drive) c.drive = extra.drive;
  };
  all('SELECT company, role_id, skills FROM jds WHERE (tenant_id IS NULL OR tenant_id = ?) AND julianday(\'now\') - julianday(posted_at) <= 180', tenantId)
    .forEach((j) => add(j.company, J(j.skills, []), 'job posts', { role: j.role_id }));
  all("SELECT id, company, role_id, date, ctc FROM drives WHERE tenant_id = ? AND status = 'scheduled'", tenantId)
    .forEach((d) => add(d.company, ROLE_MAP[d.role_id]?.reqs.map((r) => r.skill) || [], 'campus drive', { role: d.role_id, drive: { id: d.id, date: d.date, ctc: d.ctc, role: ROLE_MAP[d.role_id]?.name } }));
  const rows = Object.values(companies).map((c) => {
    const total = Object.values(c.demand).reduce((s, n) => s + n, 0) || 1;
    const top = Object.entries(c.demand).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const topTotal = top.reduce((s, [, n]) => s + n, 0) || 1;
    const match = Math.round((top.reduce((s, [k, n]) => s + credit(k) * n, 0) / topTotal) * 100);
    const roleFit = [...c.roles].some((r) => r === student.target_role) ? 1 : 0;
    return {
      company: c.company, match, roleFit: !!roleFit, roles: [...c.roles].map((r) => ROLE_MAP[r]?.name).filter(Boolean).slice(0, 3), sources: [...c.sources], drive: c.drive,
      have: top.filter(([k]) => credit(k) >= 1).map(([k]) => SKILL_MAP[k]?.name),
      gap: top.filter(([k]) => credit(k) < 1).slice(0, 5).map(([k, n]) => ({ skill: k, name: SKILL_MAP[k]?.name, state: st[k]?.state || 'none', share: Math.round((n / total) * 100) })),
      score: match + roleFit * 15 + (c.drive ? 5 : 0),
    };
  }).sort((a, b) => b.score - a.score).slice(0, limit);
  return { target: target?.name, companies: rows };
}

/* =============== 5. Interview question generator =============== */
export async function generateInterviewQuestions(roleId, n = 3) {
  const role = ROLE_MAP[roleId];
  return withFallback(
    async () => (await structured({
      effort: 'low',
      schema: obj({ questions: arr(obj({ q: str, focus: { type: 'string', enum: role.reqs.map((r) => r.skill) }, keyPoints: arr(str) })) }),
      prompt: `Write ${n} fresh technical interview questions for a fresher ${role.name} campus interview in India. Each needs a focus skill and 5–7 short key points (1–3 words each) that a strong answer covers.`,
    })).questions,
    () => role.reqs.slice(0, n).map((r) => {
      const s = SKILL_MAP[r.skill];
      return { q: `Walk me through how you would ${s.tasks[2].replace(/^\w/, (c) => c.toLowerCase())} — what decisions and trade-offs matter?`, focus: r.skill, keyPoints: [s.name.split(' ')[0].toLowerCase(), 'design', 'trade-off', 'test', 'example', 'result'] };
    }),
  );
}
