// Mock Drive: 3 rounds → personal report → evidence → learning path → retake.
import { get, all, run, insert, J, S } from './db.js';
import { uid, now, round, rng, bad, notFound, clamp } from './util.js';
import { aptitudePaper, TOPIC_LABEL } from './aptitude.js';
import { machinePaper, gradeProblem, gradeWithTests, PROBLEM_MAP } from './coding.js';

/** The college's own active machine-test problems. */
export const customProblems = (tenantId) => all("SELECT * FROM coding_custom WHERE tenant_id = ? AND status = 'active'", tenantId).map((c) => {
  const spec = J(c.tests, {});
  return { id: c.id, title: c.title, level: c.level, pattern: c.pattern, statement: c.statement, signature: spec.signature, fn: 'solve', tests: spec.cases || [] };
});
import { addEvidence, recompute, readiness, states } from './skills.js';
import { structured, withFallback, obj, str, int, arr } from './ai.js';
import { INTERVIEW, BEHAVIORAL, ROLE_MAP, SKILL_MAP, QUIZ, PROJECTS } from '../public/js/data.js';
import * as audit from './audit.js';

/* ---------------- interview ---------------- */
export function gradeAnswerLocal(keyPoints, answer) {
  const text = ` ${String(answer || '').toLowerCase()} `;
  const words = text.split(/\s+/).filter(Boolean).length;
  const covered = keyPoints.filter((k) => k.toLowerCase().split(/\s+/).every((w) => text.includes(w.replace(/[()]/g, '').slice(0, 6))));
  const missed = keyPoints.filter((k) => !covered.includes(k));
  const cov = covered.length / keyPoints.length;
  const lengthFactor = words < 25 ? 0.6 : words < 60 ? 0.85 : 1;
  const score = clamp(Math.round((cov * 9 + (words > 40 ? 1 : 0)) * lengthFactor), 0, 10);
  return {
    score, covered, missed,
    verdict: score >= 8 ? 'Strong answer — clear and well covered.' : score >= 5 ? 'Solid start — a few key ideas are missing.' : 'Needs more depth — structure it around the key points.',
    improve: missed.length ? `Cover: ${missed.slice(0, 4).join(', ')}` : 'Add a concrete example from your own project.',
  };
}

async function gradeInterview(q, answer) {
  return withFallback(
    () => structured({
      effort: 'low',
      schema: obj({ score: int, verdict: str, covered: arr(str), missed: arr(str), improve: str }),
      prompt: `Grade this placement interview answer from 0 to 10.\nQuestion: ${q.q}\nKey points an ideal answer covers: ${q.keyPoints.join(', ')}\nCandidate answer: """${String(answer).slice(0, 3000)}"""\nReturn score (0-10 integer), a one-line verdict, which key points were covered and missed, and one concrete improvement.`,
    }).then((d) => ({ ...d, score: clamp(Math.round(d.score), 0, 10) })),
    () => gradeAnswerLocal(q.keyPoints, answer),
  );
}

function interviewPaper(tenantId, roleId, seed) {
  const R = rng(`int:${seed}`);
  const custom = all("SELECT * FROM interview_bank WHERE tenant_id = ? AND role_id = ? AND status = 'approved'", tenantId, roleId)
    .map((r) => ({ q: r.q, focus: r.focus, keyPoints: J(r.key_points, []) }));
  // officer-approved bank for this college (falls back to the curated defaults); de-duplicated by question text
  const seen = new Set();
  const bank = [...(custom.length ? custom : INTERVIEW[roleId] || INTERVIEW.sde)].filter((q) => !seen.has(q.q) && seen.add(q.q));
  const tech = R.shuffle(bank).slice(0, 2);
  return [...tech, R.pick(BEHAVIORAL)].map((q, i) => ({ id: `i${i + 1}`, q: q.q, focus: q.focus, keyPoints: q.keyPoints }));
}

