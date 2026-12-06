import { $, $$, esc, api, toast, ring, stateChip, fmtDate, fmtDay, fmtTime, thinking, sourceBadge, drawer, modal, busy, download, heat, heatText, lineChart, safeUrl } from '../ui.js';
import { mountCampus } from '../scenes.js';
import { SKILLS, SKILL_MAP, ROLES, ROLE_MAP } from '../data.js';

const head = (eyebrow, title, lede, right = '') => `<header class="page-head"><div><p class="eyebrow">${eyebrow}</p><h1 class="h2">${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}</div>${right}</header>`;
const short = (n) => String(n).replace(/\s*\(.*\)/, '').replace('Data Structures & Algorithms', 'DSA').replace('Node.js & Express', 'Node').replace('Git & GitHub', 'Git').replace('SQL & Databases', 'SQL').replace('LLMs & Generative AI', 'GenAI').replace('Docker & Containers', 'Docker').replace('Machine Learning', 'ML').replace('System Design', 'Sys design').replace('REST APIs', 'APIs').replace('JavaScript', 'JS');
const tabs = (items, on) => `<div class="tabs">${items.map(([id, l]) => `<button class="tab ${id === on ? 'on' : ''}" data-tab="${id}">${l}</button>`).join('')}</div>`;
const pctTxt = (v) => (v == null ? '—' : `${v}`);

