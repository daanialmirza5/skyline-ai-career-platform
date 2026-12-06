// Unit tests for the core engines (run: npm test). Uses an in-memory database.
process.env.DB_FILE = ':memory:';
import test from 'node:test';
import assert from 'node:assert/strict';

const { open, run, get } = await import('../src/db.js');
open(':memory:');
const { derive, VALIDITY_DAYS } = await import('../src/skills.js');
const { aptitudePaper } = await import('../src/aptitude.js');
const { evaluate, validateRules } = await import('../src/eligibility.js');
const { impactRatios } = await import('../src/fairness.js');
const audit = await import('../src/audit.js');
const { parseDriveEmailLocal } = await import('../src/agents.js');
const { findFunctions, coherence, gradeLocal } = await import('../src/proveit.js');
const { analyseRepos } = await import('../src/evidence.js');
const { gradeProblem } = await import('../src/coding.js');

const iso = (daysAgo) => new Date(Date.now() - daysAgo * 86400000).toISOString();

test('skill states: no proof never verifies', () => {
  assert.equal(derive([{ kind: 'claim', level: 4, observed_at: iso(1) }]).state, 'claimed');
  assert.equal(derive([{ kind: 'repo', ref: 'a/b', level: 2, observed_at: iso(5) }]).state, 'observed');
  assert.equal(derive([{ kind: 'repo', ref: 'a/b', observed_at: iso(5) }, { kind: 'certificate', ref: 'c', observed_at: iso(9) }]).state, 'evidence_linked');
  assert.equal(derive([{ kind: 'assessment', score: 0.65, ref: 'x', observed_at: iso(2) }]).state, 'observed', 'assessment < 70% is not strong');
  assert.equal(derive([{ kind: 'assessment', score: 0.8, ref: 'x', observed_at: iso(2) }]).state, 'verified');
  assert.equal(derive([{ kind: 'proveit', score: 0.9, ref: 'p', observed_at: iso(VALIDITY_DAYS + 5) }]).state, 'expired', 'old proof expires');
});

test('aptitude: 30 questions, unique per student, reproducible per seed', () => {
  const a = aptitudePaper('t:s1:1'), b = aptitudePaper('t:s2:1'), a2 = aptitudePaper('t:s1:1');
  assert.equal(a.questions.length, 30);
  assert.notDeepEqual(a.questions, b.questions);
  assert.deepEqual(a.questions, a2.questions);
  for (const q of a.questions) { assert.equal(q.options.length, 4); assert.ok(a.key[q.id].a >= 0 && a.key[q.id].a < 4); assert.equal(new Set(q.options).size, 4); }
});

test('eligibility: plain-language reasons and validation', () => {
  const rules = validateRules([{ field: 'cgpa', op: '>=', value: 7 }, { field: 'backlogs', op: '<=', value: 0 }, { field: 'branch', op: 'in', value: ['CSE', 'IT'] }, { field: 'skill', skill: 'sql', op: 'state>=', value: 'evidence_linked' }]);
  const ok = evaluate(rules, { cgpa: 7.4, backlogs: 0, branch: 'CSE', skills: { sql: 'verified' } });
  assert.equal(ok.eligible, true);
  const no = evaluate(rules, { cgpa: 6.9, backlogs: 0, branch: 'MECH', skills: { sql: 'expired' } });
  assert.equal(no.eligible, false);
  assert.equal(no.results.filter((r) => !r.pass).length, 3);
  assert.match(no.results[0].explain, /CGPA >= 7 — you: 6.9/);
  assert.throws(() => validateRules([{ field: 'salary', op: '>=', value: 1 }]));
});

test('fairness: four-fifths rule flags only meaningful groups', () => {
  const apps = [...Array(20)].map((_, i) => ({ gender: 'M', selected: i < 10 })).concat([...Array(20)].map((_, i) => ({ gender: 'F', selected: i < 6 })), [{ gender: 'X', selected: false }]);
  const r = impactRatios(apps, ['gender']);
  assert.equal(r.flags.length, 1);
  assert.equal(r.flags[0].group, 'F');
  assert.equal(r.byDimension.gender.find((g) => g.group === 'X').small, true);
});

test('audit chain detects tampering', () => {
  run("INSERT INTO tenants (id, name) VALUES ('tA', 'A')");
  for (let i = 0; i < 5; i++) audit.append('tA', { id: 'u1', role: 'officer' }, 'test.action', `e${i}`, { i });
  assert.equal(audit.verify('tA').ok, true);
  run("UPDATE audit SET data = '{\"i\":99}' WHERE tenant_id = 'tA' AND seq = 3");
  const v = audit.verify('tA');
  assert.equal(v.ok, false);
  assert.equal(v.brokenAt, 3);
});

test('drive email parser extracts the drive', () => {
  const x = parseDriveEmailLocal(`From: HR <campus@orionsoft.example>\nWe are hiring for the role: Associate Software Engineer, CTC 6.5 LPA.\nEligibility: minimum 6.5 CGPA, no active backlogs, CSE / IT branches.\nRounds: aptitude, coding, HR.\nAvailable on 12 January 2027 or 14 Jan 2027.\nRegards,\nOrionsoft`);
  assert.equal(x.company, 'Orionsoft');
  assert.equal(x.ctc, 6.5);
  assert.deepEqual(x.dates, ['2027-01-12', '2027-01-14']);
  assert.equal(x.eligibility.cgpa, 6.5);
  assert.equal(x.eligibility.noBacklogs, true);
  assert.deepEqual(x.eligibility.branches, ['CSE', 'IT']);
});