/* ---------------- lifecycle ---------------- */
export function start(tenantId, userId, roleId) {
  if (!ROLE_MAP[roleId]) throw bad('Pick a valid target role.');
  const prior = get('SELECT COUNT(*) AS n FROM mock_attempts WHERE tenant_id = ? AND user_id = ?', tenantId, userId).n;
  const seed = `${tenantId}:${userId}:${prior + 1}`;
  const cfg = J(get('SELECT config FROM tenants WHERE id = ?', tenantId)?.config, {});
  const customApt = all("SELECT * FROM aptitude_custom WHERE tenant_id = ? AND status = 'active'", tenantId).map((c) => ({ ...c, options: J(c.options, []) }));
  const apt = aptitudePaper(seed, { disabled: cfg.disabledTopics || [], custom: customApt });
  const customCode = customProblems(tenantId);
  const machine = machinePaper(seed, customCode);
  const interview = interviewPaper(tenantId, roleId, seed);
  const id = uid('md_');
  insert('mock_attempts', {
    id, tenant_id: tenantId, user_id: userId, role_id: roleId, seed, stage: 'aptitude',
    paper: S({ aptitude: apt.questions, machine: machine.paper, interview: interview.map(({ keyPoints, ...q }) => q) }),
    key: S({ aptitude: apt.key, machine: machine.key, interview: Object.fromEntries(interview.map((q) => [q.id, { keyPoints: q.keyPoints, focus: q.focus, q: q.q }])) }),
    answers: S({}), created_at: now(),
  });
  audit.append(tenantId, { id: userId, role: 'student' }, 'mockdrive.start', id, { role: roleId, attempt: prior + 1 });
  return publicAttempt(tenantId, userId, id);
}

const load = (tenantId, userId, id) => {
  const a = get('SELECT * FROM mock_attempts WHERE id = ? AND tenant_id = ? AND user_id = ?', id, tenantId, userId);
  if (!a) throw notFound('Mock drive not found');
  return { ...a, paper: J(a.paper, {}), key: J(a.key, {}), answers: J(a.answers, {}), report: J(a.report) };
};

export function publicAttempt(tenantId, userId, id) {
  const a = load(tenantId, userId, id);
  return { id: a.id, role: a.role_id, roleName: ROLE_MAP[a.role_id]?.name, stage: a.stage, paper: a.paper, answers: a.answers, report: a.report, created_at: a.created_at };
}

export function submitAptitude(tenantId, userId, id, answers = {}) {
  const a = load(tenantId, userId, id);
  if (a.stage !== 'aptitude') throw bad('Aptitude round already submitted.');
  const byTopic = {};
  let correct = 0;
  const review = a.paper.aptitude.map((q) => {
    const k = a.key.aptitude[q.id];
    const picked = Number.isInteger(answers[q.id]) ? answers[q.id] : null;
    const ok = picked === k.a;
    if (ok) correct++;
    const t = (byTopic[q.topic] ||= { topic: q.topic, label: TOPIC_LABEL[q.topic], correct: 0, total: 0 });
    t.total++; if (ok) t.correct++;
    return { id: q.id, ok, picked, answer: k.a, explain: k.explain };
  });
  const result = { correct, total: a.paper.aptitude.length, byTopic: Object.values(byTopic), review };
  run('UPDATE mock_attempts SET stage = ?, answers = ? WHERE id = ?', 'machine', S({ ...a.answers, aptitude: answers, aptitudeResult: result }), id);
  return { stage: 'machine', correct, total: result.total };
}

export async function submitMachine(tenantId, userId, id, codes = {}) {
  const a = load(tenantId, userId, id);
  if (a.stage !== 'machine') throw bad('Machine test is not the current round.');
  const graded = [];
  for (const p of a.paper.machine) {
    const spec = a.key.machine?.[p.id];
    graded.push(spec ? await gradeWithTests(p.id, spec, codes[p.id] || '') : await gradeProblem(p.id, codes[p.id] || ''));
  }
  run('UPDATE mock_attempts SET stage = ?, answers = ? WHERE id = ?', 'interview', S({ ...a.answers, machine: codes, machineResult: graded }), id);
  return { stage: 'interview', marks: round(graded.reduce((s, g) => s + g.marks, 0), 1), graded };
}

export async function submitInterview(tenantId, userId, id, responses = {}) {
  const a = load(tenantId, userId, id);
  if (a.stage !== 'interview') throw bad('Interview is not the current round.');
  const graded = [];
  let source = 'local';
  for (const q of a.paper.interview) {
    const k = a.key.interview[q.id];
    const g = await gradeInterview({ q: k.q, keyPoints: k.keyPoints }, responses[q.id] || '');
    if (g.source === 'claude') source = 'claude';
    graded.push({ id: q.id, q: k.q, focus: k.focus, ...g.data });
  }
  const answers = { ...a.answers, interview: responses, interviewResult: { graded, source } };
  const report = buildReport(a, answers);
  run('UPDATE mock_attempts SET stage = ?, answers = ?, report = ?, total = ?, finished_at = ? WHERE id = ?', 'done', S(answers), S(report), report.overall, now(), id);
  recordEvidence(tenantId, userId, a, report);
  const path = buildLearningPath(tenantId, userId, a.role_id, report);
  audit.append(tenantId, { id: userId, role: 'student' }, 'mockdrive.finish', id, { overall: report.overall, weak: report.weakTopics.map((w) => w.label) });
  return { report, learningItems: path.length };
}

