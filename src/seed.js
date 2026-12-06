// Deterministic demo data for two colleges (tenants). All people and companies are FICTIONAL.
import { conn, run, insert, all, get, S, tx } from './db.js';
import { rng, uid, now, clamp, round, sigmoid, DAY } from './util.js';
import { addEvidence, recompute } from './skills.js';
import * as elig from './eligibility.js';
import * as audit from './audit.js';
import { ROLES, ROLE_MAP, SKILL_MAP, INTERVIEW } from '../public/js/data.js';
import { impactRatios } from './fairness.js';
import { hashPassword } from './auth.js';

const R = rng('skyline-campus-seed-v1');
const iso = (d) => new Date(d).toISOString();
const ago = (days) => iso(Date.now() - days * DAY);
const dateOnly = (s) => s.slice(0, 10);

const FIRST_M = ['Aarav', 'Rohan', 'Karan', 'Aditya', 'Vivek', 'Siddharth', 'Arjun', 'Yash', 'Omkar', 'Pranav', 'Nikhil', 'Harsh', 'Tanmay', 'Sahil', 'Ishaan', 'Kunal', 'Varun', 'Aniket', 'Rahul', 'Mihir', 'Ayaan', 'Faizan', 'Imran', 'Zaid', 'Tejas', 'Atharva', 'Soham', 'Abhishek', 'Manish', 'Deepak'];
const FIRST_F = ['Ananya', 'Sneha', 'Priya', 'Riya', 'Shruti', 'Pooja', 'Neha', 'Aisha', 'Sana', 'Tanvi', 'Isha', 'Kavya', 'Mrunal', 'Sakshi', 'Divya', 'Nidhi', 'Aditi', 'Payal', 'Zoya', 'Fatima', 'Gauri', 'Ketaki', 'Rutuja', 'Simran', 'Bhavna'];
const LAST = ['Sharma', 'Patil', 'Deshmukh', 'Kulkarni', 'Joshi', 'Shaikh', 'Khan', 'Iyer', 'Nair', 'Gupta', 'Mehta', 'Jadhav', 'Pawar', 'Shinde', 'More', 'Rao', 'Reddy', 'Singh', 'Ansari', 'Chavan', 'Gaikwad', 'Bhosale', 'Desai', 'Naik', 'Verma', 'Pillai', 'Fernandes', "D'Souza", 'Kamble', 'Mishra'];
const BRANCHES = [['CSE', 0.32], ['IT', 0.24], ['AIML', 0.2], ['ENTC', 0.15], ['MECH', 0.09]];
const CATS = [['General', 0.45], ['OBC', 0.3], ['SC', 0.12], ['ST', 0.05], ['EWS', 0.08]];
const ROLE_BY_BRANCH = { CSE: ['sde', 'backend', 'fullstack', 'ai_ml'], IT: ['fullstack', 'frontend', 'data_analyst', 'backend'], AIML: ['ai_ml', 'data_sci', 'data_analyst'], ENTC: ['sde', 'devops', 'cyber'], MECH: ['data_analyst', 'devops'] };
const weighted = (pairs) => { let x = R(); for (const [v, w] of pairs) { if ((x -= w) <= 0) return v; } return pairs[0][0]; };

const COMPANIES = ['Kestrel Systems', 'Nimbus Analytics', 'Orbitron Labs', 'Quanta Fintech', 'Vertex AI Works', 'Bluefin Cloud', 'Lumen Retail Tech', 'Arcadia Health Digital', 'Saffron Payments', 'Tidewater Logistics', 'Peregrine Security', 'Monsoon Media', 'Granite Infra Services', 'Helix Biotech IT', 'Cobalt Mobility', 'Northstar Consulting', 'Pixelforge Studios', 'Indus Edtech', 'Aurora Energy Systems', 'Zenith Insurance Tech', 'Banyan Agritech', 'Coral Telecom', 'Summit Banking Software', 'Polaris Automation'];
const CERTS = { java: 'NPTEL — Programming in Java', python: 'NPTEL — Joy of Computing using Python', sql: 'Oracle — Database Foundations', ml: 'NPTEL — Introduction to Machine Learning', cloud: 'AWS Cloud Practitioner (practice)', dsa: 'NPTEL — Programming, Data Structures and Algorithms', networking: 'Cisco — Introduction to Networks', security: 'Cisco — Introduction to Cybersecurity', dataviz: 'Microsoft — Power BI Data Analyst (practice)', docker: 'Docker — Getting Started', git: 'GitHub Foundations (practice)', html_css: 'freeCodeCamp — Responsive Web Design', js: 'freeCodeCamp — JavaScript Algorithms', react: 'Meta — React Basics', pandas: 'Kaggle — Pandas', stats: 'NPTEL — Introduction to Probability & Statistics' };

