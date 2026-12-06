// End-to-end API walkthrough against a running server: node tests/api.smoke.mjs [baseUrl]
const BASE = process.argv[2] || 'http://localhost:3100';
const jar = {};
async function call(who, method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(jar[who] ? { Cookie: jar[who] } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie');
  if (sc) jar[who] = sc.split(';')[0];
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data };
}
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) process.exitCode = 1; };
const PW = process.env.DEMO_PASSWORD || 'Skyline@2026';
const EMAIL = { hit_hero_rahul: 'rahul.sharma@students.hit.example', hit_officer: 'tpo@hit.example', mce_officer: 'tpo@mce.example', hit_rec1: 'talent@kestrelsystems.example', hit_rec2: 'hr@nimbusanalytics.example', hit_hod: 'hod.cse@hit.example', uni_admin: 'registrar@metrotech.example' };
const login = (who, id) => call(who, 'POST', '/api/auth/login', { email: EMAIL[id], password: PW });

const st = await call('x', 'GET', '/api/status');
ok(st.status === 200, `status: graph=${st.data.graph?.engine} automation=${st.data.automation?.provider} ai=${st.data.ai}`);
const tenants = (await call('x', 'GET', '/api/tenants')).data;
ok(tenants.colleges.length === 2 && tenants.demo.accounts.length >= 10, `tenants: ${tenants.colleges.map((t) => `${t.code}(${t.students})`).join(', ')} · ${tenants.demo.accounts.length} demo accounts`);

// ---------- authentication ----------
ok((await call('bad', 'POST', '/api/auth/login', { email: EMAIL.hit_officer, password: 'wrong-password1' })).status === 401, 'wrong password rejected (401)');
ok((await call('anon', 'GET', '/api/me/profile')).status === 401, 'unauthenticated API call rejected (401)');
const su = await call('new', 'POST', '/api/auth/signup', { joinCode: 'HIT-2027', name: 'Test Student', email: `test.${Date.now()}@students.hit.example`, password: 'Campus2027', branch: 'IT', cgpa: 7.1 });
ok(su.status === 200 && su.data.role === 'student', 'student sign-up with college join code');
ok((await call('new2', 'POST', '/api/auth/signup', { joinCode: 'WRONG', name: 'X Y', email: 'x@y.example', password: 'Campus2027' })).status === 400, 'invalid join code rejected');