/* ---------------- report ---------------- */
export function buildReport(a, answers) {
  const apt = answers.aptitudeResult;
  const mach = answers.machineResult || [];
  const intv = answers.interviewResult?.graded || [];
  const aptScore = apt.correct, machScore = round(mach.reduce((s, g) => s + g.marks, 0), 1);
  const intScore = round(intv.reduce((s, g) => s + g.score, 0) / Math.max(1, intv.length), 1);
  const overall = Math.round(((aptScore / 30) * 0.35 + (machScore / 20) * 0.4 + (intScore / 10) * 0.25) * 100);
  const weakTopics = [];
  apt.byTopic.filter((t) => t.correct / t.total < 0.5).forEach((t) => weakTopics.push({ round: 'Aptitude', skill: 'aptitude', label: t.label, detail: `${t.correct}/${t.total} correct` }));
  mach.filter((g) => g.marks < 7).forEach((g) => weakTopics.push({ round: 'Machine test', skill: 'dsa', label: `${g.pattern} (${g.title})`, detail: g.error ? g.error.split('\n')[0] : `${g.passed}/${g.total} tests passed` }));
  intv.filter((g) => g.score < 6).forEach((g) => weakTopics.push({ round: 'Interview', skill: g.focus, label: SKILL_MAP[g.focus]?.name || g.focus, detail: g.improve }));
  const lostMarks = [
    ...apt.byTopic.filter((t) => t.correct < t.total).map((t) => ({ round: 'Aptitude', where: t.label, lost: t.total - t.correct })),
    ...mach.filter((g) => g.marks < 10).map((g) => ({ round: 'Machine test', where: g.title, lost: round(10 - g.marks, 1) })),
    ...intv.filter((g) => g.score < 10).map((g) => ({ round: 'Interview', where: g.q.slice(0, 60), lost: 10 - g.score })),
  ].sort((x, y) => y.lost - x.lost);
  const weakSkills = [...new Set(weakTopics.map((w) => w.skill))];
  return {
    role: a.role_id, roleName: ROLE_MAP[a.role_id]?.name, overall,
    rounds: [
      { id: 'aptitude', label: 'Aptitude', score: aptScore, max: 30, byTopic: apt.byTopic },
      { id: 'machine', label: 'Machine test', score: machScore, max: 20, problems: mach.map(({ results, ...g }) => g) },
      { id: 'interview', label: 'Interview', score: intScore, max: 10, questions: intv, source: answers.interviewResult?.source },
    ],
    weakTopics, lostMarks: lostMarks.slice(0, 8), weakSkills,
    summary: weakSkills.length ? `Weak in ${weakSkills.map((s) => SKILL_MAP[s]?.name || s).join(' + ')}.` : 'Strong across all three rounds — book a real drive.',
  };
}

function recordEvidence(tenantId, userId, a, report) {
  const [apt, mach, intv] = report.rounds;
  const src = `Mock Drive · ${report.roleName}`;
  addEvidence(tenantId, userId, { skill_id: 'aptitude', kind: 'assessment', source: src, ref: a.id, score: round(apt.score / 30), level: 1 + (apt.score / 30) * 3.5, detail: { round: 'aptitude', score: apt.score, max: 30 } });
  addEvidence(tenantId, userId, { skill_id: 'dsa', kind: 'assessment', source: src, ref: a.id, score: round(mach.score / 20), level: 1 + (mach.score / 20) * 3.5, detail: { round: 'machine', score: mach.score, max: 20 } });
  if (mach.score >= 10) addEvidence(tenantId, userId, { skill_id: 'js', kind: 'assessment', source: `${src} (JavaScript solutions)`, ref: a.id, score: round(mach.score / 20), level: 1 + (mach.score / 20) * 3, detail: { round: 'machine' } });
  const byFocus = {};
  intv.questions.forEach((q) => { (byFocus[q.focus] ||= []).push(q.score); });
  for (const [skill, scores] of Object.entries(byFocus)) {
    const s = scores.reduce((x, y) => x + y, 0) / scores.length / 10;
    addEvidence(tenantId, userId, { skill_id: skill, kind: 'assessment', source: `${src} interview`, ref: a.id, score: round(s), level: 1 + s * 3.5, detail: { round: 'interview' } });
  }
  recompute(tenantId, userId);
}