export function reset() {
  const d = conn();
  for (const t of ['credentials', 'recruiter_feedback', 'coding_custom', 'aptitude_custom', 'universities', 'proveit', 'interview_bank', 'snapshots', 'alumni', 'jds', 'outbox', 'access_log', 'audit', 'approvals', 'decisions', 'applications', 'drives', 'companies', 'rule_versions', 'learning_items', 'mock_attempts', 'skill_state', 'evidence', 'users', 'tenants']) d.exec(`DELETE FROM ${t}`);
}

function makeStudent(tenantId, code, i, fixed = {}) {
  const gender = fixed.gender || (R.chance(0.42) ? 'F' : 'M');
  const first = fixed.first || R.pick(gender === 'F' ? FIRST_F : FIRST_M);
  const last = fixed.last || R.pick(LAST);
  const branch = fixed.branch || weighted(BRANCHES);
  const ability = fixed.ability ?? R.normal(0, 1);
  const cgpa = fixed.cgpa ?? round(clamp(7.25 + 0.75 * ability + R.normal(0, 0.45), 5.2, 9.8), 2);
  const backlogs = fixed.backlogs ?? (cgpa < 6.5 && R.chance(0.45) ? R.int(1, 3) : R.chance(0.05) ? 1 : 0);
  const target = fixed.target || R.pick(ROLE_BY_BRANCH[branch]);
  const id = fixed.id || `${code.toLowerCase()}_s${String(i).padStart(3, '0')}`;
  const email = `${first.toLowerCase()}.${last.toLowerCase().replace(/[^a-z]/g, '')}${i}@students.${code.toLowerCase()}.example`;
  const mockScore = fixed.mockScore ?? Math.round(clamp(55 + 14 * ability + R.normal(0, 9), 18, 96));
  insert('users', {
    id, tenant_id: tenantId, role: 'student', name: `${first} ${last}`, email, branch, year: 4, gender, category: fixed.category || weighted(CATS), cgpa, backlogs,
    target_role: target, consent: S({ github: true, leetcode: true, recruiterVisible: R.chance(0.92), analytics: true, notices: true, at: ago(120) }),
    flags: S({ mockScore, learning: round(clamp(0.45 + 0.2 * ability + R.normal(0, 0.2), 0, 1)) }), created_at: ago(400),
  });
  return { id, ability, branch, target, mockScore, handle: `${first.toLowerCase()}${last.toLowerCase().replace(/[^a-z]/g, '').slice(0, 4)}${R.int(10, 99)}` };
}