// ---------- student ----------
await login('stu', 'hit_hero_rahul');
let p = (await call('stu', 'GET', '/api/me/profile')).data;
ok(p.user?.name === 'Rahul Sharma', `student profile: ${p.skills.length} skills, readiness ${p.readiness.pct}%`);
const md = (await call('stu', 'POST', '/api/me/mock', { roleId: 'backend' })).data;
ok(md.paper?.aptitude?.length === 30 && md.paper.machine.length === 2, `mock drive started: 30 aptitude Qs, problems ${md.paper.machine.map((m) => m.id)}`);
const aptAnswers = Object.fromEntries(md.paper.aptitude.map((q, i) => [q.id, i % 3]));
const a1 = (await call('stu', 'POST', `/api/me/mock/${md.id}/aptitude`, { answers: aptAnswers })).data;
ok(a1.stage === 'machine', `aptitude graded: ${a1.correct}/${a1.total}`);
const SOL = {
  'two-sum': 'function solve(nums, target){ const m=new Map(); for(let i=0;i<nums.length;i++){ if(m.has(target-nums[i])) return [m.get(target-nums[i]), i]; m.set(nums[i], i);} }',
  'valid-parentheses': "function solve(s){ const st=[]; const p={')':'(',']':'[','}':'{'}; for(const c of s){ if('([{'.includes(c)) st.push(c); else if(st.pop()!==p[c]) return false;} return st.length===0; }",
  'first-unique': 'function solve(s){ const c={}; for(const ch of s) c[ch]=(c[ch]||0)+1; for(let i=0;i<s.length;i++) if(c[s[i]]===1) return i; return -1; }',
  'max-subarray': 'function solve(n){ let best=n[0], cur=0; for(const x of n){ cur=Math.max(x, cur+x); best=Math.max(best,cur);} return best; }',
  'longest-unique': 'function solve(s){ const seen=new Map(); let l=0, best=0; for(let r=0;r<s.length;r++){ if(seen.has(s[r]) && seen.get(s[r])>=l) l=seen.get(s[r])+1; seen.set(s[r], r); best=Math.max(best, r-l+1);} return best; }',
  'merge-intervals': 'function solve(iv){ iv=[...iv].sort((a,b)=>a[0]-b[0]); const out=[]; for(const [s,e] of iv){ if(out.length && s<=out[out.length-1][1]) out[out.length-1][1]=Math.max(out[out.length-1][1],e); else out.push([s,e]); } return out; }',
  'count-islands': "function solve(g){ g=g.map(r=>[...r]); let n=0; const dfs=(i,j)=>{ if(i<0||j<0||i>=g.length||j>=g[0].length||g[i][j]!=='1') return; g[i][j]='0'; dfs(i+1,j);dfs(i-1,j);dfs(i,j+1);dfs(i,j-1); }; for(let i=0;i<g.length;i++) for(let j=0;j<g[0].length;j++) if(g[i][j]==='1'){ n++; dfs(i,j);} return n; }",
};
const run1 = (await call('stu', 'POST', '/api/me/run', { problemId: md.paper.machine[0].id, code: SOL[md.paper.machine[0].id] })).data;
ok(run1.results?.every((x) => x.pass), `sample run in sandbox: ${run1.results?.length} samples pass (${run1.ms} ms)`);
const codes = Object.fromEntries(md.paper.machine.map((m, i) => [m.id, i === 0 ? SOL[m.id] : 'function solve(){ return 0 }']));
const m1 = (await call('stu', 'POST', `/api/me/mock/${md.id}/machine`, { codes })).data;
ok(m1.stage === 'interview', `machine test graded: ${m1.marks}/20`);
const responses = Object.fromEntries(md.paper.interview.map((q) => [q.id, 'I would design it with a clear schema, an index on the lookup key, caching with redis, a token bucket rate limit, proper status codes, logging and monitoring, and tests. For example in my project I measured latency before and after adding the index and it dropped a lot.']));
const i1 = (await call('stu', 'POST', `/api/me/mock/${md.id}/interview`, { responses })).data;
ok(i1.report?.overall >= 0, `report: overall ${i1.report.overall}% · ${i1.report.summary} · ${i1.learningItems} learning items`);
const sc = (await call('stu', 'GET', '/api/me/skillcheck/sql')).data;
const scAns = { m0: 1, m1: 1, o1: 'SQL databases have a fixed schema with relations and transactions, strong consistency; NoSQL gives flexible schema and horizontal scale. I choose based on the data model, transaction needs and how it must scale.' };
const scr = (await call('stu', 'POST', '/api/me/skillcheck/sql', { answers: scAns })).data;
ok(typeof scr.score === 'number', `SQL skill check: score ${scr.score} → verified=${scr.verified}`);
p = (await call('stu', 'GET', '/api/me/profile')).data;
ok(p.skills.find((s) => s.skill === 'sql')?.state, `SQL state now: ${p.skills.find((s) => s.skill === 'sql')?.label}`);
const drives = (await call('stu', 'GET', '/api/me/drives')).data;
ok(drives.length >= 3, `drives with explained eligibility: ${drives.map((d) => `${d.company}=${d.decision.eligible ? 'eligible' : 'not eligible'}`).join(', ')}`);
const notElig = drives.find((d) => !d.decision.eligible);
if (notElig) {
  const ap = await call('stu', 'POST', `/api/me/drives/${notElig.id}/appeal`, { reason: 'My revaluation result is pending and should raise my CGPA above the cut-off.' });
  ok(ap.status === 200, `appeal filed for ${notElig.company} (${notElig.decision.results.filter((x) => !x.pass).map((x) => x.text).join('; ')})`);
}
const elig = drives.find((d) => d.decision.eligible);
if (elig) ok((await call('stu', 'POST', `/api/me/drives/${elig.id}/apply`)).status === 200, `applied to ${elig.company}`);
ok((await call('stu', 'GET', '/api/me/resume')).data.user?.name === 'Rahul Sharma', 'one-click resume generated from evidence');
ok((await call('stu', 'GET', '/api/officer/dashboard')).status === 403, 'student blocked from officer API (403)');
const comp = (await call('stu', 'GET', '/api/me/companies')).data;
ok(comp.companies?.length >= 3, `target companies: ${comp.companies.slice(0, 3).map((c) => `${c.company} ${c.match}% (gap: ${c.gap.slice(0, 2).map((g) => g.name).join(', ')})`).join(' · ')}`);
const verifiedSkill = (await call('stu', 'GET', '/api/me/profile')).data.skills.find((s) => s.state === 'verified');
if (verifiedSkill) {
  const vcr = await call('stu', 'POST', '/api/me/credentials', { skill: verifiedSkill.skill });
  ok(vcr.status === 200 && vcr.data.proof?.cryptosuite === 'eddsa-jcs-2022', `credential issued for ${verifiedSkill.name} (${vcr.data.type?.join(', ')})`);
  const v1 = (await call('anon', 'POST', '/api/public/verify-credential', { credential: vcr.data })).data;
  ok(v1.valid === true, `public verification: signature ${v1.signature} · issuer ${v1.issuer}`);
  const tampered = JSON.parse(JSON.stringify(vcr.data)); tampered.credentialSubject.name = 'Someone Else';
  const v2 = (await call('anon', 'POST', '/api/public/verify-credential', { credential: tampered })).data;
  ok(v2.valid === false && v2.signature === 'invalid', 'tampered credential fails verification');
}
ok((await call('stu', 'POST', '/api/me/credentials', { skill: 'llm' })).status >= 400, 'cannot issue a credential for an unverified skill');

