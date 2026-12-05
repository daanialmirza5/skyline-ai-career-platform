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

const st = await call('x', 'GET', '/api/status');
ok(st.status === 200, `status: graph=${st.data.graph?.engine} automation=${st.data.automation?.provider} ai=${st.data.ai}`);
const tenants = (await call('x', 'GET', '/api/tenants')).data;
ok(tenants.length === 2, `tenants: ${tenants.map((t) => `${t.code}(${t.students})`).join(', ')}`);

// ---------- student ----------
await call('stu', 'POST', '/api/auth/login', { userId: 'hit_hero_rahul' });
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

// ---------- officer ----------
await call('off', 'POST', '/api/auth/login', { userId: 'hit_officer' });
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
const lev = (await call('off', 'GET', '/api/officer/graph/leverage')).data;
ok(lev.rows?.length, `graph leverage (${lev.engine}): ${lev.rows.slice(0, 3).map((x) => x.name).join(', ')}`);

// ---------- tenant isolation (leak tests) ----------
ok((await call('off', 'GET', '/api/officer/students/mce_hero_sneha')).status === 404, 'HIT officer cannot read a Meridian student (404)');
ok((await call('off', 'POST', '/api/officer/students/mce_s001/attest', { skill: 'python', note: 'cross-tenant attempt' })).status === 404, 'HIT officer cannot attest a Meridian student (404)');
await call('off2', 'POST', '/api/auth/login', { userId: 'mce_officer' });
const mceDrives = (await call('off2', 'GET', '/api/officer/drives')).data;
ok(!mceDrives.some((d) => d.company === 'Orionsoft'), 'Meridian officer does not see Horizon drives');
ok((await call('off2', 'GET', `/api/officer/drives/${orb.id}`)).status === 404, 'Meridian officer cannot open a Horizon drive (404)');

// ---------- recruiter ----------
await call('rec', 'POST', '/api/auth/login', { userId: 'hit_rec1' });
const sr = (await call('rec', 'POST', '/api/recruiter/search', { skills: ['python', 'sql', 'dsa'], minState: 'verified' })).data;
ok(sr.results?.length > 0, `recruiter search (${sr.engine}): ${sr.results.length} results · top: ${sr.results[0]?.name} — ${sr.results[0]?.reasons[0]}`);
const cand = (await call('rec', 'GET', `/api/recruiter/candidate/${sr.results[0].id}`)).data;
ok(cand.skills?.every((s) => ['verified', 'evidence_linked'].includes(s.state)), 'recruiter sees only verified / evidence-linked skills');
await call('rec2', 'POST', '/api/auth/login', { userId: 'hit_rec2' });
ok((await call('rec2', 'POST', '/api/recruiter/search', { skills: ['python'] })).status === 403, 'unapproved recruiter blocked (403)');
console.log(process.exitCode ? '\nSOME CHECKS FAILED' : '\nALL CHECKS PASSED');