function seedEvidence(tenantId, s) {
  const role = ROLE_MAP[s.target];
  const skills = new Set([...role.reqs.map((r) => r.skill), 'git', 'aptitude', R.pick(['java', 'cpp', 'python']), ...(R.chance(0.4) ? ['oop'] : [])]);
  for (const sk of skills) {
    const req = role.reqs.find((r) => r.skill === sk);
    const a = s.ability + R.normal(0, 0.8) + (sk === 'sql' ? -0.45 : 0) + (['docker', 'llm', 'cloud', 'systemdesign'].includes(sk) ? -0.7 : 0);
    const knows = sigmoid(0.9 + a * 1.4) > R();
    if (!knows && R.chance(0.6)) continue;
    const lvl = clamp(Math.round((2.2 + a * 0.9 + R.normal(0, 0.5)) * 2) / 2, 1, 5);
    addEvidence(tenantId, s.id, { skill_id: sk, kind: 'claim', source: 'Self-declared on profile', level: lvl, observed_at: ago(R.int(150, 400)) });
    if (!knows) continue;
    const codeSkill = ['python', 'js', 'typescript', 'java', 'cpp', 'react', 'node', 'html_css', 'apis', 'pandas', 'ml', 'dl', 'llm', 'docker', 'sql', 'dataviz', 'mobile'].includes(sk);
    if (codeSkill && R.chance(0.62)) {
      const repo = `${s.handle}/${sk.replace('_', '-')}-${R.pick(['project', 'lab', 'app', 'practice', 'mini-project'])}`;
      addEvidence(tenantId, s.id, { skill_id: sk, kind: 'repo', source: `github.com/${repo}`, ref: repo, level: clamp(lvl - 0.5, 1, 4), observed_at: ago(R.int(20, 300)), detail: { seeded: true } });
      if (R.chance(0.45)) addEvidence(tenantId, s.id, { skill_id: sk, kind: 'repo', source: `github.com/${s.handle}/${R.pick(['college', 'hackathon', 'capstone'])}-${sk.replace('_', '-')}`, ref: `${s.handle}/second-${sk}`, level: clamp(lvl - 0.5, 1, 4), observed_at: ago(R.int(20, 300)), detail: { seeded: true } });
    }
    if (CERTS[sk] && R.chance(0.33)) addEvidence(tenantId, s.id, { skill_id: sk, kind: 'certificate', source: CERTS[sk], ref: `cert-${sk}`, level: clamp(lvl, 1, 4), observed_at: ago(R.int(30, 330)) });
    if (sk === 'dsa' && R.chance(0.5)) { const solved = Math.max(5, Math.round(120 + 110 * a + R.normal(0, 40))); addEvidence(tenantId, s.id, { skill_id: 'dsa', kind: 'leetcode', source: `leetcode.com/u/${s.handle}`, ref: s.handle, level: solved >= 250 ? 4 : solved >= 120 ? 3 : solved >= 40 ? 2 : 1, observed_at: ago(R.int(5, 60)), detail: { solved, seeded: true } }); }
    // strong evidence → verified (some of it stale → expired)
    const p = sigmoid(-0.6 + a * 1.5);
    if (R() < p) {
      const stale = R.chance(0.07);
      const kind = R.chance(0.55) ? 'assessment' : R.chance(0.8) ? 'proveit' : 'mentor';
      addEvidence(tenantId, s.id, { skill_id: sk, kind, source: kind === 'assessment' ? `${SKILL_MAP[sk].name} skill check` : kind === 'proveit' ? 'Prove-it · own repository' : 'Mentor attestation · T&P cell', ref: uid('sx_'), score: round(clamp(0.72 + R() * 0.25, 0, 1)), level: clamp(lvl, 2, 5), observed_at: stale ? ago(R.int(380, 520)) : ago(R.int(10, 200)) });
    }
  }
  // previous mock drive → aptitude + dsa assessment evidence
  addEvidence(tenantId, s.id, { skill_id: 'aptitude', kind: 'assessment', source: 'Mock Drive (Oct 2026)', ref: `mock-${s.id}`, score: round(clamp(s.mockScore / 100 + R.normal(0, 0.08), 0.1, 1)), level: 1 + (s.mockScore / 100) * 3.5, observed_at: ago(R.int(40, 70)) });
  recompute(tenantId, s.id);
}

let DEMO_HASH = null;
const demoHash = () => (DEMO_HASH ||= hashPassword(process.env.DEMO_PASSWORD || 'Skyline@2026'));
const DEMO_FLAGS = S({ demo: true });