// ---------- officer ----------
await login('off', 'hit_officer');
const dash = (await call('off', 'GET', '/api/officer/dashboard')).data;
ok(dash.kpis?.placementRate?.value > 0, `dashboard: placement ${dash.kpis.placementRate.value}% · coverage ${dash.kpis.verifiedCoverage.value}% · closure ${dash.kpis.gapClosure.value}% · pending ${dash.pending}`);
const gap = (await call('off', 'GET', '/api/officer/agents/skillgap')).data;
ok(gap.alerts?.length > 0, `skill-gap agent: ${gap.jdsAnalysed} JDs · alerts: ${gap.alerts.map((a) => `${a.name} ${a.demand}%/${a.coverage}%`).join(', ')}`);
const tp = (await call('off', 'POST', '/api/officer/agents/skillgap/propose', { skill: gap.alerts[0].skill })).data;
ok(tp.id, `training proposal queued: ${tp.title || tp.id}`);
const pr = (await call('off', 'GET', '/api/officer/agents/predict?refresh=1')).data;
ok(pr.forecast > 0, `predictor: forecast ${pr.forecast}% · at-risk ${pr.atRiskCount} · AUC ${pr.model.auc} · acc ${pr.model.accuracy}`);
const email = `From: Priya Nair <campus@orionsoft.example>\nSubject: Campus drive — Associate Software Engineer\n\nDear T&P team,\nWe at Orionsoft would like to visit your campus to hire for the role: Associate Software Engineer, with a CTC of 6.5 LPA.\nEligibility: minimum 6.5 CGPA, no active backlogs, CSE / IT / AIML.\nRounds: aptitude test, coding round, technical interview, HR.\nWe are available on 12 January 2027 or 14 Jan 2027.\nRegards,\nPriya Nair\nTalent Acquisition, Orionsoft`;
const de = (await call('off', 'POST', '/api/officer/agents/drive-email', { text: email })).data;
ok(de.proposal?.id && de.slot?.date === '2027-01-14', `email agent: ${de.extracted.company}, ${de.extracted.ctc} LPA, dates ${de.extracted.dates} → slot ${de.slot.date} ${de.slot.slot} (12 Jan full)`);
const ap = (await call('off', 'GET', '/api/officer/approvals?status=pending')).data;
ok(ap.length >= 3, `approval queue: ${ap.map((a) => a.kind).join(', ')}`);
const d1 = (await call('off', 'POST', `/api/officer/approvals/${de.proposal.id}`, { approve: true, note: 'Slot confirmed with recruiter' })).data;
ok(d1.result?.driveId, `drive approved → created ${d1.result.driveId} with rules v${d1.result.ruleVersion}`);
const dr = (await call('off', 'GET', '/api/officer/drives')).data;
const orb = dr.find((d) => d.company === 'Orbitron Labs');
const ev = (await call('off', 'POST', `/api/officer/drives/${orb.id}/evaluate`)).data;
ok(ev.total > 0, `Orbitron eligibility: ${ev.eligible}/${ev.total} · top failure: ${ev.topFailures[0]?.rule} · reproducible=${ev.sampleDecision?.identical}`);
const sl = (await call('off', 'POST', `/api/officer/drives/${orb.id}/shortlist`, { threshold: 45 })).data;
ok(sl.proposal?.id, `shortlist proposed: ${sl.candidates.filter((c) => c.propose).length}/${sl.candidates.length} · fairness flags ${sl.fairness.flags.length}`);
const sd = (await call('off', 'POST', `/api/officer/approvals/${sl.proposal.id}`, { approve: true })).data;
ok(sd.result?.shortlisted >= 0, `shortlist approved: ${sd.result.shortlisted} shortlisted · fairness ${sd.result.fairness}`);
const rv = (await call('off', 'PUT', `/api/officer/drives/${orb.id}/rules`, { rules: [{ field: 'cgpa', op: '>=', value: 6.8 }, { field: 'backlogs', op: '<=', value: 0 }, { field: 'branch', op: 'in', value: ['CSE', 'IT', 'AIML'] }] })).data;
ok(rv.version >= 2, `rules versioned: now v${rv.version}`);
const fair = (await call('off', 'GET', '/api/officer/fairness')).data;
ok(fair.length >= 2, `fairness: ${fair.map((f) => `${f.drive.company} ${f.ok ? 'OK' : `FLAG ${f.flags.map((x) => `${x.group}:${x.ratio}`).join('/')}`}`).join(' · ')}`);
const ob = (await call('off', 'POST', '/api/officer/outreach', { companyIds: ['hit_co10', 'hit_co11'], subject: 'Campus placements 2026–27 · {{company}}', body: 'Dear {{contact}}, {{college}} invites {{company}} to our 2026–27 campus placement season.' })).data;
ok(ob.queued === 2, `outreach queued via ${ob.provider}`);
const vf = (await call('off', 'GET', '/api/officer/audit/verify')).data;
ok(vf.ok, `audit chain intact: ${vf.count} entries · head ${vf.head?.slice(0, 12)}`);
const naac = (await call('off', 'GET', '/api/officer/reports/naac')).data;
ok(naac.placementRate > 0, `NAAC/NIRF report: ${naac.placed}/${naac.graduates} placed · median ${naac.medianCtc} LPA`);
const cr = (await call('off', 'GET', '/api/officer/reports/cohort')).data;
ok(cr.count > 100 && cr.mock.attempts > 50, `cohort report: ${cr.count} students · ${cr.mock.attempts} mock drives · avg aptitude ${cr.mock.rounds[0].avg}/30 · top weak: ${cr.mock.topWeak[0]?.topic}`);
const csv = await fetch(`${BASE}/api/officer/reports/cohort.csv`, { headers: { Cookie: jar.off } });
ok(csv.status === 200 && (await csv.text()).split('\n').length > 100, 'cohort report downloads as CSV (Excel)');
const aq = await call('off', 'POST', '/api/officer/mock-setup/aptitude', { q: 'A pipe fills a tank in 6 hours and another empties it in 12 hours. Both open: time to fill?', options: ['12 h', '6 h', '18 h', '9 h'], answer: 0, topic: 'work' });
ok(aq.status === 200, 'officer adds a custom aptitude question');
const badProb = await call('off', 'POST', '/api/officer/mock-setup/problems', { title: 'Sum of array', statement: 'Return the sum of all numbers in the array nums.', signature: 'function solve(nums)', level: 'easy', tests: [{ args: [[1, 2]], expected: 3 }, { args: [[5]], expected: 5 }, { args: [[]], expected: 0, hidden: true }], reference: 'function solve(nums){ return nums.length }' });
ok(badProb.status === 400, 'custom problem rejected when the reference solution fails its tests');
const goodProb = await call('off', 'POST', '/api/officer/mock-setup/problems', { title: 'Sum of array', statement: 'Return the sum of all numbers in the array nums.', signature: 'function solve(nums)', level: 'easy', tests: [{ args: [[1, 2]], expected: 3 }, { args: [[5]], expected: 5 }, { args: [[]], expected: 0, hidden: true }], reference: 'function solve(nums){ return nums.reduce((a,b)=>a+b,0) }' });
ok(goodProb.status === 200, `custom problem published after sandbox validation (${goodProb.data.tests} tests)`);
ok((await call('off', 'PUT', '/api/officer/mock-setup/topics', { disabled: ['clock', 'boats'] })).status === 200, 'officer disables aptitude topics');
const lev = (await call('off', 'GET', '/api/officer/graph/leverage')).data;
ok(lev.rows?.length, `graph leverage (${lev.engine}): ${lev.rows.slice(0, 3).map((x) => x.name).join(', ')}`);