/* ===================== Dashboard ===================== */
const SERIES = ['#14b8a6', '#6366f1', '#f59e0b', '#ec4899', '#94a3b8'];
export async function dashboard(root, ctx, opt = {}) {
  const base = opt.base || '/api/officer';
  const d = await api(`${base}/dashboard`);
  if (!ctx.alive()) return;
  const k = d.kpis;
  const sqlCse = (d.sqlTrend.find((s) => s.branch === 'CSE') || d.sqlTrend[0])?.points || [];
  const m = d.mock;
  root.innerHTML = `${head(opt.dept ? `Department dashboard · ${esc(d.scope)}` : `T&P command centre · ${esc(d.tenant.name)}`, opt.dept ? `Your department, <em>with proof.</em>` : 'One view of <em>placement readiness.</em>', `${d.cohort} final-year students${opt.dept ? ` in ${esc(d.scope)}` : ''}. Every number is computed from evidence, not self-reported claims.`, d.pending ? `<a class="btn btn-primary" href="#/o/approvals">${d.pending} decision${d.pending === 1 ? '' : 's'} waiting →</a>` : '')}
    <div class="kpi-grid">${Object.values(k).map((x) => `<div class="card kpi-tile"><div class="lbl">${esc(x.label)}</div><div class="v">${pctTxt(x.value)}<small>${x.unit || (x.value == null ? '' : '%')}</small></div><div class="s">${esc(x.sub)}</div></div>`).join('')}</div>
    <div class="split" style="margin-top:22px">
      <section class="campus-stage" id="campus"><div class="hud"><div><p class="eyebrow" style="margin:0">Campus skyline · 3D</p><b>Verified skills by branch</b></div><span class="badge">tower height = % verified</span></div>
        <div class="legend"><span><i style="background:#fda4af"></i>&lt;15%</span><span><i style="background:#fed7aa"></i>15–30%</span><span><i style="background:#a7f3d0"></i>30–50%</span><span><i style="background:#2dd4bf"></i>50–70%</span><span><i style="background:#6366f1"></i>70%+</span><span>drag to orbit</span></div></section>
      <aside class="stack">
        <div class="card"><div class="card-title"><h3 class="h3">Mock drive results</h3><span class="small muted">${m.attempts} attempts</span></div>
          <div class="grid-3" style="gap:10px">${m.rounds.map((r) => `<div><span class="small muted">${esc(r.label)}</span><div style="font-size:24px;font-weight:800;letter-spacing:-.02em">${r.avg ?? '—'}<small class="muted" style="font-size:12px">/${r.max}</small></div></div>`).join('')}</div>
          <p class="label" style="margin:14px 0 6px">Top weak topics</p>
          <div class="bars">${m.topWeak.slice(0, 4).map((w) => `<div class="bar-row" style="grid-template-columns:minmax(0,1fr) 90px 44px"><span class="small">${esc(w.topic)}</span><span class="track"><i style="width:${w.pct}%;background:linear-gradient(90deg,#fda4af,#f97362)"></i></span><span class="val">${w.pct}%</span></div>`).join('') || '<span class="small muted">No mock drives yet.</span>'}</div></div>
        <div class="card"><div class="card-title"><h3 class="h3">Needs help first</h3><span class="small muted">lowest readiness</span></div>
          <ul class="list-plain">${d.needHelp.slice(0, 6).map((s) => `<li class="row" style="justify-content:space-between;flex-wrap:nowrap"><span><b style="font-size:14px">${esc(s.name)}</b><br><span class="small muted">${esc(s.branch)} · ${esc(ROLE_MAP[s.target]?.name || '')}${s.flags.atRisk ? ' · <span style="color:var(--primary);font-weight:650">mentor assigned</span>' : ''}</span></span><span class="badge">${s.readiness}%</span></li>`).join('')}</ul>
          ${opt.dept ? '' : '<a class="btn btn-sm" href="#/o/agents" style="margin-top:12px">Run placement predictor →</a>'}</div>
      </aside>
    </div>
    <div class="grid-2" style="margin-top:24px">
      <section class="card"><div class="card-title"><h3 class="h3">Weak-skill heatmap</h3><span class="mono small muted">% of branch NOT yet evidence-linked</span></div>
        <div class="table-wrap"><table class="matrix"><thead><tr><th>Skill</th>${d.branches.map((b) => `<th>${b}</th>`).join('')}</tr></thead><tbody>${d.matrix.map((m) => `<tr><td class="name">${esc(short(m.name))}</td>${d.branches.map((b) => { const v = m.branches[b]; return `<td style="background:${heat(v.weak, true)};color:${heatText(v.weak, true)}" title="${v.n} students · ${v.verified}% verified">${Math.round(v.weak)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>
      <section class="card"><div class="card-title"><h3 class="h3">Before vs after: SQL bootcamp</h3><span class="mono small muted">% weak in SQL, weekly</span></div>
        ${lineChart(d.sqlTrend.map((s, i) => ({ name: s.branch, points: s.points.map((p) => ({ y: p.weak })), color: SERIES[i % SERIES.length], bold: s.branch === 'CSE' || d.sqlTrend.length === 1 })), { labels: sqlCse.map((p) => p.week.slice(5)) })}
        <div class="chips" style="margin-top:10px">${d.sqlTrend.map((s, i) => `<span class="chip static sm"><i style="width:8px;height:8px;border-radius:50%;background:${SERIES[i % SERIES.length]};display:inline-block"></i>${s.branch}: ${s.points[0]?.weak}% → ${s.points.at(-1)?.weak}%</span>`).join('')}</div>
        <p class="small muted" style="margin-top:8px">${esc(sqlCse === (d.sqlTrend[0]?.points) && d.sqlTrend[0]?.branch !== 'CSE' ? d.sqlTrend[0].branch : 'CSE')} batch was ${sqlCse[0]?.weak}% weak in SQL. After the officer-approved workshop in week 5, the latest report shows ${sqlCse.at(-1)?.weak}%.</p></section>
    </div>
    ${d.recent.length ? `<section class="card" style="margin-top:22px"><div class="card-title"><h3 class="h3">Live activity</h3><a class="link-btn" href="#/o/trust">Full audit trail →</a></div>
      <table class="results-table"><tbody>${d.recent.map((a) => `<tr><td class="small muted">${fmtTime(a.ts)}</td><td><span class="badge">${esc(a.actor_role)}</span></td><td>${esc(a.action)}</td><td class="hash">#${a.seq} · ${esc(a.hash.slice(0, 12))}</td></tr>`).join('')}</tbody></table></section>` : ''}`;
  const scene = mountCampus($('#campus', root), d.matrix.map((m) => ({ ...m, short: short(m.name) })), d.branches);
  ctx.onLeave(() => scene.dispose());
}

/* ===================== AI agents ===================== */
const SAMPLE_EMAIL = `From: Priya Nair <campus@orionsoft.example>
Subject: Campus recruitment drive — Associate Software Engineer

Dear Training & Placement team,

We at Orionsoft would like to conduct a campus drive for the role: Associate Software Engineer, with a CTC of 6.5 LPA.

Eligibility: minimum 6.5 CGPA, no active backlogs, CSE / IT / AIML branches.
Selection rounds: aptitude test, coding round, technical interview and HR.

We are available on 12 January 2027 or 14 Jan 2027. Please confirm a slot.

Regards,
Priya Nair
Talent Acquisition, Orionsoft`;

export async function agents(root, ctx, tab = sessionStorage.getItem('sc.agentTab') || 'gap') {
  root.innerHTML = `${head('Agentic automation · human decides', 'Agents do the work. <em>You decide.</em>', 'Each agent explains its evidence, contributing factors and confidence. Anything that affects a student goes to your approval queue, and every action is logged.')}
    ${tabs([['gap', 'Industry skill-gap profiler'], ['predict', 'Placement predictor'], ['email', 'Drive scheduler (email)'], ['graph', 'Graph insight']], tab)}<div id="pane">${thinking('Agent working', '')}</div>`;
  $$('[data-tab]', root).forEach((b) => b.onclick = () => { sessionStorage.setItem('sc.agentTab', b.dataset.tab); agents(root, ctx, b.dataset.tab); });
  const pane = $('#pane', root);
  if (tab === 'gap') {
    const g = await api('/api/officer/agents/skillgap');
    if (!ctx.alive()) return;
    pane.innerHTML = `<div class="split"><section class="card"><div class="card-title"><h3 class="h3">Demand vs verified coverage</h3><span class="mono small muted">${g.jdsAnalysed} job posts (90 days) · ${g.cohort} final-years</span></div>
        <div class="bars">${g.rows.slice(0, 14).map((r) => `<div class="bar-row"><span>${esc(short(r.name))} ${r.trend > 3 ? `<span class="mono small" style="color:var(--orange)">▲${r.trend}</span>` : ''}</span><span class="track"><i style="width:${r.demand}%"></i><b style="left:${r.coverage}%"></b></span><span class="val">${r.demand}% / ${r.coverage}%</span></div>`).join('')}</div>
        <p class="small muted" style="margin-top:10px">Orange bar = % of recent job posts asking for the skill · blue marker = % of the batch with it verified.</p></section>
      <aside class="stack">${g.alerts.map((a) => `<div class="card"><p class="eyebrow">Alert · confidence ${Math.round(a.confidence * 100)}%</p><h3 class="h3" style="font-size:22px">${esc(a.name)}</h3><p class="small">${esc(a.message)}</p><p class="small muted">${esc(a.recommendation)}</p><button class="btn btn-ink btn-sm" data-train="${a.skill}">Propose training →</button></div>`).join('')}
        <form class="card" id="jdForm"><h3 class="h3" style="font-size:22px">Feed a real JD</h3><input class="input" name="company" placeholder="Company" style="margin:8px 0"><textarea class="input" name="text" placeholder="Paste a job description — the agent extracts the skills and adds it to the market signal" required></textarea><button class="btn btn-sm" style="margin-top:8px">Analyse JD</button></form></aside></div>`;
    $$('[data-train]', pane).forEach((b) => b.onclick = async () => { const o = await api('/api/officer/agents/skillgap/propose', { method: 'POST', body: { skill: b.dataset.train } }); toast(o.duplicate ? 'Already waiting in your approvals' : 'Proposal sent to approvals', 'ink'); ctx.refreshRail(); });
    $('#jdForm', pane).onsubmit = async (e) => { e.preventDefault(); const o = await api('/api/officer/jds', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast(`JD → ${esc(o.role)} · ${o.skills.map(esc).join(', ')}`, 'ink', 5000); agents(root, ctx, 'gap'); };
  }
  if (tab === 'predict') {
    const pr = await api('/api/officer/agents/predict');
    if (!ctx.alive()) return;
    if (pr.error) { pane.innerHTML = `<p class="muted">${esc(pr.error)}</p>`; return; }
    const m = pr.model;
    pane.innerHTML = `<div class="split"><section class="card"><div class="card-title"><h3 class="h3">At-risk students (${pr.atRiskCount})</h3><span class="mono small muted">predicted placement &lt; 50%</span></div>
        <div class="table-wrap"><table class="results-table"><thead><tr><th></th><th>Student</th><th>P(placed)</th><th>Main drivers</th></tr></thead><tbody>${pr.atRisk.slice(0, 40).map((s) => `<tr><td><input type="checkbox" data-risk="${s.id}" ${s.atRiskConfirmed ? 'disabled' : ''}></td><td><b>${esc(s.name)}</b><br><span class="small muted">${esc(s.branch)} · ${esc(ROLE_MAP[s.target]?.name || '')}${s.atRiskConfirmed ? ` · mentor: ${esc(s.mentor)}` : ''}</span></td><td class="mono">${Math.round(s.p * 100)}%</td><td class="small">${s.drivers.map((x) => `${esc(x.feature)} (${esc(String(x.value))})`).join(', ') || '—'}</td></tr>`).join('')}</tbody></table></div>
        <div class="row" style="margin-top:12px"><input class="input" id="mentor" placeholder="Mentor name (e.g. Prof. Desai)" style="max-width:260px"><button class="btn btn-ink btn-sm" id="propose">Propose mentors for selected →</button></div>
        <p class="small muted">No student is labelled "at-risk" until you approve. Students only see that a mentor was assigned.</p></section>
      <aside class="stack"><div class="card ink"><p class="eyebrow">Batch forecast</p><div class="row">${ring(pr.forecast, 110, 11)}<span class="small">Predicted placement rate for ${pr.cohort} final-year students</span></div></div>
        <div class="card"><p class="eyebrow">Model card</p><table class="compare-table"><tr><th>Model</th><td>Logistic regression (L2)</td></tr><tr><th>Trained on</th><td>${m.trainedOn} alumni, batch ${m.batch}</td></tr><tr><th>Holdout</th><td>${m.testedOn} records · AUC <b>${m.auc}</b> · accuracy ${Math.round(m.accuracy * 100)}%</td></tr><tr><th>Base rate</th><td>${Math.round(m.baseRate * 100)}% placed</td></tr></table>
          <p class="label" style="margin-top:10px">Coefficients (explainable)</p><div class="bars">${m.coefficients.map((c) => `<div class="bar-row" style="grid-template-columns:130px 1fr 50px"><span class="small">${esc(c.feature)}</span><span class="track"><i style="width:${Math.min(100, Math.abs(c.weight) * 22)}%;background:${c.weight < 0 ? 'var(--orange)' : 'var(--cobalt)'}"></i></span><span class="val">${c.weight}</span></div>`).join('')}</div>
          <button class="btn btn-sm" id="retrain" style="margin-top:10px">Retrain on latest outcomes</button></div></aside></div>`;
    $('#retrain', pane).onclick = async () => { await api('/api/officer/agents/predict?refresh=1'); toast('Model retrained', 'ink'); agents(root, ctx, 'predict'); };
    $('#propose', pane).onclick = async () => {
      const ids = $$('[data-risk]:checked', pane).map((c) => c.dataset.risk);
      if (!ids.length) return toast('Select students first', 'orange');
      await api('/api/officer/agents/predict/propose', { method: 'POST', body: { studentIds: ids, mentor: $('#mentor', pane).value || null } });
      toast('Proposal sent to approvals', 'ink'); ctx.refreshRail();
    };
  }
  if (tab === 'email') {
    pane.innerHTML = `<div class="split"><form class="card" id="emForm"><div class="card-title"><h3 class="h3">Recruiter email → proposed drive</h3><button type="button" class="btn btn-sm" id="sample">Load sample email</button></div>
        <textarea class="input" name="text" rows="14" placeholder="Paste a recruiter's email. With n8n, this arrives automatically from the T&P inbox (IMAP trigger)."></textarea>
        <button class="btn btn-primary" style="margin-top:12px">Read email & propose slot →</button></form><aside id="emOut" class="stack"><div class="card flat"><p class="small muted">The agent extracts company, role, CTC, eligibility and the dates offered, checks the calendar for clashes and exam blackouts, and proposes the first free slot for your approval.</p></div></aside></div>`;
    $('#sample', pane).onclick = () => { $('[name=text]', pane).value = SAMPLE_EMAIL; };
    $('#emForm', pane).onsubmit = async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type=submit],button:not([type])'); busy(btn, true, 'Reading email…');
      const o = await api('/api/officer/agents/drive-email', { method: 'POST', body: { text: e.target.text.value } }).finally(() => busy(btn, false));
      const x = o.extracted;
      $('#emOut', pane).innerHTML = `<div class="card"><div class="card-title"><h3 class="h3" style="font-size:22px">Extracted</h3>${sourceBadge(o.source)}</div><table class="compare-table"><tr><th>Company</th><td>${esc(x.company)}</td></tr><tr><th>Role</th><td>${esc(x.title || ROLE_MAP[x.roleId]?.name)} <span class="muted small">→ ${esc(ROLE_MAP[x.roleId]?.name)}</span></td></tr><tr><th>CTC</th><td>${x.ctc ? `${x.ctc} LPA` : '—'}</td></tr><tr><th>Eligibility</th><td>${[x.eligibility?.cgpa && `CGPA ≥ ${x.eligibility.cgpa}`, x.eligibility?.noBacklogs && 'No backlogs', x.eligibility?.branches?.join(' / ')].filter(Boolean).map(esc).join(' · ') || '—'}</td></tr><tr><th>Rounds</th><td>${(x.rounds || []).map(esc).join(' → ') || '—'}</td></tr><tr><th>Dates offered</th><td>${(x.dates || []).map(fmtDay).join(', ')}</td></tr></table></div>
        <div class="card ${o.slot.date ? 'ink' : 'orange'}"><p class="eyebrow">Slot reasoning</p><ul class="list-plain small">${o.slot.tried.map((t) => `<li>${t.ok ? '✓' : '✗'} ${fmtDay(t.date)} — ${esc(t.why)}</li>`).join('')}</ul>${o.proposal ? `<p class="small" style="margin-top:8px">Proposed <b>${fmtDay(o.slot.date)} · ${esc(o.slot.slot)}</b>. Waiting for your approval.</p><a class="btn btn-primary btn-sm" href="#/o/approvals">Review in approvals →</a>` : '<p class="small">No clash-free date — reply to the recruiter for new dates.</p>'}</div>`;
      ctx.refreshRail();
    };
  }
  if (tab === 'graph') {
    const g = await api('/api/officer/graph/leverage');
    if (!ctx.alive()) return;
    pane.innerHTML = `<section class="card"><div class="card-title"><h3 class="h3">Which skill should we train next?</h3><span class="badge ${g.engine === 'neo4j' ? 'cobalt' : ''}">${g.engine === 'neo4j' ? 'Cypher on Neo4j' : 'SQL graph fallback'}</span></div>
      <p class="small muted">Graph traversal over (Role)-[:REQUIRES]->(Skill)<-[:HAS_SKILL {verified}]-(Student). Ranked by roles unlocked × share of the cohort still unverified.</p>
      <table class="results-table"><thead><tr><th>Skill</th><th>Roles requiring it</th><th>Total weight</th><th>Verified in cohort</th></tr></thead><tbody>${g.rows.map((r) => `<tr><td><b>${esc(r.name)}</b></td><td class="mono">${r.roles}</td><td class="mono">${r.weight}</td><td><span class="mono">${r.verified}/${r.cohort}</span> <span class="small muted">(${r.coverage}%)</span></td></tr>`).join('')}</tbody></table></section>`;
  }
}

/* ===================== Approvals ===================== */
export async function approvals(root, ctx) {
  const list = await api('/api/officer/approvals');
  if (!ctx.alive()) return;
  const pending = list.filter((a) => a.status === 'pending'), done = list.filter((a) => a.status !== 'pending');
  const KIND = { training: 'Training', at_risk: 'At-risk mentoring', drive: 'Drive', shortlist: 'Shortlist', appeal: 'Appeal', fairness: 'Fairness flag', interview_q: 'Interview question', recruiter_request: 'Recruiter request' };
  const card = (a) => {
    const e = a.explanation || {}, p = a.payload || {};
    const extra = a.kind === 'shortlist' ? `<details><summary class="small" style="cursor:pointer">Candidates (${p.candidates.filter((c) => c.selected).length} proposed of ${p.candidates.length})</summary><table class="results-table"><tbody>${p.candidates.slice(0, 30).map((c) => `<tr><td>${c.selected ? '✓' : ''}</td><td><b>${esc(c.name)}</b></td><td class="mono">${c.match}%</td><td class="small">${(c.reasons || []).slice(0, 2).map(esc).join('; ')}</td></tr>`).join('')}</tbody></table></details>${e.fairnessPreview ? `<p class="small"><b>Fairness preview:</b> ${e.fairnessPreview.map(esc).join(' · ')}</p>` : ''}`
      : a.kind === 'at_risk' ? `<p class="small">${p.students.map((s) => `${esc(s.name)} (${Math.round(s.p * 100)}%)`).join(', ')}</p>` : '';
    return `<section class="card approval ${a.status !== 'pending' ? 'decided' : ''}">
      <div class="row" style="justify-content:space-between"><div class="row"><span class="badge orange">${KIND[a.kind] || a.kind}</span><span class="agent-tag">${esc(a.agent || '')}</span></div><span class="mono small muted">${fmtTime(a.created_at)}</span></div>
      <h3 class="h3" style="font-size:24px">${esc(a.title)}</h3>
      ${e.summary ? `<p class="small">${esc(e.summary)}</p>` : ''}
      ${e.factors?.length ? `<ul class="factors">${e.factors.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      ${e.recommendation ? `<p class="small"><b>Recommendation:</b> ${esc(e.recommendation)}</p>` : ''}
      ${e.model ? `<p class="mono small muted">${esc(e.model)}</p>` : ''}${e.rule ? `<p class="mono small muted">${esc(e.rule)}</p>` : ''}
      ${extra}
      ${e.confidence != null ? `<span class="mono small muted">confidence ${Math.round(e.confidence * 100)}%</span>` : ''}
      ${a.status === 'pending' ? `<div class="row"><input class="input" data-note="${a.id}" placeholder="Note (optional, saved to audit trail)" style="flex:1;min-width:200px;padding:9px 12px"><button class="btn btn-ink btn-sm" data-approve="${a.id}">${a.kind === 'appeal' ? 'Grant eligibility' : 'Approve'}</button><button class="btn btn-sm" data-reject="${a.id}">${a.kind === 'appeal' ? 'Decline appeal' : 'Reject'}</button></div>`
        : `<p class="small"><span class="badge ${a.status === 'approved' ? 'ok' : 'red'}">${a.status}</span> by ${esc(a.decided_by)} · ${fmtTime(a.decided_at)}${a.note ? ` — "${esc(a.note)}"` : ''}</p>`}
    </section>`;
  };
  root.innerHTML = `${head('Human-in-the-loop', 'Approval <em>queue.</em>', 'AI agents, students and recruiters propose. Only what you approve is executed, and both the proposal and your decision go into the hash-chained audit trail.')}
    <div class="stack">${pending.map(card).join('') || '<div class="card flat"><p class="muted">Nothing waiting. Run an agent to generate proposals.</p></div>'}</div>
    ${done.length ? `<h3 class="h3" style="margin:30px 0 14px">Decided (${done.length})</h3><div class="stack">${done.slice(0, 20).map(card).join('')}</div>` : ''}`;
  const act = async (id, approve, btn) => {
    busy(btn, true, approve ? 'Executing…' : 'Rejecting…');
    const out = await api(`/api/officer/approvals/${id}`, { method: 'POST', body: { approve, note: $(`[data-note="${id}"]`, root)?.value || '' } }).finally(() => busy(btn, false));
    toast(`${approve ? 'Approved' : 'Rejected'}${out.result ? ` · ${esc(Object.entries(out.result).map(([k, v]) => `${k}: ${v}`).join(', '))}` : ''}`, 'ink', 4500);
    ctx.refreshRail(); approvals(root, ctx);
  };
  $$('[data-approve]', root).forEach((b) => b.onclick = () => act(b.dataset.approve, true, b));
  $$('[data-reject]', root).forEach((b) => b.onclick = () => act(b.dataset.reject, false, b));
}

/* ===================== Drives & rules ===================== */
export async function drives(root, ctx) {
  const list = await api('/api/officer/drives');
  if (!ctx.alive()) return;
  const months = [...new Set(list.map((d) => d.date.slice(0, 7)))].sort();
  let mi = Math.max(0, months.indexOf(months.find((m) => m >= new Date().toISOString().slice(0, 7)) || months.at(-1)));
  const calendar = () => {
    const [y, m] = months[mi].split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)), start = (first.getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < start; i++) cells.push('<div class="day out"></div>');
    for (let dd = 1; dd <= days; dd++) {
      const iso = `${months[mi]}-${String(dd).padStart(2, '0')}`;
      const evs = list.filter((x) => x.date === iso);
      const block = iso >= '2027-02-15' && iso <= '2027-02-24';
      cells.push(`<div class="day ${block ? 'block' : ''}"><span class="n">${dd}</span>${evs.map((x) => `<span class="ev ${x.status === 'completed' ? 'done' : x.slot === 'afternoon' ? 'pm' : ''}" data-open="${x.id}" style="cursor:pointer">${esc(x.company)}</span>`).join('')}</div>`);
    }
    return `<div class="row" style="justify-content:space-between;margin-bottom:10px"><button class="btn btn-sm" id="prevM">←</button><b>${first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b><button class="btn btn-sm" id="nextM">→</button></div><div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="dow">${d}</div>`).join('')}${cells.join('')}</div><p class="mono small muted" style="margin-top:8px">ink = morning · blue = afternoon · grey = completed · hatched = exam blackout (no drives)</p>`;
  };
  root.innerHTML = `${head('Drive orchestration', 'One calendar. <em>Versioned rules.</em>', 'No more spreadsheet filters: eligibility rules are versioned config, every decision is reproducible, and clashes are blocked.', '<button class="btn btn-primary" id="newDrive">+ New drive</button>')}
    <div class="split"><section class="card" id="cal">${calendar()}</section>
    <aside class="stack">${list.map((d) => `<button class="skill-row" data-open="${d.id}"><span><b>${esc(d.company)}</b><small>${fmtDay(d.date)} · ${esc(d.title)} · rules v${d.ruleVersion}</small></span><span class="conf">${Object.entries(d.counts).map(([k, v]) => `${v} ${k.replace('_', ' ')}`).join(' · ') || 'no applicants'}</span><span class="badge ${d.status === 'completed' ? '' : 'ok'}">${esc(d.status)}</span></button>`).join('')}</aside></div>
    <div id="detail"></div>`;
  const bindCal = () => {
    $('#prevM', root).onclick = () => { mi = Math.max(0, mi - 1); $('#cal', root).innerHTML = calendar(); bindCal(); };
    $('#nextM', root).onclick = () => { mi = Math.min(months.length - 1, mi + 1); $('#cal', root).innerHTML = calendar(); bindCal(); };
    $$('#cal [data-open]', root).forEach((b) => b.onclick = () => detail(b.dataset.open));
  };
  bindCal();
  $$('aside [data-open]', root).forEach((b) => b.onclick = () => detail(b.dataset.open));
  $('#newDrive', root).onclick = async () => {
    const res = await modal(`<form><p class="eyebrow">New drive</p><h3 class="h3" style="margin-bottom:12px">Schedule a campus drive</h3><div class="stack" style="gap:10px">
      <input class="input" name="company" placeholder="Company" required><select class="input" name="roleId">${ROLES.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select>
      <div class="row" style="flex-wrap:nowrap"><input class="input" type="date" name="date" required><input class="input" name="ctc" placeholder="CTC (LPA)"></div>
      <div class="row" style="flex-wrap:nowrap"><input class="input" name="cgpa" placeholder="Min CGPA"><label class="small row" style="flex-wrap:nowrap"><input type="checkbox" name="noBacklogs" value="1"> no backlogs</label></div></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn btn-sm" data-v="cancel">Cancel</button><button type="button" class="btn btn-primary btn-sm" data-v="ok">Create</button></div></form>`);
    if (!res) return;
    await api('/api/officer/drives', { method: 'POST', body: { ...res.form, noBacklogs: !!res.form.noBacklogs } });
    toast('Drive scheduled · rules v1 saved', 'ink'); drives(root, ctx);
  };

  async function detail(id) {
    const box = $('#detail', root);
    box.innerHTML = thinking('Loading drive', '');
    const d = await api(`/api/officer/drives/${id}`);
    const v = d.versions[0];
    const ruleRow = (r = {}) => `<div class="rule"><select class="input" data-f>${Object.entries(d.fields).map(([k, f]) => `<option value="${k}" ${r.field === k ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}</select>
      <select class="input" data-op>${['>=', '<=', '==', '>', 'in', 'state>='].map((o) => `<option ${r.op === o ? 'selected' : ''}>${o}</option>`).join('')}</select>
      <input class="input" data-val value="${esc(Array.isArray(r.value) ? r.value.join(',') : r.field === 'skill' ? `${r.skill}:${r.value}` : r.value ?? '')}" placeholder="7.0 · CSE,IT · sql:verified"><button type="button" class="icon-btn" data-del>✕</button></div>`;
    box.innerHTML = `<section class="card" style="margin-top:24px"><div class="card-title"><div><p class="eyebrow">${fmtDay(d.date)} · ${esc(d.slot)} · ${esc(d.venue || '')}</p><h2 class="h2" style="font-size:44px">${esc(d.company)} <em>${esc(d.title)}</em></h2></div><span class="badge">${esc(d.status)}</span></div>
      <div class="grid-2">
        <div><h3 class="h3" style="font-size:22px">Eligibility rules · v${d.currentVersion}</h3><div class="stack" id="rules" style="gap:8px;margin:10px 0">${v.rules.map(ruleRow).join('')}</div>
          <div class="row"><button class="btn btn-sm" id="addRule">+ rule</button><button class="btn btn-ink btn-sm" id="saveRules">Save as new version</button><button class="btn btn-primary btn-sm" id="evaluate">Evaluate all students</button></div>
          <p class="label" style="margin-top:14px">Version history</p><ul class="list-plain small">${d.versions.map((x) => `<li><b>v${x.version}</b> · ${fmtTime(x.created_at)} · ${esc(x.created_by)}<br><span class="muted">${x.text.map(esc).join(' · ')}</span><br><span class="hash">sha256 ${esc(x.hash.slice(0, 24))}…</span></li>`).join('')}</ul>
          <div id="evalOut"></div></div>
        <div><div class="card-title"><h3 class="h3" style="font-size:22px">Applicants (${d.applications.length})</h3>${d.status !== 'completed' && d.applications.length ? '<button class="btn btn-ink btn-sm" id="shortlist">Run AI shortlist →</button>' : ''}</div>
          <div class="table-wrap" style="max-height:420px;overflow-y:auto"><table class="results-table"><thead><tr><th>Student</th><th>Status</th><th>Match</th></tr></thead><tbody>${d.applications.map((a) => `<tr><td><b>${esc(a.name)}</b><br><span class="small muted">${esc(a.branch)} · ${a.cgpa}${a.reasons.length ? ` · ${esc(a.reasons[0])}` : ''}</span></td><td><span class="badge ${a.status === 'selected' ? 'ok' : a.status === 'shortlisted' ? 'cobalt' : ''}">${esc(a.status.replace('_', ' '))}</span></td><td class="mono">${a.match ?? '—'}${a.match != null ? '%' : ''}</td></tr>`).join('')}</tbody></table></div>
          ${d.fairness ? `<div class="card flat" style="margin-top:12px;padding:14px"><p class="eyebrow">Four-fifths fairness check</p>${d.fairness.ok ? '<span class="badge ok">pass</span>' : d.fairness.flags.map((f) => `<span class="badge red">${esc(f.dimLabel)}: ${esc(f.group)} ratio ${f.ratio}</span> `).join('')}</div>` : ''}</div>
      </div></section>`;
    box.scrollIntoView({ behavior: 'smooth' });
    const bindDel = () => $$('[data-del]', box).forEach((b) => b.onclick = () => b.closest('.rule').remove());
    bindDel();
    $('#addRule', box).onclick = () => { $('#rules', box).insertAdjacentHTML('beforeend', ruleRow({ field: 'cgpa', op: '>=', value: 7 })); bindDel(); };
    $('#saveRules', box).onclick = async () => {
      const rules = $$('.rule', box).map((el) => {
        const field = $('[data-f]', el).value, op = $('[data-op]', el).value, raw = $('[data-val]', el).value.trim();
        if (field === 'branch') return { field, op: 'in', value: raw.split(/[,\s/]+/).filter(Boolean).map((s) => s.toUpperCase()) };
        if (field === 'skill') { const [skill, st] = raw.split(':'); return { field, op: 'state>=', skill: skill.trim(), value: (st || 'verified').trim() }; }
        return { field, op, value: Number(raw) };
      });
      const o = await api(`/api/officer/drives/${id}/rules`, { method: 'PUT', body: { rules } });
      toast(`Saved rules v${o.version}`, 'ink'); detail(id);
    };
    $('#evaluate', box).onclick = async (e) => {
      busy(e.currentTarget, true, 'Evaluating…');
      const o = await api(`/api/officer/drives/${id}/evaluate`, { method: 'POST' }).finally(() => busy(e.currentTarget, false));
      $('#evalOut', box).innerHTML = `<div class="card ink" style="margin-top:12px"><p class="eyebrow">Decision run · stored with rule version + inputs hash</p><b style="font-weight:800;letter-spacing:-.03em;font-size:44px">${o.eligible}/${o.total}</b> eligible
        <ul class="list-plain small" style="margin-top:8px">${o.topFailures.map((f) => `<li>✗ ${esc(f.rule)} — ${f.n} students</li>`).join('')}</ul>
        ${o.sampleDecision ? `<p class="small" style="margin-top:8px">Reproducibility check: re-ran a stored decision from its saved inputs and rules v${o.sampleDecision.ruleVersion} → <b>${o.sampleDecision.identical ? 'identical ✓' : 'MISMATCH'}</b><br><span class="hash" style="color:#ccc">${esc(o.sampleDecision.inputsHash)}</span></p>` : ''}</div>`;
    };
    $('#shortlist', box)?.addEventListener('click', async (e) => {
      busy(e.currentTarget, true, 'Ranking by verified evidence…');
      const o = await api(`/api/officer/drives/${id}/shortlist`, { method: 'POST', body: {} }).finally(() => busy(e.currentTarget, false));
      toast(`Shortlist proposed: ${o.candidates.filter((c) => c.propose).length}/${o.candidates.length} · fairness ${o.fairness.ok ? 'passes' : 'has flags'} · waiting for approval`, 'ink', 5000);
      ctx.refreshRail();
    });
  }
}

/* ===================== Students ===================== */
export async function students(root, ctx, opt = {}) {
  const base = opt.base || '/api/officer';
  root.innerHTML = `${head(opt.dept ? 'Department students' : 'Students', 'Every profile, <em>evidence first.</em>', 'Opening a profile is logged and shown to the student (DPDP transparency). Mentors and HODs can attest skills they have observed.', '<input class="input" id="q" placeholder="Search by name" style="max-width:300px">')}<div id="list">${thinking('Loading students', '')}</div>`;
  const load = async (q = '') => {
    let rows = await api(`${base}/students${opt.dept ? '' : `?q=${encodeURIComponent(q)}`}`);
    if (opt.dept && q) rows = rows.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()));
    if (!ctx.alive()) return;
    $('#list', root).innerHTML = `<div class="card"><div class="table-wrap"><table class="results-table"><thead><tr><th>Student</th><th>Branch</th><th>CGPA</th><th>Target</th><th>Verified skills</th><th>Readiness</th></tr></thead><tbody>${rows.map((s) => `<tr data-id="${s.id}" style="cursor:pointer"><td><b>${esc(s.name)}</b>${s.flags.atRisk ? ' <span class="badge orange">mentor</span>' : ''}</td><td>${esc(s.branch)}</td><td class="mono">${s.cgpa}${s.backlogs ? ` · ${s.backlogs} BL` : ''}</td><td class="small">${esc(ROLE_MAP[s.target]?.name || '')}</td><td class="mono">${s.verified}</td><td><span class="mono">${s.readiness}%</span></td></tr>`).join('')}</tbody></table></div></div>`;
    $$('[data-id]', root).forEach((tr) => tr.onclick = () => open(tr.dataset.id));
  };
  let t;
  $('#q', root).oninput = (e) => { clearTimeout(t); t = setTimeout(() => load(e.target.value), 250); };
  load();
  async function open(id) {
    const s = await api(`${base}/students/${id}`);
    const d = drawer(`<p class="eyebrow">${esc(s.branch)} · CGPA ${s.cgpa} · ${esc(ROLE_MAP[s.target]?.name || '')}</p><h2 class="h2" style="font-size:40px">${esc(s.name)}</h2>
      <div class="row" style="margin:10px 0">${ring(s.readiness.pct, 70, 8)}<span class="small">Readiness from verified evidence${s.report ? ` · last mock drive ${s.report.overall}%` : ''}</span></div>
      <div class="stack" style="gap:6px">${s.skills.map((k) => `<div class="row" style="justify-content:space-between;flex-wrap:nowrap;padding:6px 0;border-bottom:1.5px dashed var(--line)"><span><b class="small">${esc(k.name)}</b><br><span class="small muted">${esc(k.reason)}</span></span>${stateChip(k.state)}</div>`).join('')}</div>
      ${s.feedback?.length ? `<div style="margin-top:16px"><p class="label">Recruiter feedback</p><ul class="list-plain">${s.feedback.map((f) => `<li class="small"><span class="badge ${f.decision === 'shortlist' ? 'ok' : f.decision === 'reject' ? 'red' : ''}">${esc(f.decision)}</span> <b>${esc(f.org)}</b> · ${esc(f.recruiter)} — ${esc(f.note || '')} <span class="muted">${fmtDate(f.created_at)}</span></li>`).join('')}</ul></div>` : ''}
      <form class="card flat" id="attest" style="margin-top:16px;padding:16px"><p class="eyebrow">Mentor attestation</p><select class="input" name="skill">${SKILLS.map((k) => `<option value="${k.id}">${esc(k.name)}</option>`).join('')}</select><textarea class="input" name="note" placeholder="What did you observe? (lab, viva, project review)" style="margin-top:8px" required></textarea><button class="btn btn-ink btn-sm" style="margin-top:8px">Attest skill (verifies it)</button></form>
      <p class="mono small muted" style="margin-top:10px">This view was logged in the student's access history.</p>`);
    $('#attest', d.el).onsubmit = async (e) => { e.preventDefault(); await api(`${base}/students/${id}/attest`, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Attestation recorded · skill verified', 'ink'); d.close(); open(id); };
  }
}

/* ===================== Mock drive setup ===================== */
export async function mock(root, ctx) {
  const m = await api('/api/officer/mock-setup');
  if (!ctx.alive()) return;
  const pending = m.interview.filter((q) => q.status === 'pending');
  const disabled = new Set(m.disabledTopics);
  root.innerHTML = `${head('Mock drive setup', 'Question banks, <em>managed by you.</em>', 'Aptitude papers are generated per student from parametric templates plus your own questions. Coding problems run with hidden tests in a sandbox. AI-drafted interview questions wait for your review.')}
    <div class="grid-2">
    <section class="card"><div class="card-title"><h3 class="h3">Aptitude bank</h3><span class="small muted">click a topic to switch it off/on</span></div>
      <div class="chips" id="topics">${m.aptitudeTopics.map((t) => `<button class="chip ${disabled.has(t.id) ? '' : 'on'}" data-topic="${t.id}">${esc(t.label)}</button>`).join('')}</div>
      <form id="aptForm" class="stack" style="gap:10px;margin-top:16px"><p class="label" style="margin:0">Add your own question</p>
        <input class="input" name="q" placeholder="Question text" required>
        <div class="grid-2" style="gap:8px">${[0, 1, 2, 3].map((i) => `<label class="row" style="flex-wrap:nowrap;gap:8px"><input type="radio" name="answer" value="${i}" ${i === 0 ? 'checked' : ''} title="Correct answer"><input class="input" name="o${i}" placeholder="Option ${'ABCD'[i]}" required></label>`).join('')}</div>
        <div class="row"><select class="input" name="topic" style="width:auto">${m.aptitudeTopics.map((t) => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}</select><button class="btn btn-ink btn-sm">Add question</button><span class="small muted">● marks the correct option</span></div></form>
      ${m.aptitudeCustom.length ? `<table class="results-table" style="margin-top:12px"><tbody>${m.aptitudeCustom.map((q) => `<tr><td class="small"><b>${esc(q.q)}</b><br><span class="muted">✓ ${esc(q.options[q.answer])} · by ${esc(q.created_by)}</span></td><td><button class="btn btn-sm" data-aq="${q.id}" data-on="${q.status === 'active' ? 0 : 1}">${q.status === 'active' ? 'Archive' : 'Restore'}</button></td></tr>`).join('')}</tbody></table>` : ''}
    </section>
    <section class="card"><div class="card-title"><h3 class="h3">Machine-test bank</h3><span class="small muted">${m.problems.length + m.problemsCustom.filter((p) => p.status === 'active').length} active problems</span></div>
      <table class="results-table"><thead><tr><th>Problem</th><th>Level</th><th>Tests</th><th></th></tr></thead><tbody>${m.problems.map((p) => `<tr><td><b>${esc(p.title)}</b><br><span class="small muted">${esc(p.pattern)} · built-in</span></td><td>${esc(p.level)}</td><td class="small">${p.tests} (${p.hidden} hidden)</td><td></td></tr>`).join('')}${m.problemsCustom.map((p) => `<tr><td><b>${esc(p.title)}</b><br><span class="small muted">${esc(p.pattern)} · by ${esc(p.created_by)}</span></td><td>${esc(p.level)}</td><td class="small">${p.tests} (${p.hidden} hidden)</td><td><button class="btn btn-sm" data-cp="${p.id}" data-on="${p.status === 'active' ? 0 : 1}">${p.status === 'active' ? 'Archive' : 'Restore'}</button></td></tr>`).join('')}</tbody></table>
      <details style="margin-top:12px"><summary class="btn btn-sm" style="list-style:none;display:inline-flex">+ Add a coding problem</summary>
        <form id="cpForm" class="stack" style="gap:10px;margin-top:12px">
          <div class="grid-2" style="gap:8px"><input class="input" name="title" placeholder="Title" required><select class="input" name="level"><option>easy</option><option selected>medium</option><option>hard</option></select></div>
          <input class="input" name="pattern" placeholder="Pattern, e.g. Two pointers">
          <textarea class="input" name="statement" placeholder="Problem statement" required style="min-height:70px"></textarea>
          <input class="input" name="signature" value="function solve(nums)" style="font-family:var(--mono)">
          <textarea class="input" name="tests" style="font-family:var(--mono);font-size:12px;min-height:90px">[{"args":[[1,2,3]],"expected":6},{"args":[[5]],"expected":5},{"args":[[]],"expected":0,"hidden":true}]</textarea>
          <textarea class="code" name="reference" style="min-height:90px">function solve(nums) {\n  return nums.reduce((a, b) => a + b, 0);\n}</textarea>
          <button class="btn btn-primary btn-sm">Validate in sandbox & publish</button>
          <span class="small muted">Your reference solution must pass every test in the sandbox before the problem goes live.</span>
        </form></details>
    </section></div>
    <div class="grid-2" style="margin-top:20px">
    <section class="card"><div class="card-title"><h3 class="h3">Interview questions to review (${pending.length})</h3><div class="row"><select class="input" id="genRole" style="width:auto;padding:8px 10px">${ROLES.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select><button class="btn btn-sm" id="gen">Generate 3</button></div></div>
      <div class="stack" style="gap:10px">${pending.map((q) => `<div class="card flat" style="padding:14px"><span class="mono small muted">${esc(ROLE_MAP[q.role_id]?.name)} · ${esc(SKILL_MAP[q.focus]?.name || q.focus)} · ${esc(q.source)}</span><p style="font-weight:600;margin:6px 0">${esc(q.q)}</p><p class="small muted">Key points: ${q.key_points.map(esc).join(', ')}</p><div class="row"><button class="btn btn-ink btn-sm" data-iq="${q.id}" data-ok="1">Approve</button><button class="btn btn-sm" data-iq="${q.id}" data-ok="0">Reject</button></div></div>`).join('') || '<p class="muted small">All questions reviewed.</p>'}</div>
      <p class="small muted" style="margin-top:10px">${m.interview.filter((q) => q.status === 'approved').length} approved questions in the bank.</p></section>
    <section class="card"><div class="card-title"><h3 class="h3">Student reports</h3><span class="small muted">${m.mock.attempts} completed · avg ${m.mock.overallAvg ?? '—'}%</span></div>${m.reports.length ? `<div class="table-wrap" style="max-height:420px;overflow-y:auto"><table class="results-table"><thead><tr><th>Student</th><th>Role</th><th>Overall</th><th>When</th></tr></thead><tbody>${m.reports.map((r) => `<tr><td><b>${esc(r.name)}</b> <span class="muted small">${esc(r.branch)}</span></td><td class="small">${esc(ROLE_MAP[r.role_id]?.name)}</td><td><span class="badge">${Math.round(r.total)}%</span></td><td class="small muted">${fmtTime(r.finished_at)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">No mock drives completed yet.</p>'}</section></div>`;
  $$('[data-iq]', root).forEach((b) => b.onclick = async () => { await api(`/api/officer/interview/${b.dataset.iq}`, { method: 'POST', body: { approve: b.dataset.ok === '1' } }); mock(root, ctx); });
  $$('[data-topic]', root).forEach((b) => b.onclick = async () => {
    b.classList.toggle('on');
    const off = $$('[data-topic]', root).filter((x) => !x.classList.contains('on')).map((x) => x.dataset.topic);
    try { await api('/api/officer/mock-setup/topics', { method: 'PUT', body: { disabled: off } }); toast('Aptitude topics updated', 'ink'); } catch { b.classList.toggle('on'); }
  });
  $('#aptForm', root).onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    await api('/api/officer/mock-setup/aptitude', { method: 'POST', body: { q: f.q, options: [f.o0, f.o1, f.o2, f.o3], answer: Number(f.answer), topic: f.topic } });
    toast('Question added to your aptitude bank', 'ink'); mock(root, ctx);
  };
  $$('[data-aq]', root).forEach((b) => b.onclick = async () => { await api(`/api/officer/mock-setup/aptitude/${b.dataset.aq}`, { method: 'POST', body: { active: b.dataset.on === '1' } }); mock(root, ctx); });
  $$('[data-cp]', root).forEach((b) => b.onclick = async () => { await api(`/api/officer/mock-setup/problems/${b.dataset.cp}`, { method: 'POST', body: { active: b.dataset.on === '1' } }); mock(root, ctx); });
  $('#cpForm', root).onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); busy(btn, true, 'Running reference solution…');
    const o = await api('/api/officer/mock-setup/problems', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }).finally(() => busy(btn, false));
    toast(`Published · all ${o.tests} tests pass in the sandbox`, 'ink'); mock(root, ctx);
  };
  $('#gen', root).onclick = async (e) => { busy(e.currentTarget, true, 'Drafting…'); const o = await api('/api/officer/interview/generate', { method: 'POST', body: { roleId: $('#genRole', root).value } }).finally(() => busy(e.currentTarget, false)); toast(`${o.added} questions drafted (${o.source === 'claude' ? 'Claude' : 'template'}) · review them`, 'ink'); mock(root, ctx); };
}

/* ===================== Outreach (n8n) ===================== */
export async function outreach(root, ctx) {
  const [cos, ob] = await Promise.all([api('/api/officer/companies'), api('/api/officer/outbox')]);
  if (!ctx.alive()) return;
  const n8n = ob.status.provider === 'n8n';
  root.innerHTML = `${head('Recruiter outreach', 'Invite once. <em>Track every reply.</em>', 'Write the invitation once and send it to every company in one click. Messages go through a transactional outbox to n8n, which handles email delivery and posts replies back for tracking.', `<span class="badge ${n8n ? 'ok' : ''}">${n8n ? 'Delivering via n8n webhook' : 'n8n not configured · local delivery log'}</span>`)}
    <div class="split"><form class="card" id="obForm"><h3 class="h3" style="margin-bottom:10px">Invitation template</h3>
      <input class="input" name="subject" value="Campus placements 2026–27 · invitation for {{company}}" style="margin-bottom:8px">
      <textarea class="input" name="body" rows="7">Dear {{contact}},

{{college}} invites {{company}} to our 2026–27 campus placement season. Our final-year students' skills are verified with evidence (code, assessments and mentor review), and you can search them by verified skill before the drive.

Please reply with your preferred dates and roles.

Training & Placement Cell</textarea>
      <p class="label" style="margin-top:12px">Companies</p><div class="table-wrap" style="max-height:300px;overflow-y:auto"><table class="results-table"><tbody>${cos.map((c) => `<tr><td><input type="checkbox" name="co" value="${c.id}" ${c.status === 'new' ? 'checked' : ''}></td><td><b>${esc(c.name)}</b><br><span class="small muted">${esc(c.contact)} · ${esc(c.email)}</span></td><td><span class="badge ${c.status === 'interested' ? 'ok' : c.status === 'declined' ? 'red' : ''}">${esc(c.status)}</span></td></tr>`).join('')}</tbody></table></div>
      <button class="btn btn-primary" style="margin-top:12px">Send to selected →</button></form>
    <aside class="card"><h3 class="h3" style="margin-bottom:10px">Outbox & replies</h3><div class="stack" style="gap:8px;max-height:640px;overflow-y:auto">${ob.messages.map((m) => `<div class="card flat" style="padding:12px"><div class="row" style="justify-content:space-between"><b class="small">${esc(m.to_name || m.to_email)}</b><span class="badge ${m.status === 'replied' ? 'ok' : m.status === 'failed' ? 'red' : ''}">${esc(m.status)}</span></div><span class="small muted">${esc(m.subject)}</span><br><span class="mono small muted">${esc(m.provider || 'queued')} · ${fmtTime(m.sent_at || m.created_at)}</span>
      ${m.reply ? `<p class="small" style="margin:6px 0 0"><span class="badge ${m.reply.intent === 'interested' ? 'ok' : m.reply.intent === 'declined' ? 'red' : ''}">${esc(m.reply.intent)}</span> "${esc(m.reply.text.slice(0, 120))}"</p>` : m.kind === 'bulk_invite' && m.status === 'sent' ? `<button class="link-btn" data-reply="${m.id}">record a reply</button>` : ''}</div>`).join('') || '<p class="muted small">Nothing sent yet.</p>'}</div></aside></div>`;
  $('#obForm', root).onsubmit = async (e) => {
    e.preventDefault();
    const ids = $$('[name=co]:checked', root).map((c) => c.value);
    const btn = e.target.querySelector('button'); busy(btn, true, 'Queueing…');
    const o = await api('/api/officer/outreach', { method: 'POST', body: { companyIds: ids, subject: e.target.subject.value, body: e.target.body.value } }).finally(() => busy(btn, false));
    toast(`Queued ${o.queued} invitations → ${o.provider === 'n8n' ? 'n8n' : 'delivery log'}`, 'ink');
    setTimeout(() => outreach(root, ctx), 2600);
  };
  $$('[data-reply]', root).forEach((b) => b.onclick = async () => {
    const res = await modal(`<form><p class="eyebrow">Reply received</p><h3 class="h3" style="margin-bottom:10px">Paste the recruiter's reply</h3><textarea class="input" name="text" required>Interested — please share available slots in February.</textarea><p class="small muted">With n8n connected, replies arrive automatically through the IMAP trigger.</p><div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn btn-sm" data-v="cancel">Cancel</button><button type="button" class="btn btn-primary btn-sm" data-v="ok">Record</button></div></form>`);
    if (!res) return;
    const r = await api(`/api/officer/outbox/${b.dataset.reply}/reply`, { method: 'POST', body: { text: res.form.text } });
    toast(`Reply classified: <b>${esc(r.intent)}</b>`, 'ink'); outreach(root, ctx);
  });
}

/* ===================== Reports (cohort + NAAC/NIRF) ===================== */
export async function reports(root, ctx, opt = {}) {
  const base = opt.base || '/api/officer';
  const [r, n] = await Promise.all([api(`${base}/reports/cohort`), opt.dept ? Promise.resolve(null) : api('/api/officer/reports/naac')]);
  if (!ctx.alive()) return;
  const m = r.mock;
  root.innerHTML = `<div class="no-print">${head('Reports', 'Ready for the <em>next review.</em>', `Cohort placement-readiness report (${esc(r.scope)}) with mock-drive results per round, top weak topics and students needing help.${opt.dept ? '' : ' Plus a one-click NAAC / NIRF placement report.'}`, `<div class="row"><a class="btn btn-primary" href="${base}/reports/cohort.csv">Download Excel (CSV)</a><button class="btn" id="print">Save as PDF</button></div>`)}</div>
    <section class="card print-card">
      <div class="card-title"><div><p class="eyebrow" style="margin:0">Cohort report · ${esc(r.scope)}</p><h3 class="h3">${r.count} final-year students · generated ${fmtTime(r.generatedAt)}</h3></div></div>
      <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">${[['Mock drives taken', m.attempts], ['Average overall', m.overallAvg != null ? `${m.overallAvg}%` : '—'], ...m.rounds.slice(0, 2).map((x) => [`Avg ${x.label}`, x.avg != null ? `${x.avg}/${x.max}` : '—'])].map(([l, v]) => `<div class="card flat kpi-tile"><div class="lbl">${l}</div><div class="v" style="font-size:28px">${v}</div></div>`).join('')}</div>
      <div class="grid-2" style="margin-top:18px">
        <div><p class="label">Top weak topics (share of mock drives)</p><div class="bars">${m.topWeak.map((w) => `<div class="bar-row" style="grid-template-columns:minmax(0,1fr) 120px 50px"><span class="small">${esc(w.topic)}</span><span class="track"><i style="width:${w.pct}%"></i></span><span class="val">${w.pct}%</span></div>`).join('') || '<span class="small muted">No data</span>'}</div></div>
        <div><p class="label">Students needing help first</p><table class="results-table"><tbody>${r.needHelp.slice(0, 8).map((s) => `<tr><td><b class="small">${esc(s.name)}</b><br><span class="small muted">${esc(s.branch)} · ${esc(s.target)}</span></td><td class="small">${s.weak ? esc(s.weak) : '—'}</td><td><span class="badge">${s.readiness}%</span></td></tr>`).join('')}</tbody></table></div>
      </div>
      <p class="label" style="margin-top:18px">All students (first 40 of ${r.count} · full list in the Excel download)</p>
      <div class="table-wrap"><table class="results-table"><thead><tr><th>Student</th><th>Branch</th><th>CGPA</th><th>Readiness</th><th>Verified</th><th>Mock</th><th>Apt</th><th>Machine</th><th>Interview</th></tr></thead><tbody>${r.rows.slice(0, 40).map((s) => `<tr><td><b class="small">${esc(s.name)}</b></td><td class="small">${esc(s.branch)}</td><td class="small">${s.cgpa ?? '—'}</td><td class="small">${s.readiness}%</td><td class="small">${s.verified}</td><td class="small">${s.mock ?? '—'}${s.mock != null ? '%' : ''}</td><td class="small">${s.aptitude ?? '—'}</td><td class="small">${s.machine ?? '—'}</td><td class="small">${s.interview ?? '—'}</td></tr>`).join('')}</tbody></table></div>
    </section>
    ${n ? `<section class="card print-card" style="margin-top:20px"><div class="card-title"><div><p class="eyebrow" style="margin:0">NAAC / NIRF · batch ${n.batch}</p><h3 class="h3">${esc(n.institution)}, ${esc(n.city)}</h3></div><a class="btn btn-sm no-print" href="/api/officer/reports/naac.csv">Download CSV</a></div>
      <div class="kpi-grid" style="grid-template-columns:repeat(5,minmax(0,1fr))">${[['Graduates', n.graduates], ['Placed', n.placed], ['Placement rate', `${n.placementRate}%`], ['Median CTC', `${n.medianCtc} LPA`], ['Highest CTC', `${n.highestCtc} LPA`]].map(([l, v]) => `<div class="card flat kpi-tile"><div class="lbl">${l}</div><div class="v" style="font-size:28px">${v}</div></div>`).join('')}</div>
      <table class="results-table" style="margin-top:14px"><thead><tr><th>Branch</th><th>Graduates</th><th>Placed</th><th>Higher studies</th><th>Placement rate</th><th>Median CTC</th></tr></thead><tbody>${n.branches.map((b) => `<tr><td><b>${b.branch}</b></td><td>${b.graduates}</td><td>${b.placed}</td><td>${b.higherStudies}</td><td>${b.rate}%</td><td>${b.medianCtc ?? '—'} LPA</td></tr>`).join('')}</tbody></table>
      <p class="small muted" style="margin-top:10px">${esc(n.note)} ${n.recruiters} distinct recruiters · ${n.higherStudies} in higher studies.</p></section>` : ''}`;
  $('#print', root).onclick = () => window.print();
}

/* ===================== Fairness, audit, reports, recruiters ===================== */
export async function trust(root, ctx, tab = sessionStorage.getItem('sc.trustTab') || 'fair') {
  root.innerHTML = `${head('Trust layer', 'Fair, auditable, <em>accountable.</em>', 'Four-fifths fairness monitoring, a tamper-evident audit chain, one-click NAAC/NIRF reports and officer-controlled recruiter access.')}
    ${tabs([['fair', 'Fairness'], ['audit', 'Audit trail'], ['rec', 'Recruiter access']], tab === 'naac' ? 'fair' : tab)}<div id="pane">${thinking('Loading', '')}</div>`;
  if (tab === 'naac') tab = 'fair';
  $$('[data-tab]', root).forEach((b) => b.onclick = () => { sessionStorage.setItem('sc.trustTab', b.dataset.tab); trust(root, ctx, b.dataset.tab); });
  const pane = $('#pane', root);
  if (tab === 'fair') {
    const list = await api('/api/officer/fairness');
    if (!ctx.alive()) return;
    pane.innerHTML = `<div class="stack">${list.map((f) => `<section class="card"><div class="card-title"><div><p class="eyebrow">${fmtDay(f.drive.date)} · ${f.applicants} decided applicants</p><h3 class="h3">${esc(f.drive.company)} — ${esc(f.drive.title)}</h3></div>${f.ok ? '<span class="badge ok">four-fifths: pass</span>' : `<span class="badge red">${f.flags.length} flag(s) → review</span>`}</div>
      <div class="grid-3">${Object.entries(f.byDimension).map(([dim, rows]) => `<div><p class="label">${esc(dim)}</p><table class="results-table"><thead><tr><th>Group</th><th>n</th><th>Rate</th><th>Ratio</th></tr></thead><tbody>${rows.map((r) => `<tr style="${r.flagged ? 'background:var(--orange-soft)' : ''}"><td>${esc(r.group)}${r.small ? ' <span class="muted small">(small)</span>' : ''}</td><td class="mono">${r.n}</td><td class="mono">${Math.round(r.rate * 100)}%</td><td class="mono">${r.ratio}${r.flagged ? ' ⚑' : ''}</td></tr>`).join('')}</tbody></table></div>`).join('')}</div></section>`).join('') || '<p class="muted">No decided drives yet.</p>'}
      <p class="small muted">Selection rate = shortlisted or selected ÷ decided applicants. A group is flagged when its rate is below 80% of the best group's rate (n ≥ 5). Flags go to the approval queue for human review, and the system never auto-corrects.</p></div>`;
  }
  if (tab === 'audit') {
    const [list, v] = await Promise.all([api('/api/officer/audit?limit=120'), api('/api/officer/audit/verify')]);
    if (!ctx.alive()) return;
    pane.innerHTML = `<section class="card ${v.ok ? 'ink' : 'orange'}"><div class="row" style="justify-content:space-between"><div><p class="eyebrow">Hash chain</p><h3 class="h3">${v.ok ? `Intact · ${v.count} entries` : `BROKEN at entry #${v.brokenAt}`}</h3><span class="hash" style="color:inherit">${v.ok ? `head ${esc(v.head)}` : esc(v.reason)}</span></div><button class="btn btn-primary btn-sm" id="verify">Re-verify now</button></div></section>
      <section class="card" style="margin-top:18px"><div class="table-wrap"><table class="results-table"><thead><tr><th>#</th><th>Time</th><th>Actor</th><th>Action</th><th>Details</th><th>Hash</th></tr></thead><tbody>${list.map((a) => `<tr><td class="mono">${a.seq}</td><td class="mono small">${fmtTime(a.ts)}</td><td><span class="badge">${esc(a.actor_role)}</span> <span class="small">${esc(a.actor)}</span></td><td><b class="small">${esc(a.action)}</b></td><td class="small muted" style="max-width:340px">${esc(JSON.stringify(a.data).slice(0, 140))}</td><td class="hash">${esc(a.hash.slice(0, 10))}…<br>← ${esc(a.prev_hash.slice(0, 10))}…</td></tr>`).join('')}</tbody></table></div></section>`;
    $('#verify', pane).onclick = () => trust(root, ctx, 'audit');
  }
  if (tab === 'naac') {
    const n = await api('/api/officer/reports/naac');
    if (!ctx.alive()) return;
    pane.innerHTML = `<section class="card"><div class="card-title"><div><p class="eyebrow">Batch ${n.batch} · generated ${fmtTime(n.generatedAt)}</p><h3 class="h3">${esc(n.institution)}, ${esc(n.city)}</h3></div><div class="row"><a class="btn btn-ink btn-sm" href="/api/officer/reports/naac.csv">Download CSV</a><button class="btn btn-sm" id="printR">Print</button></div></div>
      <div class="kpi-grid" style="grid-template-columns:repeat(5,minmax(0,1fr))">${[['Graduates', n.graduates], ['Placed', n.placed], ['Placement rate', `${n.placementRate}%`], ['Median CTC', `${n.medianCtc} LPA`], ['Highest CTC', `${n.highestCtc} LPA`]].map(([l, v]) => `<div class="card flat kpi-tile"><div class="lbl">${l}</div><div class="v" style="font-size:38px">${v}</div></div>`).join('')}</div>
      <table class="results-table" style="margin-top:16px"><thead><tr><th>Branch</th><th>Graduates</th><th>Placed</th><th>Higher studies</th><th>Placement rate</th><th>Median CTC</th></tr></thead><tbody>${n.branches.map((b) => `<tr><td><b>${b.branch}</b></td><td class="mono">${b.graduates}</td><td class="mono">${b.placed}</td><td class="mono">${b.higherStudies}</td><td class="mono">${b.rate}%</td><td class="mono">${b.medianCtc ?? '—'} LPA</td></tr>`).join('')}</tbody></table>
      <p class="small muted" style="margin-top:10px">${esc(n.note)} ${n.recruiters} distinct recruiters, ${n.higherStudies} students in higher studies.</p></section>`;
    $('#printR', pane).onclick = () => window.print();
  }
  if (tab === 'rec') {
    const list = await api('/api/officer/recruiters');
    if (!ctx.alive()) return;
    pane.innerHTML = `<section class="card"><p class="small muted">Recruiters search only verified or evidence-linked skills of students who consented. Every search and profile view is logged.</p><table class="results-table"><tbody>${list.map((r) => `<tr><td><b>${esc(r.name)}</b><br><span class="small muted">${esc(r.title)} · ${esc(r.org)} · ${esc(r.email)}</span></td><td>${r.approved ? '<span class="badge ok">access granted</span>' : '<span class="badge orange">pending</span>'}</td><td><button class="btn btn-sm" data-rec="${r.id}" data-ok="${r.approved ? 0 : 1}">${r.approved ? 'Revoke' : 'Grant access'}</button></td></tr>`).join('')}</tbody></table></section>`;
    $$('[data-rec]', pane).forEach((b) => b.onclick = async () => { await api(`/api/officer/recruiters/${b.dataset.rec}`, { method: 'POST', body: { approved: b.dataset.ok === '1' } }); toast('Recruiter access updated · logged', 'ink'); trust(root, ctx, 'rec'); });
  }
}