function seedTenant(t) {
  insert('tenants', { id: t.id, name: t.name, city: t.city, code: t.code, university_id: 'u_metro', config: S({ blackout: t.blackout || [], joinCode: `${t.code}-2027` }), created_at: ago(500) });
  const code = t.code.toLowerCase();
  const officer = { id: `${code}_officer`, name: t.officer, role: 'officer' };
  insert('users', { id: officer.id, tenant_id: t.id, role: 'officer', name: t.officer, email: `tpo@${code}.example`, title: 'Training & Placement Officer', password_hash: demoHash(), flags: DEMO_FLAGS, created_at: ago(500) });
  insert('users', { id: `${code}_hod`, tenant_id: t.id, role: 'dept', name: t.hod[0], email: `hod.${t.hod[1].toLowerCase()}@${code}.example`, title: `Head of Department · ${t.hod[1]}`, dept_branch: t.hod[1], password_hash: demoHash(), flags: DEMO_FLAGS, created_at: ago(500) });
  insert('users', { id: `${code}_rec1`, tenant_id: t.id, role: 'recruiter', name: t.recruiters[0][0], org: t.recruiters[0][1], email: `talent@${t.recruiters[0][1].toLowerCase().replace(/\W+/g, '')}.example`, title: 'Campus Talent Lead', approved: 1, password_hash: demoHash(), flags: DEMO_FLAGS, created_at: ago(60) });
  insert('users', { id: `${code}_rec2`, tenant_id: t.id, role: 'recruiter', name: t.recruiters[1][0], org: t.recruiters[1][1], email: `hr@${t.recruiters[1][1].toLowerCase().replace(/\W+/g, '')}.example`, title: 'HR Business Partner', approved: 0, password_hash: demoHash(), flags: DEMO_FLAGS, created_at: ago(3) });

  const students = [];
  if (t.hero) {
    const h = t.hero;
    insert('users', { id: h.id, tenant_id: t.id, role: 'student', name: h.name, email: h.email, branch: h.branch, year: 4, gender: h.gender, category: 'General', cgpa: h.cgpa, backlogs: 0, target_role: h.target, consent: S({ github: false, leetcode: false, recruiterVisible: true, analytics: true, notices: true, at: ago(10) }), flags: S({ hero: true, demo: true }), password_hash: demoHash(), created_at: ago(400) });
    h.claims.forEach(([sk, lvl]) => addEvidence(t.id, h.id, { skill_id: sk, kind: 'claim', source: 'Self-declared on profile', level: lvl, observed_at: ago(90) }));
    addEvidence(t.id, h.id, { skill_id: 'java', kind: 'certificate', source: 'NPTEL — Programming in Java', ref: 'cert-java', level: 2.5, observed_at: ago(200) });
    addEvidence(t.id, h.id, { skill_id: 'sql', kind: 'lab', source: 'DBMS lab record (Sem 5)', ref: 'lab-dbms', level: 2, observed_at: ago(210) });
    recompute(t.id, h.id);
  }
  for (let i = 1; i <= t.students; i++) { const s = makeStudent(t.id, t.code, i); seedEvidence(t.id, s); students.push(s); }
  // past mock drives (Oct–Nov 2026) for ~65% of the batch → cohort reports, per-round averages, weak topics
  const APT_TOPICS = ['Time & work', 'Probability', 'Speed, time & distance', 'Permutation & combination', 'Clocks', 'Compound interest', 'Number series'];
  const PATTERNS = [['Dynamic programming (Kadane)', 'Maximum Subarray Sum'], ['Sliding window', 'Longest Substring Without Repeats'], ['Graph BFS/DFS', 'Number of Islands'], ['Sorting', 'Merge Intervals']];
  for (const s of students) {
    if (!R.chance(0.65)) continue;
    const role = ROLE_MAP[s.target];
    const q = clamp(s.mockScore / 100 + R.normal(0, 0.06), 0.1, 0.98);
    const apt = Math.round(clamp(q + R.normal(0, 0.08), 0.15, 1) * 30), mach = Math.round(clamp(q + R.normal(0, 0.12), 0, 1) * 20 * 2) / 2, intv = Math.round(clamp(q + R.normal(0, 0.1), 0.1, 1) * 10 * 10) / 10;
    const overall = Math.round(((apt / 30) * 0.35 + (mach / 20) * 0.4 + (intv / 10) * 0.25) * 100);
    const weakTopics = [];
    if (apt < 20) R.shuffle(APT_TOPICS).slice(0, apt < 14 ? 2 : 1).forEach((label) => weakTopics.push({ round: 'Aptitude', skill: 'aptitude', label, detail: '0/2 correct' }));
    if (mach < 14) { const [pat, title] = R.pick(PATTERNS); weakTopics.push({ round: 'Machine test', skill: 'dsa', label: `${pat} (${title})`, detail: 'hidden tests failed' }); }
    if (intv < 6) { const focus = R.pick(role.reqs.slice(0, 4)).skill; weakTopics.push({ round: 'Interview', skill: focus, label: SKILL_MAP[focus].name, detail: 'missed key points' }); }
    if (R.chance(0.45)) weakTopics.push({ round: 'Interview', skill: 'sql', label: 'SQL & Databases', detail: 'joins and indexing unclear' });
    const weakSkills = [...new Set(weakTopics.map((w) => w.skill))];
    const report = { role: s.target, roleName: role.name, overall, rounds: [{ id: 'aptitude', label: 'Aptitude', score: apt, max: 30 }, { id: 'machine', label: 'Machine test', score: mach, max: 20 }, { id: 'interview', label: 'Interview', score: intv, max: 10 }], weakTopics, weakSkills, lostMarks: [], summary: weakSkills.length ? `Weak in ${weakSkills.map((k) => SKILL_MAP[k]?.name).join(' + ')}.` : 'Strong across all rounds.' };
    const when = ago(R.int(25, 60));
    insert('mock_attempts', { id: uid('md_'), tenant_id: t.id, user_id: s.id, role_id: s.target, seed: `seed:${s.id}`, stage: 'done', paper: '{}', key: '{}', answers: '{}', report: S(report), total: overall, created_at: when, finished_at: when });
  }

  // alumni (last batch, with outcomes) — training data for the placement model
  const AR = rng(`alumni:${t.id}`);
  for (let i = 0; i < 240; i++) {
    const a = AR.normal(0, 1);
    const readiness = clamp(50 + 18 * a + AR.normal(0, 12), 5, 98), mock = clamp(55 + 15 * a + AR.normal(0, 10), 10, 98), learning = clamp(0.5 + 0.2 * a + AR.normal(0, 0.2), 0, 1);
    const cgpa = clamp(7.2 + 0.7 * a + AR.normal(0, 0.5), 5.1, 9.8), backlogs = cgpa < 6.4 && AR.chance(0.5) ? AR.int(1, 3) : 0;
    const hs = AR.chance(0.08);
    const z = -3.1 + 3.4 * (readiness / 100) + 2.6 * (mock / 100) + 0.9 * learning + 0.8 * ((cgpa - 7) / 1.5) - 1.2 * (backlogs > 0) + AR.normal(0, 0.35);
    const placed = !hs && AR() < sigmoid(z) ? 1 : 0;
    const branch = weighted(BRANCHES);
    insert('alumni', { id: uid('al_'), tenant_id: t.id, batch: 2026, branch, gender: AR.chance(0.42) ? 'F' : 'M', category: weighted(CATS), cgpa: round(cgpa), backlogs, readiness: round(readiness, 1), mock: round(mock, 1), learning: round(learning), placed, ctc: placed ? round(clamp(Math.exp(AR.normal(1.65, 0.35)) * (branch === 'MECH' ? 0.8 : 1), 3, 28), 1) : null, company: placed ? AR.pick(COMPANIES) : null, higher_studies: hs ? 1 : 0 });
  }

  // companies + outreach history
  COMPANIES.forEach((c, i) => insert('companies', { id: `${t.code.toLowerCase()}_co${i}`, tenant_id: t.id, name: c, sector: R.pick(['Product', 'Services', 'Fintech', 'Analytics', 'Health-tech', 'Edtech', 'Cloud']), contact: `${R.pick(FIRST_F.concat(FIRST_M))} ${R.pick(LAST)}`, email: `campus@${c.toLowerCase().replace(/\W+/g, '')}.example`, status: i < 6 ? 'engaged' : 'new', created_at: ago(200) }));

  // drives: completed + upcoming, each with a versioned ruleset
  const mk = (company, roleId, date, slot, ctc, rules, status, rounds) => {
    const ruleset = `drive:${company.toLowerCase().replace(/\W+/g, '-')}-${date}`;
    const v = elig.saveVersion(t.id, ruleset, rules, officer);
    const id = `${t.code.toLowerCase()}_dr_${company.toLowerCase().replace(/\W+/g, '').slice(0, 8)}_${date.slice(5).replace('-', '')}`;
    insert('drives', { id, tenant_id: t.id, company, role_id: roleId, title: ROLE_MAP[roleId].name, ctc, date, slot, venue: R.pick(['Seminar Hall A', 'Main Auditorium', 'Lab Block 3']), rounds: S(rounds), status, ruleset, rule_version_id: v.id, source: 'officer', created_by: officer.name, created_at: ago(30) });
    return { id, roleId, date };
  };
  const done1 = mk('Kestrel Systems', 'sde', '2026-11-18', 'morning', 7.5, [{ field: 'cgpa', op: '>=', value: 7 }, { field: 'backlogs', op: '<=', value: 0 }, { field: 'branch', op: 'in', value: ['CSE', 'IT', 'AIML', 'ENTC'] }], 'completed', ['aptitude', 'coding', 'technical', 'hr']);
  const done2 = mk('Nimbus Analytics', 'data_analyst', '2026-12-02', 'afternoon', 5.2, [{ field: 'cgpa', op: '>=', value: 6.5 }, { field: 'backlogs', op: '<=', value: 1 }], 'completed', ['aptitude', 'sql test', 'hr']);
  const up1 = mk('Orbitron Labs', 'backend', '2027-01-12', 'morning', 8, [{ field: 'cgpa', op: '>=', value: 7 }, { field: 'backlogs', op: '<=', value: 0 }, { field: 'branch', op: 'in', value: ['CSE', 'IT', 'AIML'] }, { field: 'skill', skill: 'sql', op: 'state>=', value: 'evidence_linked' }], 'scheduled', ['aptitude', 'coding', 'technical', 'hr']);
  mk('Quanta Fintech', 'fullstack', '2027-01-12', 'afternoon', 9, [{ field: 'cgpa', op: '>=', value: 7.5 }, { field: 'backlogs', op: '<=', value: 0 }, { field: 'mock', op: '>=', value: 60 }], 'scheduled', ['coding', 'technical', 'hr']);
  mk('Vertex AI Works', 'ai_ml', '2027-01-20', 'morning', 12, [{ field: 'cgpa', op: '>=', value: 7.5 }, { field: 'branch', op: 'in', value: ['CSE', 'AIML'] }, { field: 'skill', skill: 'python', op: 'state>=', value: 'verified' }, { field: 'mock', op: '>=', value: 65 }], 'scheduled', ['coding', 'ml case study', 'hr']);
  mk('Bluefin Cloud', 'devops', '2027-02-03', 'morning', 7, [{ field: 'cgpa', op: '>=', value: 6.5 }, { field: 'skill', skill: 'linux', op: 'state>=', value: 'observed' }], 'scheduled', ['aptitude', 'technical', 'hr']);

  // applications: completed drives with outcomes; Orbitron applicants awaiting AI shortlist
  const stu = all("SELECT id, cgpa, backlogs, branch, gender, category FROM users WHERE tenant_id = ? AND role = 'student' AND id NOT LIKE '%hero%'", t.id);
  const ab = Object.fromEntries(students.map((s) => [s.id, s.ability]));
  const apply = (drive, pool, n, outcome) => R.shuffle(pool).slice(0, n).forEach((u) => {
    const status = outcome ? outcome(u) : 'applied';
    insert('applications', { id: uid('app_'), tenant_id: t.id, drive_id: drive.id, user_id: u.id, status, match: null, reasons: S([]), created_at: ago(R.int(3, 20)), updated_at: now() });
  });
  // Completed drives: Kestrel's outcomes pass the four-fifths check; Nimbus carries a gender skew the monitor must catch.
  const outcomes = (drive, pool, n, bias, accept) => {
    for (let attempt = 0; attempt < 400; attempt++) {
      const picked = R.shuffle(pool).slice(0, n).map((u) => { const z = (ab[u.id] || 0) + R.normal(0, 0.6) - bias(u); return { u, status: z > 1.0 ? 'selected' : z > 0.05 ? 'shortlisted' : 'not_shortlisted' }; });
      const fair = impactRatios(picked.map((p) => ({ ...p.u, selected: p.status !== 'not_shortlisted' })));
      if (accept(fair) || attempt === 399) { picked.forEach((p) => insert('applications', { id: uid('app_'), tenant_id: t.id, drive_id: drive.id, user_id: p.u.id, status: p.status, match: null, reasons: S([]), created_at: ago(R.int(25, 40)), updated_at: ago(R.int(5, 20)) })); return; }
    }
  };
  outcomes(done1, stu.filter((u) => u.cgpa >= 7 && u.backlogs === 0 && u.branch !== 'MECH'), 70, () => 0, (f) => f.ok);
  outcomes(done2, stu.filter((u) => u.cgpa >= 6.5 && u.backlogs <= 1), 60, (u) => (u.gender === 'F' ? 0.75 : 0), (f) => f.flags.length > 0 && f.flags.every((x) => x.dim === 'gender'));
  apply(up1, stu.filter((u) => ['CSE', 'IT', 'AIML'].includes(u.branch)), 64);

  // a pending student appeal on the Orbitron drive
  const appellant = stu.find((u) => u.cgpa >= 6.85 && u.cgpa < 7 && u.backlogs === 0 && ['CSE', 'IT', 'AIML'].includes(u.branch));
  if (appellant) {
    const a = get('SELECT name FROM users WHERE id = ?', appellant.id);
    insert('approvals', { id: uid('ap_'), tenant_id: t.id, kind: 'appeal', title: `Eligibility appeal: ${a.name} · Orbitron Labs`, agent: 'student', payload: S({ driveId: up1.id, userId: appellant.id, company: 'Orbitron Labs' }), explanation: S({ summary: `Failed "CGPA >= 7" with ${appellant.cgpa}. Student says: "My Sem 7 revaluation result (expected CGPA 7.08) is due on 5 Jan. Requesting provisional eligibility."`, rule: 'Rule v1 · CGPA >= 7', confidence: null }), status: 'pending', created_at: ago(1) });
  }

  // industry JD corpus (global, shared by all tenants — public market signal)
  if (!get('SELECT id FROM jds WHERE tenant_id IS NULL LIMIT 1')) {
    const JR = rng('jds');
    for (let i = 0; i < 160; i++) {
      const days = JR.int(0, 179);
      const recent = days <= 90;
      const role = JR.pick(ROLES.filter((r) => r.id !== 'uiux'));
      const sk = new Set(role.reqs.filter((q) => JR() < 0.45 + q.w * 0.15).map((q) => q.skill));
      const boost = { docker: 0.42, llm: 0.38, cloud: 0.3, typescript: 0.22, systemdesign: 0.2, sql: 0.25 };
      for (const [k, p] of Object.entries(boost)) if (JR() < (recent ? p : p * 0.35)) sk.add(k);
      if (JR() < 0.5) sk.add('dsa');
      if (JR() < 0.35) sk.add('communication');
      const company = JR.pick(COMPANIES);
      const text = `${company} is hiring ${role.name} (freshers). Requirements: ${[...sk].map((k) => SKILL_MAP[k]?.name).join(', ')}.`;
      insert('jds', { id: uid('jd_'), tenant_id: null, company, title: `${role.name} — Graduate Engineer Trainee`, role_id: role.id, skills: S([...sk]), text, source: 'seeded industry sample', posted_at: ago(days) });
    }
  }

  // weekly coverage snapshots (SQL bootcamp in week 5 shows before → after)
  const weeks = [...Array(8)].map((_, i) => dateOnly(ago((7 - i) * 7)));
  const sqlWeak = { CSE: [62, 61, 60, 58, 41, 33, 28, 25], IT: [55, 55, 53, 52, 40, 34, 31, 29], AIML: [58, 57, 57, 55, 47, 40, 36, 33], ENTC: [70, 70, 69, 68, 66, 64, 63, 61], MECH: [78, 78, 77, 77, 76, 75, 75, 74] };
  for (const [branch, series] of Object.entries(sqlWeak)) weeks.forEach((w, i) => insert('snapshots', { tenant_id: t.id, week: w, skill_id: 'sql', branch, coverage: round(100 - series[i] - 18, 1), weak: series[i] }));
  for (const sk of ['dsa', 'docker', 'python', 'llm']) for (const [branch] of BRANCHES) weeks.forEach((w, i) => { const base = sk === 'docker' ? 82 : sk === 'llm' ? 86 : sk === 'dsa' ? 48 : 40; insert('snapshots', { tenant_id: t.id, week: w, skill_id: sk, branch, coverage: round(100 - base - i * 0.8, 1), weak: round(base - i * 0.6 + R.normal(0, 1), 1) }); });

  // interview bank: approved defaults + 2 AI drafts waiting for officer review
  Object.entries(INTERVIEW).forEach(([roleId, qs]) => qs.forEach((q) => insert('interview_bank', { id: uid('iq_'), tenant_id: t.id, role_id: roleId, q: q.q, focus: q.focus, key_points: S(q.keyPoints), status: 'approved', source: 'curated', created_at: ago(90) })));
  [['backend', 'How would you make a REST endpoint idempotent so retries never create duplicate orders?', 'apis', ['idempotency key', 'retry', 'unique', 'store', 'response', 'duplicate']], ['sde', 'Explain how a hash map handles collisions and when lookups degrade from O(1).', 'dsa', ['hash', 'bucket', 'chaining', 'open addressing', 'load factor', 'resize']]]
    .forEach(([roleId, q, focus, kp]) => insert('interview_bank', { id: uid('iq_'), tenant_id: t.id, role_id: roleId, q, focus, key_points: S(kp), status: 'pending', source: 'ai-draft', created_at: ago(2) }));

  // outreach history with tracked replies
  const cos = all('SELECT * FROM companies WHERE tenant_id = ? LIMIT 6', t.id);
  cos.forEach((c, i) => insert('outbox', { id: uid('ob_'), tenant_id: t.id, kind: 'bulk_invite', to_email: c.email, to_name: c.contact, subject: `Campus placement invitation 2026–27 · ${t.name}`, body: `Dear ${c.contact}, ...`, status: i < 3 ? 'replied' : 'sent', provider: 'local-log', attempts: 1, reply: i < 3 ? S({ from: c.email, text: i === 2 ? 'We regret we have no openings this cycle.' : 'Interested — please share available slots in January.', intent: i === 2 ? 'declined' : 'interested', at: ago(12 - i) }) : null, ref: c.id, created_at: ago(20), sent_at: ago(20) }));
  audit.append(t.id, { id: 'system', role: 'system' }, 'tenant.seeded', t.id, { students: t.students + (t.hero ? 1 : 0) });
}