// ---------- tenant isolation (leak tests) ----------
ok((await call('off', 'GET', '/api/officer/students/mce_hero_sneha')).status === 404, 'HIT officer cannot read a Meridian student (404)');
ok((await call('off', 'POST', '/api/officer/students/mce_s001/attest', { skill: 'python', note: 'cross-tenant attempt' })).status === 404, 'HIT officer cannot attest a Meridian student (404)');
await login('off2', 'mce_officer');
const mceDrives = (await call('off2', 'GET', '/api/officer/drives')).data;
ok(!mceDrives.some((d) => d.company === 'Orionsoft'), 'Meridian officer does not see Horizon drives');
ok((await call('off2', 'GET', `/api/officer/drives/${orb.id}`)).status === 404, 'Meridian officer cannot open a Horizon drive (404)');

// ---------- recruiter ----------
await login('rec', 'hit_rec1');
const sr = (await call('rec', 'POST', '/api/recruiter/search', { skills: ['python', 'sql', 'dsa'], minState: 'verified' })).data;
ok(sr.results?.length > 0, `recruiter search (${sr.engine}): ${sr.results.length} results · top: ${sr.results[0]?.name} — ${sr.results[0]?.reasons[0]}`);
const cand = (await call('rec', 'GET', `/api/recruiter/candidate/${sr.results[0].id}`)).data;
ok(cand.skills?.every((s) => ['verified', 'evidence_linked'].includes(s.state)), 'recruiter sees only verified / evidence-linked skills');
const rq = await call('rec', 'POST', '/api/recruiter/requirements', { title: 'Backend interns', roleId: 'backend', skills: ['node', 'sql'], minState: 'evidence_linked' });
ok(rq.status === 200, 'recruiter saves a requirement');
ok((await call('rec', 'POST', `/api/recruiter/candidate/${sr.results[0].id}/feedback`, { decision: 'shortlist', note: 'Strong SQL proof' })).status === 200, 'recruiter records shortlist feedback');
const sl2 = (await call('rec', 'GET', '/api/recruiter/shortlist')).data;
ok(sl2.candidates.length >= 1, `recruiter shortlist: ${sl2.candidates.length} candidate(s)`);