test('prove-it: finds functions, scores coherence and grades', () => {
  const code = 'import x from "y";\nexport function totalMarks(scores) {\n  let sum = 0;\n  for (const s of scores) sum += s;\n  return sum;\n}\n\ndef helper_value(a, b):\n    c = a + b\n    d = c * 2\n    return d\n    \n';
  const fns = findFunctions(code);
  assert.ok(fns.some((f) => f.name === 'totalMarks'));
  const coh = coherence([...Array(12)].map((_, i) => ({ commit: { author: { date: iso(i * 3) } } })));
  assert.ok(coh.score >= 0.99);
  const f = fns.find((x) => x.name === 'totalMarks');
  const ch = { fn: 'totalMarks', snippet: f.body, questions: [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }], coherence: coh };
  const good = gradeLocal(ch, { code: f.body.replace('let sum = 0;', '// reject bad input\n  if (!Array.isArray(scores)) throw new TypeError("scores must be an array");\n  let sum = 0;'), answers: { q1: 'totalMarks loops over scores and adds each value into sum, then returns the sum of all scores to the caller.', q2: 'The report module calls totalMarks with the scores array; a wrong sum would show students wrong totals everywhere.', q3: 'The hardest part was handling empty scores and non-numeric values, I added validation and tests so totalMarks stays correct for every batch.' } });
  assert.equal(good.pass, true);
  assert.equal(gradeLocal(ch, { code: f.body, answers: {} }).pass, false);
});

test('github analysis maps languages and topics to skills', () => {
  const evs = analyseRepos([{ name: 'shop-api', full_name: 'u/shop-api', html_url: 'https://github.com/u/shop-api', fork: false, topics: ['express', 'postgres'], description: 'REST API', size: 3000, language: 'JavaScript', pushed_at: iso(3) }], { 'shop-api': { JavaScript: 9000, Dockerfile: 600 } });
  const skills = new Set(evs.map((e) => e.skill_id));
  for (const s of ['js', 'docker', 'node', 'sql', 'apis']) assert.ok(skills.has(s), s);
});

test('sandbox grades code and blocks escapes', async () => {
  const ok = await gradeProblem('first-unique', 'function solve(s){ const c={}; for(const ch of s) c[ch]=(c[ch]||0)+1; for(let i=0;i<s.length;i++) if(c[s[i]]===1) return i; return -1; }');
  assert.equal(ok.marks, 10);
  const evil = await gradeProblem('first-unique', 'function solve(){ return this.constructor.constructor("return process")().pid }');
  assert.equal(evil.passed, 0);
});

test('verifiable credential: Ed25519 eddsa-jcs-2022 issue, verify, tamper-detect', async () => {
  const { addEvidence, recompute } = await import('../src/skills.js');
  const vc = await import('../src/credentials.js');
  run("INSERT INTO tenants (id, name, config) VALUES ('tC', 'Cred College', '{}')");
  run("INSERT INTO users (id, tenant_id, role, name, email) VALUES ('sC', 'tC', 'student', 'Asha', 'asha@c.example')");
  addEvidence('tC', 'sC', { skill_id: 'python', kind: 'proveit', score: 0.9, level: 3, source: 'Prove-it · repo', ref: 'p1' });
  recompute('tC', 'sC');
  const cred = vc.issue('tC', 'sC', 'python');
  assert.deepEqual(cred.type, ['VerifiableCredential', 'OpenBadgeCredential']);
  assert.equal(cred.proof.cryptosuite, 'eddsa-jcs-2022');
  assert.equal(vc.verifyCredential(cred).valid, true);
  const forged = JSON.parse(JSON.stringify(cred)); forged.credentialSubject.achievement.name = 'Rust';
  assert.equal(vc.verifyCredential(forged).valid, false);
  assert.throws(() => vc.issue('tC', 'sC', 'java'));
  assert.match(vc.issuerProfile('tC').verificationMethod[0].publicKeyMultibase, /^z6Mk/);
});

test('passwords: scrypt hash + verify + policy', async () => {
  const { hashPassword, verifyPassword, passwordProblem } = await import('../src/auth.js');
  const h = hashPassword('Campus2027');
  assert.ok(verifyPassword('Campus2027', h));
  assert.ok(!verifyPassword('campus2027', h));
  assert.ok(passwordProblem('short1'));
  assert.equal(passwordProblem('LongEnough9'), null);
});

test('tenant isolation in the data layer', () => {
  run("INSERT INTO tenants (id, name) VALUES ('tB', 'B')");
  run("INSERT INTO users (id, tenant_id, role, name) VALUES ('sB', 'tB', 'student', 'Other college student')");
  assert.equal(get('SELECT * FROM users WHERE id = ? AND tenant_id = ?', 'sB', 'tA'), undefined);
});