export function seed({ force = false } = {}) {
  conn();
  if (!force && get('SELECT id FROM tenants LIMIT 1')) return false;
  reset();
  tx(() => {
    insert('universities', { id: 'u_metro', name: 'Metropolitan Technical University', city: 'Mumbai', created_at: ago(900) });
    seedTenant({ id: 't_horizon', name: 'Horizon Institute of Technology', city: 'Mumbai', code: 'HIT', officer: 'Prof. Meera Iyer', hod: ['Dr. Kavita Rao', 'CSE'], recruiters: [['Ananya Rao', 'Kestrel Systems'], ['Vikram Shah', 'Nimbus Analytics']], students: 150, blackout: [{ from: '2027-02-15', to: '2027-02-24', label: 'Semester-end examinations' }],
      hero: { id: 'hit_hero_rahul', name: 'Rahul Sharma', email: 'rahul.sharma@students.hit.example', branch: 'CSE', gender: 'M', cgpa: 7.62, target: 'backend', claims: [['python', 3], ['sql', 3], ['java', 3], ['git', 2], ['dsa', 3], ['node', 2], ['apis', 2]] } });
    seedTenant({ id: 't_meridian', name: 'Meridian College of Engineering', city: 'Pune', code: 'MCE', officer: 'Dr. Arvind Kulkarni', hod: ['Dr. Nikhil Joshi', 'AIML'], recruiters: [['Farah Ansari', 'Saffron Payments'], ['Rohit Menon', 'Peregrine Security']], students: 140,
      hero: { id: 'mce_hero_sneha', name: 'Sneha Patil', email: 'sneha.patil@students.mce.example', branch: 'AIML', gender: 'F', cgpa: 8.1, target: 'ai_ml', claims: [['python', 4], ['ml', 3], ['pandas', 3], ['stats', 3], ['git', 2]] } });
    insert('users', { id: 'uni_admin', tenant_id: 't_horizon', role: 'university', name: 'Dr. S. Venkatesh', email: 'registrar@metrotech.example', title: 'Dean, Training & Placement · Metropolitan Technical University', university_id: 'u_metro', password_hash: demoHash(), flags: DEMO_FLAGS, created_at: ago(900) });
  });
  return true;
}