// ---------- hierarchical roles ----------
await login('hod', 'hit_hod');
const hd = (await call('hod', 'GET', '/api/dept/dashboard')).data;
ok(hd.scope === 'CSE department' && hd.branches.length === 1, `HOD dashboard scoped to ${hd.scope} (${hd.cohort} students)`);
const hs = (await call('hod', 'GET', '/api/dept/students')).data;
ok(hs.length > 0 && hs.every((s) => s.branch === 'CSE'), 'HOD sees only CSE students');
const nonCse = (await call('off', 'GET', '/api/officer/students?q=IT')).data.find((s) => s.branch === 'IT');
if (nonCse) ok((await call('hod', 'GET', `/api/dept/students/${nonCse.id}`)).status === 404, 'HOD cannot open a student from another department');
ok((await call('hod', 'GET', '/api/officer/approvals')).status === 403, 'HOD cannot act on the officer approval queue (403)');
await login('uni', 'uni_admin');
const uo = (await call('uni', 'GET', '/api/university/overview')).data;
ok(uo.colleges?.length === 2 && !JSON.stringify(uo).includes('hero_rahul'), `university overview: ${uo.colleges.map((c) => `${c.code} ${c.placementRate}%`).join(', ')} · aggregates only`);
ok((await call('uni', 'GET', '/api/officer/students')).status === 403, 'university admin cannot read student-level data (403)');

await login('rec2', 'hit_rec2');
ok((await call('rec2', 'POST', '/api/recruiter/search', { skills: ['python'] })).status === 403, 'unapproved recruiter blocked (403)');
console.log(process.exitCode ? '\nSOME CHECKS FAILED' : '\nALL CHECKS PASSED');