/* ---------------- learning path ---------------- */
export function buildLearningPath(tenantId, userId, roleId, report) {
  run("DELETE FROM learning_items WHERE tenant_id = ? AND user_id = ? AND status = 'todo' AND source = 'mockdrive'", tenantId, userId);
  const st = states(tenantId, userId);
  const gapSkills = readiness(roleId, st).rows.filter((r) => !r.met).sort((x, y) => y.weight - x.weight).map((r) => r.skill);
  const targets = [...new Set([...(report?.weakSkills || []), ...gapSkills])].slice(0, 5);
  const items = [];
  const add = (it) => { const row = { id: uid('li_'), tenant_id: tenantId, user_id: userId, status: 'todo', source: 'mockdrive', created_at: now(), ...it, detail: S(it.detail || {}) }; insert('learning_items', row); items.push(row); };
  for (const skill of targets) {
    const s = SKILL_MAP[skill];
    if (!s) continue;
    add({ skill_id: skill, kind: 'practice', title: `${s.tasks[1]}`, detail: { resources: s.res, produces: 'Assessment evidence — pass the skill check (≥70%) to verify', why: report?.weakSkills?.includes(skill) ? 'Weak in your last mock drive' : `Gap for ${ROLE_MAP[roleId]?.name}` } });
    add({ skill_id: skill, kind: 'check', title: `Take the ${s.name} skill check`, detail: { produces: 'Verified state if you score ≥70%' } });
  }
  const proj = (PROJECTS[roleId] || []).find((p) => p.skills.some((k) => targets.includes(k))) || (PROJECTS[roleId] || [])[0];
  if (proj) add({ skill_id: proj.skills.find((k) => targets.includes(k)) || proj.skills[0], kind: 'project', title: `Mini project: ${proj.title}`, detail: { desc: proj.desc, steps: proj.steps, skills: proj.skills, produces: 'Repository evidence — link the repo when done, then pass Prove-it' } });
  add({ skill_id: null, kind: 'retake', title: 'Retake the Mock Drive', detail: { produces: 'New assessment evidence; compare with your last report' } });
  return items;
}

/* ---------------- skill check (practice → verifiable evidence) ---------------- */
export function skillCheckPaper(skillId) {
  const s = SKILL_MAP[skillId];
  if (!s) throw bad('Unknown skill');
  const mcq = (QUIZ[skillId] || []).map((q, i) => ({ id: `m${i}`, q: q.q, options: q.options }));
  const iq = Object.values(INTERVIEW).flat().find((q) => q.focus === skillId);
  return { skill: skillId, name: s.name, mcq, open: iq ? { id: 'o1', q: iq.q } : null };
}

export async function gradeSkillCheck(tenantId, userId, skillId, answers = {}) {
  const quiz = QUIZ[skillId] || [];
  let pts = 0, max = quiz.length;
  const review = quiz.map((q, i) => { const ok = answers[`m${i}`] === q.a; if (ok) pts++; return { id: `m${i}`, ok, answer: q.a }; });
  let open = null;
  const iq = Object.values(INTERVIEW).flat().find((q) => q.focus === skillId);
  if (iq) {
    const g = await gradeInterview(iq, answers.o1 || '');
    open = { ...g.data, source: g.source };
    pts += (g.data.score / 10) * 2; max += 2;
  }
  const score = max ? round(pts / max) : 0;
  addEvidence(tenantId, userId, { skill_id: skillId, kind: 'assessment', source: `${SKILL_MAP[skillId].name} skill check`, ref: uid('sc_'), score, level: 1 + score * 3.5, detail: { review, open } });
  recompute(tenantId, userId);
  run("UPDATE learning_items SET status = 'done', done_at = ? WHERE tenant_id = ? AND user_id = ? AND skill_id = ? AND kind IN ('check','practice') AND status = 'todo'", now(), tenantId, userId, skillId);
  audit.append(tenantId, { id: userId, role: 'student' }, 'skillcheck.submit', skillId, { score });
  return { score, verified: score >= 0.7, review, open };
}

export const history = (tenantId, userId) =>
  all("SELECT id, role_id, total, stage, created_at, finished_at FROM mock_attempts WHERE tenant_id = ? AND user_id = ? ORDER BY created_at DESC", tenantId, userId);
export const latestReport = (tenantId, userId) => {
  const r = get("SELECT report FROM mock_attempts WHERE tenant_id = ? AND user_id = ? AND stage = 'done' ORDER BY finished_at DESC LIMIT 1", tenantId, userId);
  return r ? J(r.report) : null;
};
export { PROBLEM_MAP };
