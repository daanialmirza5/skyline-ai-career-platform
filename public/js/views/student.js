import { $, $$, esc, api, toast, ring, stateChip, fmtDate, fmtDay, thinking, sourceBadge, drawer, modal, busy, download, evidenceGraph, safeUrl, STATE_LABEL } from '../ui.js';
import { mountSkyline } from '../scenes.js';
import { SKILLS, SKILL_MAP } from '../data.js';

const STATES = ['verified', 'evidence_linked', 'observed', 'claimed', 'expired'];
const short = (n) => String(n).replace(/\s*\(.*\)/, '').replace('Data Structures & Algorithms', 'DSA').replace('Linear Algebra & Calculus', 'Maths').replace('Statistics & Probability', 'Statistics').replace('Communication & Storytelling', 'Communication');

function head(eyebrow, title, lede, right = '') {
  return `<header class="page-head"><div><p class="eyebrow">${eyebrow}</p><h1 class="h2">${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}</div>${right}</header>`;
}

/* ===================== 1. Skill graph ===================== */
export async function profile(root, ctx) {
  const p = await api('/api/me/profile');
  if (!ctx.alive()) return;
  const first = p.user.name.split(' ')[0];
  const repoSkills = p.skills.filter((s) => s.evidence.some((e) => e.kind === 'repo' && !String(e.ref).endsWith('/*')));
  root.innerHTML = `
    ${head('Student · verified skill graph', `${esc(first)}'s skills, <em>with proof.</em>`, `No skill shows as verified without evidence. Connect your sources, then verify with a Prove-it check or a skill check.`,
      `<div class="row"><label class="label" for="target">Target role</label><select class="input" id="target" style="width:auto">${p.roles.map((r) => `<option value="${r.id}" ${r.id === p.user.target ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>`)}
    <div class="state-strip">${STATES.map((s) => `<div style="background:var(--card)">${stateChip(s)}<b>${p.counts[s] || 0}</b><span class="mono small muted">${{ verified: 'proven, in date', evidence_linked: '≥2 proofs', observed: '1 proof', claimed: 'no proof yet', expired: 'proof > 12 months' }[s]}</span></div>`).join('')}</div>
    <div class="split" style="margin-top:22px">
      <div class="stack">
        <section class="card" style="padding:0;overflow:hidden">
          <div class="skill-stage" id="sky" style="border:0;border-radius:0"></div>
          <div style="padding:16px 20px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;border-top:1.5px solid var(--ink)">
            <div style="max-width:60%"><p class="eyebrow" style="margin:0;display:flex">Gap to ${esc(p.roles.find((r) => r.id === p.user.target)?.name)}</p><span class="small muted">Solid towers = your evidence-weighted level · orange ghosts = what the role needs</span></div>
            <div class="row">${ring(p.readiness.pct, 74, 9)}<span class="small" style="max-width:150px">Readiness from <b>verified</b> evidence only</span></div>
          </div>
        </section>
        <section class="card">
          <div class="card-title"><h3 class="h3">Your skills</h3><span class="mono small muted">click a skill for its evidence trail</span></div>
          <div class="stack" style="gap:8px">${p.skills.map((s) => `
            <button class="skill-row" data-skill="${esc(s.skill)}"><span><b>${esc(s.name)}</b><small>${esc(s.reason)}</small></span><span class="conf">conf ${Math.round((s.confidence || 0) * 100)}% · L${Number(s.level || 0).toFixed(1)}</span>${stateChip(s.state)}</button>`).join('') || '<p class="muted">No skills yet — connect GitHub or add evidence.</p>'}</div>
        </section>
        <section class="card"><div class="card-title"><h3 class="h3">Evidence graph</h3><span class="mono small muted" id="gEngine"></span></div><div id="graph">${thinking('Loading graph', '')}</div></section>
      </div>
      <aside class="stack sticky">
        <section class="card">
          <h3 class="h3" style="margin-bottom:10px">Connect evidence</h3>
          <div class="field"><label for="gh">GitHub username</label><div class="row" style="flex-wrap:nowrap"><input class="input" id="gh" placeholder="e.g. torvalds" value="${esc(p.user.github || '')}" autocomplete="off"><button class="btn btn-ink btn-sm" id="ghGo">${p.user.github ? 'Re-sync' : 'Connect'}</button></div>
            <label class="small" style="display:flex;gap:8px;align-items:flex-start;margin-top:4px"><input type="checkbox" id="ghConsent" ${p.user.consent.github ? 'checked' : ''}> I consent to read-only access to my public repositories (revocable any time under Privacy).</label></div>
          <div class="field" style="margin-top:14px"><label for="lc">LeetCode username</label><div class="row" style="flex-wrap:nowrap"><input class="input" id="lc" placeholder="your LeetCode handle" value="${esc(p.user.leetcode || '')}" autocomplete="off"><button class="btn btn-sm" id="lcGo">Sync</button></div></div>
          <hr class="rule">
          <form class="stack" id="evForm" style="gap:10px">
            <label class="label">Add other proof (no GitHub needed)</label>
            <div class="row" style="flex-wrap:nowrap"><select class="input" name="kind"><option value="certificate">Certificate</option><option value="lab">Lab / coursework</option><option value="competition">Competition</option><option value="claim">Self-declared skill</option></select>
              <select class="input" name="skill_id">${SKILLS.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>
            <input class="input" name="source" placeholder="e.g. NPTEL — Programming in Java (Elite)">
            <input class="input" name="url" placeholder="https:// link to verify (optional)">
            <button class="btn btn-sm" type="submit">Add evidence</button>
          </form>
        </section>
        ${p.latestReport ? `<section class="card ink"><p class="eyebrow">Latest mock drive · ${esc(p.latestReport.roleName)}</p><div class="row"><span style="font-weight:800;letter-spacing:-.03em;font-size:56px;line-height:1">${p.latestReport.overall}%</span><span class="small">${esc(p.latestReport.summary)}</span></div><a class="btn btn-primary btn-sm" href="#/s/learning" style="margin-top:12px">Open learning path →</a></section>`
          : `<section class="card orange"><p class="eyebrow">Next step</p><h3 class="h3">Take your first Mock Drive</h3><p class="small">Aptitude, machine test and interview, with a report on exactly where you lost marks.</p><a class="btn btn-ink btn-sm" href="#/s/mock">Start mock drive →</a></section>`}
        ${repoSkills.length ? `<section class="card"><p class="eyebrow">Ready to verify</p><p class="small">${repoSkills.length} skill(s) have GitHub evidence. A Prove-it check on your own code can verify them.</p><a class="btn btn-sm" href="#/s/proveit">Prove it →</a></section>` : ''}
      </aside>
    </div>`;

  const towers = p.readiness.rows.map((r) => ({ id: r.skill, name: r.name, short: short(r.name), have: Math.round(r.have * (r.credit || 0) * 10) / 10, need: r.need }));
  if (towers.length) { const sky = mountSkyline($('#sky', root), towers); ctx.onLeave(() => sky.dispose()); }
  api('/api/me/graph', { quiet: true }).then((g) => { if (!ctx.alive()) return; if (!$('#graph', root)) return; $('#graph', root).innerHTML = g.nodes.length > 1 ? evidenceGraph(g) : '<p class="muted">Your graph appears once you add evidence.</p>'; $('#gEngine', root).textContent = g.engine === 'neo4j' ? 'served from Neo4j' : 'SQL graph'; }).catch(() => {});

  $('#target', root).onchange = async (e) => { await api('/api/me/target', { method: 'POST', body: { roleId: e.target.value } }); toast('Target role updated', 'ink'); ctx.go('#/s/profile'); };
  $('#ghGo', root).onclick = async (e) => {
    const btn = e.currentTarget;
    busy(btn, true, 'Reading repos…');
    try {
      const out = await api('/api/me/github', { method: 'POST', body: { username: $('#gh', root).value, consent: $('#ghConsent', root).checked } });
      toast(`Analysed <b>${out.analysed.length}</b> repos · evidence for <b>${out.skills.length}</b> skills`, 'ink', 4500);
      ctx.go('#/s/profile');
    } catch { /* toast shown */ } finally { busy(btn, false); }
  };
  $('#lcGo', root).onclick = async (e) => {
    busy(e.currentTarget, true, 'Syncing…');
    try { const out = await api('/api/me/leetcode', { method: 'POST', body: { username: $('#lc', root).value } }); toast(`LeetCode: <b>${out.solved}</b> solved (${out.easy}E/${out.medium}M/${out.hard}H)`, 'ink'); ctx.go('#/s/profile'); }
    catch { /* toast */ } finally { busy(e.currentTarget, false); }
  };
  $('#evForm', root).onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    await api('/api/me/evidence', { method: 'POST', body: { ...f, url: f.url || null } });
    toast('Evidence added', 'ink'); ctx.go('#/s/profile');
  };
  $$('[data-skill]', root).forEach((b) => b.addEventListener('click', () => {
    const s = p.skills.find((x) => x.skill === b.dataset.skill);
    const hasRepo = s.evidence.some((e) => e.kind === 'repo' && !String(e.ref).endsWith('/*'));
    const d = drawer(`
      <p class="eyebrow">Skill evidence trail</p><h2 class="h2" style="font-size:40px">${esc(s.name)}</h2>
      <div class="row" style="margin:12px 0">${stateChip(s.state)}<span class="conf">confidence ${Math.round((s.confidence || 0) * 100)}% · level ${Number(s.level).toFixed(1)}/5</span>${s.expires_at ? `<span class="badge">valid until ${fmtDate(s.expires_at)}</span>` : ''}</div>
      <p class="notice"><b>Why this state:</b> ${esc(s.reason)}</p>
      <h3 class="h3" style="font-size:22px;margin:18px 0 10px">Evidence (${s.evidence.length})</h3>
      <ul class="timeline">${s.evidence.map((e) => `<li class="${['proveit', 'mentor'].includes(e.kind) || (e.kind === 'assessment' && e.score >= 0.7) ? 'strong' : e.kind !== 'claim' ? 'real' : ''}"><b>${esc(e.kindLabel)}</b>${e.score != null ? ` · ${Math.round(e.score * 100)}%` : ''}<small>${esc(e.source || '')}${safeUrl(e.url) ? ` · <a href="${esc(safeUrl(e.url))}" target="_blank" rel="noopener">open ↗</a>` : ''}</small><small>${fmtDate(e.observed_at)}</small></li>`).join('')}</ul>
      <div class="row" style="margin-top:16px">${hasRepo ? `<a class="btn btn-ink btn-sm" href="#/s/proveit" data-close>Verify with Prove-it</a>` : ''}<button class="btn btn-sm" data-check="${esc(s.skill)}">Take the skill check</button></div>`);
    d.el.querySelector('[data-check]')?.addEventListener('click', () => { d.close(); skillCheck(s.skill, ctx); });
  }));
}

/* ---------- skill check (used by profile + learning) ---------- */
async function skillCheck(skill, ctx) {
  const paper = await api(`/api/me/skillcheck/${skill}`);
  const d = drawer(`<p class="eyebrow">Skill check · produces assessment evidence</p><h2 class="h2" style="font-size:38px">${esc(paper.name)}</h2>
    <p class="small muted">Score 70% or more to move this skill to <b>Verified</b>.</p>
    <form id="scForm" class="stack" style="margin-top:14px">
      ${paper.mcq.map((q) => `<div class="card flat"><p style="font-weight:600;margin:0 0 8px">${esc(q.q)}</p>${q.options.map((o, i) => `<label style="display:flex;gap:8px;margin:4px 0"><input type="radio" name="${q.id}" value="${i}" required> ${esc(o)}</label>`).join('')}</div>`).join('')}
      ${paper.open ? `<div class="field"><label>${esc(paper.open.q)}</label><textarea class="input" name="o1" placeholder="Explain in 60–150 words, with an example" required></textarea></div>` : ''}
      <button class="btn btn-primary" type="submit">Submit skill check</button>
    </form><div id="scOut"></div>`);
  d.el.querySelector('#scForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const answers = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, k.startsWith('m') ? Number(v) : v]));
    const btn = e.target.querySelector('button'); busy(btn, true, 'Grading…');
    const out = await api(`/api/me/skillcheck/${skill}`, { method: 'POST', body: { answers } }).finally(() => busy(btn, false));
    d.el.querySelector('#scOut').innerHTML = `<div class="card ${out.verified ? 'ink' : ''}" style="margin-top:14px"><p class="eyebrow">Result</p><h3 class="h3">${Math.round(out.score * 100)}% — ${out.verified ? 'Verified ✓' : 'Not yet — keep practising'}</h3>${out.open ? `<p class="small">${sourceBadge(out.open.source)} ${esc(out.open.verdict)} ${out.open.improve ? `· ${esc(out.open.improve)}` : ''}</p>` : ''}<button class="btn btn-sm" data-close style="margin-top:8px">Done</button></div>`;
    toast(out.verified ? `<b>${esc(paper.name)}</b> is now verified` : 'Evidence recorded — not verified yet', out.verified ? 'ink' : '');
    d.el.querySelector('[data-close]').addEventListener('click', () => ctx.go(location.hash));
  };
}

/* ===================== Target companies ===================== */
export async function companies(root, ctx) {
  const d = await api('/api/me/companies');
  if (!ctx.alive()) return;
  root.innerHTML = `${head('Best-fit target companies', 'Where you fit <em>today.</em>', `Ranked by how much of each company's real demand you have already proven, using campus drives and recent job posts. Each card shows the exact gap to close for that company.`, `<span class="badge cobalt">Target: ${esc(d.target || '—')}</span>`)}
    <div class="grid-2">${d.companies.map((c, i) => `<section class="card company">
      <div class="card-title" style="margin:0"><div><p class="eyebrow" style="margin:0">#${i + 1} · ${c.sources.map(esc).join(' + ')}</p><h3 class="h3" style="font-size:22px">${esc(c.company)}</h3><span class="small muted">${c.roles.map(esc).join(' · ')}</span></div>
        <div style="text-align:right"><div class="stat-big">${c.match}<small style="font-size:16px;color:var(--muted)">%</small></div><span class="small muted">proven match</span></div></div>
      <div class="bar"><i style="width:${c.match}%"></i></div>
      ${c.drive ? `<p class="notice small" style="margin:0">Campus drive on <b>${fmtDay(c.drive.date)}</b>${c.drive.ctc ? ` · ${c.drive.ctc} LPA` : ''} · <a href="#/s/drives">check eligibility →</a></p>` : ''}
      ${c.have.length ? `<div><p class="label" style="margin:0 0 6px">Already proven</p><div class="chips">${c.have.slice(0, 6).map((h) => `<span class="chip static sm" style="background:var(--green-soft);color:#047857;border-color:#a7f3d0">${esc(h)}</span>`).join('')}</div></div>` : ''}
      <div><p class="label" style="margin:0 0 6px">Gap to close for ${esc(c.company)}</p>
        <div class="stack" style="gap:6px">${c.gap.map((g) => `<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="small"><b>${esc(g.name)}</b> <span class="muted">· asked in ${g.share}% of their demand</span></span><span class="row" style="flex-wrap:nowrap;gap:6px">${stateChip(g.state)}<button class="btn btn-sm" data-check="${esc(g.skill)}">Prove it</button></span></div>`).join('') || '<span class="small muted">No gap — apply with confidence.</span>'}</div></div>
    </section>`).join('')}</div>`;
  $$('[data-check]', root).forEach((b) => b.onclick = () => skillCheck(b.dataset.check, ctx));
}

/* ===================== Verifiable credentials ===================== */
export async function credentials(root, ctx) {
  const [p, issued] = await Promise.all([api('/api/me/profile'), api('/api/me/credentials')]);
  if (!ctx.alive()) return;
  const verified = p.skills.filter((s) => s.state === 'verified');
  root.innerHTML = `${head('Portable credentials', 'Take your proof <em>anywhere.</em>', 'Every verified skill can be issued as a signed digital credential (Open Badges 3.0 / W3C Verifiable Credentials 2.0, Ed25519 eddsa-jcs-2022). Anyone can verify it against your college’s public key — no login, no phone call.')}
    <div class="split"><div class="stack">
      <section class="card"><div class="card-title"><h3 class="h3">Verified skills you can issue</h3><span class="small muted">${verified.length} verified</span></div>
        <div class="stack" style="gap:8px">${verified.map((s) => `<div class="skill-row" style="cursor:default"><span><b>${esc(s.name)}</b><small>${esc(s.reason)}</small></span><span class="conf">valid until ${fmtDate(s.expires_at)}</span><button class="btn btn-primary btn-sm" data-issue="${esc(s.skill)}">Issue credential</button></div>`).join('') || '<p class="muted small">No verified skills yet. Pass a Prove-it check or a skill check (≥70%) first.</p>'}</div></section>
      <section class="card"><h3 class="h3" style="margin-bottom:10px">Issued credentials</h3>
        ${issued.length ? `<table class="results-table"><thead><tr><th>Skill</th><th>Issued</th><th></th></tr></thead><tbody>${issued.map((c) => `<tr><td><b>${esc(c.skillName)}</b></td><td class="small">${fmtDate(c.issued_at)}</td><td style="text-align:right"><button class="btn btn-sm" data-dl="${c.id}">Download</button> <button class="btn btn-sm" data-verify="${c.id}">Verify</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Nothing issued yet.</p>'}
        <div id="vcOut"></div></section>
    </div>
    <aside class="stack sticky">
      <section class="card ink"><p class="eyebrow">How verification works</p><ol class="small" style="padding-left:18px;margin:0;display:grid;gap:6px"><li>The credential is canonicalised (JCS) and hashed with SHA-256.</li><li>Your college signs the hash with its Ed25519 private key.</li><li>A verifier fetches the public key from <code style="background:rgba(255,255,255,.15);border-color:transparent;color:#fff">/issuers/&lt;college&gt;</code> and checks the signature, expiry and revocation.</li></ol></section>
      <form class="card" id="verifyForm"><h3 class="h3" style="margin-bottom:8px">Verify any credential</h3><textarea class="input" name="json" placeholder="Paste a credential JSON" style="min-height:140px;font-family:var(--mono);font-size:12px"></textarea><button class="btn btn-sm" style="margin-top:10px">Verify signature</button><div id="vfOut" style="margin-top:10px"></div></form>
    </aside></div>`;
  const showVerdict = (el, v) => { el.innerHTML = `<div class="notice" style="margin-top:12px;${v.valid ? 'background:#ecfdf5;border-color:#a7f3d0;color:#065f46' : 'background:#fff1f2;border-color:#fecdd3;color:#9f1239'}"><b>${v.valid ? '✓ Valid credential' : '✗ Not valid'}</b> — signature ${esc(v.signature || 'n/a')}${v.issuer ? ` · issuer ${esc(v.issuer)}` : ''}${v.skill ? ` · ${esc(v.skill)}` : ''}${v.expired ? ' · expired' : ''}${v.reason ? ` · ${esc(v.reason)}` : ''}</div>`; };
  $$('[data-issue]', root).forEach((b) => b.onclick = async () => {
    busy(b, true, 'Signing…');
    const cred = await api('/api/me/credentials', { method: 'POST', body: { skill: b.dataset.issue } }).finally(() => busy(b, false));
    toast('Credential issued and signed', 'ink');
    download(`credential-${b.dataset.issue}.json`, JSON.stringify(cred, null, 2));
    ctx.go('#/s/credentials');
  });
  $$('[data-dl]', root).forEach((b) => b.onclick = async () => { const c = await api(`/api/me/credentials/${b.dataset.dl}`); download(`credential-${b.dataset.dl}.json`, JSON.stringify(c, null, 2)); });
  $$('[data-verify]', root).forEach((b) => b.onclick = async () => {
    const c = await api(`/api/me/credentials/${b.dataset.verify}`);
    const v = await api('/api/public/verify-credential', { method: 'POST', body: { credential: c } });
    showVerdict($('#vcOut', root), v);
    $('#vcOut', root).insertAdjacentHTML('beforeend', `<pre class="json" style="margin-top:10px">${esc(JSON.stringify(c, null, 2))}</pre>`);
  });
  $('#verifyForm', root).onsubmit = async (e) => {
    e.preventDefault();
    let cred; try { cred = JSON.parse(e.target.json.value); } catch { return toast('That is not valid JSON', 'orange'); }
    showVerdict($('#vfOut', root), await api('/api/public/verify-credential', { method: 'POST', body: { credential: cred } }));
  };
}

/* ===================== 2. Prove-it ===================== */
export async function proveit(root, ctx) {
  const p = await api('/api/me/profile');
  if (!ctx.alive()) return;
  const cands = p.skills.filter((s) => s.evidence.some((e) => e.kind === 'repo' && !String(e.ref).endsWith('/*')));
  root.innerHTML = `${head('Integrity without AI-detection', 'Prove it on <em>your own code.</em>', 'We pull a real function from your repository and ask you to change it live and explain it. Your commit history is checked for coherence. We never penalise you with "AI-generated code" detectors.')}
    ${!p.user.github ? `<div class="card orange"><h3 class="h3">Connect GitHub first</h3><p>Prove-it works on your own repositories (read-only).</p><a class="btn btn-ink btn-sm" href="#/s/profile">Connect on your profile →</a></div>` : ''}
    <div class="grid-3" id="cands">${cands.map((s) => `<div class="card"><div class="card-title"><b>${esc(s.name)}</b>${stateChip(s.state)}</div><p class="small muted">${s.evidence.filter((e) => e.kind === 'repo').map((e) => esc(e.ref)).slice(0, 2).join('<br>')}</p><button class="btn btn-ink btn-sm" data-start="${esc(s.skill)}">Start Prove-it</button></div>`).join('') || (p.user.github ? '<p class="muted">No repository-backed skills yet. Re-sync GitHub on your profile.</p>' : '')}</div>
    <div id="challenge"></div>`;
  $$('[data-start]', root).forEach((b) => b.addEventListener('click', async () => {
    const box = $('#challenge', root);
    box.innerHTML = thinking('Reading your repository', 'Picking a function from your own code…');
    let ch;
    try { ch = await api('/api/me/proveit', { method: 'POST', body: { skill: b.dataset.start } }); } catch (e) { box.innerHTML = ''; return; }
    const coh = ch.coherence;
    box.innerHTML = `<section class="card" style="margin-top:24px">
      <div class="card-title"><div><p class="eyebrow">Challenge · ${esc(SKILL_MAP[ch.skill]?.name)} · ${ch.timeLimitMin} min</p><h3 class="h3">${esc(ch.fn)}() in ${esc(ch.file)}</h3></div>${safeUrl(ch.url) ? `<a class="btn btn-sm" href="${esc(ch.url)}" target="_blank" rel="noopener">Open file ↗</a>` : ''}</div>
      <div class="grid-2"><div><label class="label">Original (from ${esc(ch.repo)})</label><pre class="snippet">${esc(ch.snippet)}</pre></div>
      <div><label class="label">Commit-history coherence</label><div class="card flat" style="padding:14px"><b style="font-weight:800;letter-spacing:-.03em;font-size:34px">${Math.round(coh.score * 100)}%</b><ul class="list-plain small">${coh.signals.map((s) => `<li>· ${esc(s)}</li>`).join('')}</ul></div></div></div>
      <p class="notice" style="margin:16px 0"><b>Task:</b> ${esc(ch.task)}</p>
      <form id="pvForm" class="stack">
        <textarea class="code" name="code" spellcheck="false">${esc(ch.snippet)}</textarea>
        ${ch.questions.map((q) => `<div class="field"><label>${esc(q.q)}</label><textarea class="input" name="${q.id}" required></textarea></div>`).join('')}
        <button class="btn btn-primary" type="submit">Submit for verification</button>
      </form><div id="pvOut"></div></section>`;
    box.scrollIntoView({ behavior: 'smooth' });
    $('#pvForm', root).onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const btn = e.target.querySelector('button[type=submit]'); busy(btn, true, 'Grading…');
      const out = await api(`/api/me/proveit/${ch.id}`, { method: 'POST', body: { code: f.code, answers: { q1: f.q1, q2: f.q2, q3: f.q3 } } }).finally(() => busy(btn, false));
      $('#pvOut', root).innerHTML = `<div class="card ${out.pass ? 'ink' : 'orange'}" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h3 class="h3">${out.pass ? 'Verified ✓' : 'Not verified yet'} · ${Math.round(out.score * 100)}%</h3>${sourceBadge(out.source)}</div><ul>${out.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>${out.pass ? '<a class="btn btn-primary btn-sm" href="#/s/profile">See your graph →</a>' : '<p class="small">Try again with a more specific explanation, or ask your mentor for an attestation.</p>'}</div>`;
      if (out.pass) toast(`<b>${esc(SKILL_MAP[ch.skill]?.name)}</b> verified by Prove-it`, 'ink');
    };
  }));
}

/* ===================== 3. Mock drive ===================== */
const KEY = 'sc.mock';
export async function mock(root, ctx) {
  const id = sessionStorage.getItem(KEY);
  if (id) {
    const a = await api(`/api/me/mock/${id}`, { quiet: true }).catch(() => null);
    if (a && a.stage !== 'done') return runAttempt(root, ctx, a);
    if (a?.report && location.hash.endsWith('report')) return report(root, a.report);
  }
  const [p, hist] = await Promise.all([api('/api/me/profile'), api('/api/me/mock')]);
  if (!ctx.alive()) return;
  root.innerHTML = `${head('Mock drive · 3 rounds', 'Rehearse the <em>real drive.</em>', 'Aptitude (30 questions, a unique set for you), a machine test (2 coding problems, auto-graded in a sandbox with hidden tests) and a role interview. Then a personal report and a learning path.')}
    <div class="split"><div class="stack">
      <div class="grid-3">${[['01', 'Aptitude', '30 questions · different numbers for every student'], ['02', 'Machine test', '2 problems · 10 marks each · hidden tests'], ['03', 'Interview', '3 role questions · scored out of 10']].map(([n, t, d]) => `<div class="card"><p class="eyebrow">Round ${n}</p><h3 class="h3">${t}</h3><p class="small muted">${d}</p></div>`).join('')}</div>
      <div class="card"><div class="row"><label class="label" for="role">Target role</label><select class="input" id="role" style="width:auto">${p.roles.map((r) => `<option value="${r.id}" ${r.id === p.user.target ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select><button class="btn btn-primary" id="start">Start mock drive →</button></div></div>
    </div>
    <aside class="card"><h3 class="h3" style="margin-bottom:10px">Your attempts</h3>${hist.length ? `<ul class="list-plain">${hist.map((h) => `<li class="row" style="justify-content:space-between"><span>${fmtDate(h.created_at)} · ${esc(h.role_id)}</span>${h.stage === 'done' ? `<button class="btn btn-sm" data-rep="${h.id}">${Math.round(h.total)}% · report</button>` : `<button class="btn btn-sm" data-resume="${h.id}">resume</button>`}</li>`).join('')}</ul>` : '<p class="muted small">No attempts yet.</p>'}</aside></div>`;
  $('#start', root).onclick = async (e) => {
    busy(e.currentTarget, true, 'Preparing your paper…');
    const a = await api('/api/me/mock', { method: 'POST', body: { roleId: $('#role', root).value } }).finally(() => busy(e.currentTarget, false));
    sessionStorage.setItem(KEY, a.id);
    runAttempt(root, ctx, a);
  };
  $$('[data-rep]', root).forEach((b) => b.onclick = async () => { const a = await api(`/api/me/mock/${b.dataset.rep}`); report(root, a.report); });
  $$('[data-resume]', root).forEach((b) => b.onclick = async () => { sessionStorage.setItem(KEY, b.dataset.resume); runAttempt(root, ctx, await api(`/api/me/mock/${b.dataset.resume}`)); });
}

function steps(stage) {
  const order = ['aptitude', 'machine', 'interview'];
  const i = order.indexOf(stage);
  return `<div class="round-steps">${['Aptitude', 'Machine test', 'Interview'].map((l, j) => `<span class="${j < i ? 'done' : j === i ? 'on' : ''}">${j + 1}. ${l}</span>`).join('')}</div>`;
}

function runAttempt(root, ctx, a) {
  if (a.stage === 'aptitude') return aptitudeRound(root, ctx, a);
  if (a.stage === 'machine') return machineRound(root, ctx, a);
  if (a.stage === 'interview') return interviewRound(root, ctx, a);
}

function aptitudeRound(root, ctx, a) {
  const ans = {};
  root.innerHTML = `${head(`Mock drive · ${esc(a.roleName)}`, 'Round 1 · <em>Aptitude</em>', '30 questions. This paper was generated for you alone — your neighbour has different numbers.', `<div class="stack" style="justify-items:end">${steps('aptitude')}<span class="timer" id="timer">30:00</span></div>`)}
    <div class="apt-grid">${a.paper.aptitude.map((q, i) => `<div class="card apt-q"><span class="mono small muted">Q${i + 1} · ${esc(q.topicLabel)}</span><p class="q">${esc(q.q)}</p><div class="apt-opts">${q.options.map((o, k) => `<button data-q="${q.id}" data-k="${k}">${esc(o)}</button>`).join('')}</div></div>`).join('')}</div>
    <div class="row" style="margin-top:20px;justify-content:space-between"><span class="mono small" id="answered">0 / 30 answered</span><button class="btn btn-primary" id="submitApt">Submit aptitude →</button></div>`;
  let left = 30 * 60;
  const tm = setInterval(() => { left--; const el = $('#timer', root); if (!el) return clearInterval(tm); el.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`; if (left <= 0) { clearInterval(tm); $('#submitApt', root)?.click(); } }, 1000);
  ctx.onLeave(() => clearInterval(tm));
  $('.apt-grid', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    ans[b.dataset.q] = Number(b.dataset.k);
    $$(`[data-q="${b.dataset.q}"]`, root).forEach((x) => x.classList.toggle('on', x === b));
    $('#answered', root).textContent = `${Object.keys(ans).length} / 30 answered`;
  });
  $('#submitApt', root).onclick = async (e) => {
    busy(e.currentTarget, true, 'Grading…');
    const out = await api(`/api/me/mock/${a.id}/aptitude`, { method: 'POST', body: { answers: ans } }).finally(() => busy(e.currentTarget, false));
    clearInterval(tm);
    toast(`Aptitude: <b>${out.correct}/${out.total}</b>`, 'ink');
    machineRound(root, ctx, await api(`/api/me/mock/${a.id}`));
  };
}

function machineRound(root, ctx, a) {
  root.innerHTML = `${head(`Mock drive · ${esc(a.roleName)}`, 'Round 2 · <em>Machine test</em>', 'Write JavaScript. "Run samples" executes your code in an isolated sandbox; hidden tests run when you submit. 10 marks per problem.', steps('machine'))}
    ${a.paper.machine.map((pb, i) => `<section class="card" style="margin-bottom:20px"><div class="card-title"><h3 class="h3">${i + 1}. ${esc(pb.title)}</h3><span class="badge">${esc(pb.level)} · ${esc(pb.pattern)}</span></div>
      <p>${esc(pb.statement).replace(/`([^`]+)`/g, '<code>$1</code>')}</p>
      <p class="mono small muted">Samples: ${pb.samples.map((s) => `${esc(JSON.stringify(s.args))} → ${esc(JSON.stringify(s.expected))}`).join(' · ')} · +${pb.hiddenCount} hidden tests</p>
      <textarea class="code" data-code="${pb.id}" spellcheck="false">${esc(pb.starter)}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn btn-sm" data-run="${pb.id}">▶ Run samples</button><span class="mono small muted" data-ms="${pb.id}"></span></div><div class="tests" data-out="${pb.id}" style="margin-top:10px"></div></section>`).join('')}
    <div class="row" style="justify-content:flex-end"><button class="btn btn-primary" id="submitCode">Submit machine test →</button></div>`;
  $$('.code', root).forEach((ta) => ta.addEventListener('keydown', (e) => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 2; } }));
  $$('[data-run]', root).forEach((b) => b.onclick = async () => {
    busy(b, true, 'Running…');
    const out = await api('/api/me/run', { method: 'POST', body: { problemId: b.dataset.run, code: $(`[data-code="${b.dataset.run}"]`, root).value } }).finally(() => busy(b, false));
    $(`[data-ms="${b.dataset.run}"]`, root).textContent = `${out.ms} ms · sandboxed process`;
    $(`[data-out="${b.dataset.run}"]`, root).innerHTML = out.error ? `<div class="fail">${esc(out.error)}</div>` : out.results.map((r) => `<div class="${r.pass ? 'pass' : 'fail'}">${r.pass ? '✓' : '✗'} solve(${esc(JSON.stringify(r.args).slice(1, -1))}) → ${esc(JSON.stringify(r.got ?? r.error))} ${r.pass ? '' : `· expected ${esc(JSON.stringify(r.expected))}`}</div>`).join('');
  });
  $('#submitCode', root).onclick = async (e) => {
    busy(e.currentTarget, true, 'Running hidden tests…');
    const codes = Object.fromEntries($$('[data-code]', root).map((t) => [t.dataset.code, t.value]));
    const out = await api(`/api/me/mock/${a.id}/machine`, { method: 'POST', body: { codes } }).finally(() => busy(e.currentTarget, false));
    toast(`Machine test: <b>${out.marks}/20</b>`, 'ink');
    interviewRound(root, ctx, await api(`/api/me/mock/${a.id}`));
  };
}

function interviewRound(root, ctx, a) {
  root.innerHTML = `${head(`Mock drive · ${esc(a.roleName)}`, 'Round 3 · <em>Interview</em>', 'Answer as you would speak in the interview: 80–150 words, with a concrete example.', steps('interview'))}
    <form id="ivForm" class="stack">${a.paper.interview.map((q, i) => `<div class="card"><p class="eyebrow">Question ${i + 1} · ${esc(SKILL_MAP[q.focus]?.name || q.focus)}</p><p class="h3" style="font-size:24px;margin-bottom:12px">${esc(q.q)}</p><textarea class="input" name="${q.id}" rows="5" required></textarea><span class="mono small muted" data-wc="${q.id}">0 words</span></div>`).join('')}
      <div class="row" style="justify-content:flex-end"><button class="btn btn-primary" type="submit">Finish & get my report →</button></div></form>`;
  $('#ivForm', root).addEventListener('input', (e) => { if (e.target.name) { const w = e.target.value.trim().split(/\s+/).filter(Boolean).length; const el = $(`[data-wc="${e.target.name}"]`, root); if (el) el.textContent = `${w} words`; } });
  $('#ivForm', root).onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button'); busy(btn, true, 'Scoring your answers…');
    const out = await api(`/api/me/mock/${a.id}/interview`, { method: 'POST', body: { responses: Object.fromEntries(new FormData(e.target)) } }).finally(() => busy(btn, false));
    sessionStorage.removeItem(KEY);
    report(root, out.report);
  };
}

function report(root, r) {
  const [apt, mach, intv] = r.rounds;
  root.innerHTML = `${head(`Personal report · ${esc(r.roleName)}`, `${r.overall}% <em>overall.</em>`, esc(r.summary), `<a class="btn btn-primary" href="#/s/learning">Open my learning path →</a>`)}
    <div class="grid-3">${r.rounds.map((x) => `<div class="card"><p class="eyebrow">${esc(x.label)}</p><span style="font-weight:800;letter-spacing:-.03em;font-size:58px;line-height:1">${x.score}<small class="mono" style="font-size:14px">/${x.max}</small></span>${x.source ? `<div style="margin-top:6px">${sourceBadge(x.source)}</div>` : ''}</div>`).join('')}</div>
    <div class="grid-2" style="margin-top:22px">
      <section class="card"><h3 class="h3" style="margin-bottom:12px">Aptitude by topic</h3><div class="bars">${apt.byTopic.sort((a, b) => a.correct / a.total - b.correct / b.total).map((t) => `<div class="bar-row"><span>${esc(t.label)}</span><span class="track"><i style="width:${(t.correct / t.total) * 100}%;background:${t.correct / t.total < 0.5 ? 'var(--orange)' : 'var(--cobalt)'}"></i></span><span class="val">${t.correct}/${t.total}</span></div>`).join('')}</div></section>
      <section class="card"><h3 class="h3" style="margin-bottom:12px">Where you lost marks</h3><table class="results-table"><thead><tr><th>Round</th><th>Where</th><th>Lost</th></tr></thead><tbody>${r.lostMarks.map((l) => `<tr><td>${esc(l.round)}</td><td>${esc(l.where)}</td><td class="mono">−${l.lost}</td></tr>`).join('')}</tbody></table></section>
    </div>
    <div class="grid-2" style="margin-top:22px">
      <section class="card"><h3 class="h3" style="margin-bottom:12px">Machine test</h3>${mach.problems.map((pb) => `<div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1.5px dashed var(--line)"><span><b>${esc(pb.title)}</b> <span class="muted small">${esc(pb.pattern)}</span>${pb.error ? `<br><span class="small" style="color:var(--orange)">${esc(pb.error)}</span>` : ''}</span><span class="mono">${pb.passed}/${pb.total} tests · ${pb.marks}/10</span></div>`).join('')}</section>
      <section class="card"><h3 class="h3" style="margin-bottom:12px">Interview feedback</h3>${intv.questions.map((q) => `<div style="padding:8px 0;border-bottom:1.5px dashed var(--line)"><div class="row" style="justify-content:space-between"><b class="small">${esc(q.q)}</b><span class="mono">${q.score}/10</span></div><span class="small muted">${esc(q.verdict)} ${q.missed?.length ? `· missed: ${esc(q.missed.slice(0, 4).join(', '))}` : ''}</span></div>`).join('')}</section>
    </div>
    <section class="card ink" style="margin-top:22px"><p class="eyebrow">Weak topics → your learning path</p><div class="chips">${r.weakTopics.map((w) => `<span class="chip static" style="background:var(--orange);color:var(--ink)">${esc(w.round)} · ${esc(w.label)}</span>`).join('') || '<span>None — you are drive-ready.</span>'}</div><p class="small" style="margin-top:12px">Each round also added <b>assessment evidence</b> to your skill graph. Scores of 70% or more verify the skill.</p></section>`;
}

/* ===================== 4. Learning path ===================== */
export async function learning(root, ctx) {
  const p = await api('/api/me/profile');
  if (!ctx.alive()) return;
  const todo = p.learning.filter((l) => l.status === 'todo'), done = p.learning.filter((l) => l.status === 'done');
  const icon = { practice: 'Practice', check: 'Skill check', project: 'Mini project', retake: 'Retake' };
  const card = (l) => `<div class="card ${l.status === 'done' ? 'flat' : ''}" style="${l.status === 'done' ? 'opacity:.6' : ''}">
    <div class="card-title"><span class="badge ${l.kind === 'check' ? 'orange' : l.kind === 'project' ? 'cobalt' : ''}">${icon[l.kind] || l.kind}</span>${l.skill_id ? `<span class="mono small muted">${esc(SKILL_MAP[l.skill_id]?.name || '')}</span>` : ''}</div>
    <h3 class="h3" style="font-size:22px">${esc(l.title)}</h3>
    ${l.detail.why ? `<p class="small muted">Why: ${esc(l.detail.why)}</p>` : ''}
    ${l.detail.desc ? `<p class="small">${esc(l.detail.desc)}</p>` : ''}
    ${l.detail.steps ? `<ol class="small">${l.detail.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
    ${l.detail.resources ? `<p class="small">${l.detail.resources.map(([n, u]) => (safeUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)} ↗</a>` : esc(n))).join(' · ')}</p>` : ''}
    <p class="notice small"><b>Produces:</b> ${esc(l.detail.produces || '')}</p>
    ${l.status === 'todo' ? `<div class="row" style="margin-top:10px">${l.kind === 'check' ? `<button class="btn btn-ink btn-sm" data-check="${esc(l.skill_id)}">Take skill check</button>` : l.kind === 'retake' ? '<a class="btn btn-ink btn-sm" href="#/s/mock">Retake mock drive</a>' : l.kind === 'project' ? `<a class="btn btn-sm" href="#/s/profile">Re-sync GitHub when built</a><button class="btn btn-sm" data-done="${l.id}">Mark built</button>` : `<button class="btn btn-sm" data-done="${l.id}">Mark practised</button>`}</div>` : '<span class="badge ok">done</span>'}
  </div>`;
  root.innerHTML = `${head('Gap-bridging learning path', 'Close gaps <em>before the drive.</em>', 'Built from your latest mock drive report and the verified gaps for your target role. Every task produces new evidence, not just a course certificate.', '<button class="btn btn-sm" id="rebuild">Rebuild from latest report</button>')}
    ${p.learning.length ? '' : '<div class="card orange"><h3 class="h3">No path yet</h3><p>Take a mock drive, and your path will be built from where you lost marks.</p><a class="btn btn-ink btn-sm" href="#/s/mock">Start mock drive →</a></div>'}
    <div class="grid-3">${todo.map(card).join('')}</div>
    ${done.length ? `<h3 class="h3" style="margin:28px 0 14px">Completed (${done.length})</h3><div class="grid-3">${done.map(card).join('')}</div>` : ''}`;
  $('#rebuild', root).onclick = async () => { const o = await api('/api/me/learning/rebuild', { method: 'POST' }); toast(`Path rebuilt · ${o.items} items`, 'ink'); ctx.go('#/s/learning'); };
  $$('[data-done]', root).forEach((b) => b.onclick = async () => { await api(`/api/me/learning/${b.dataset.done}/done`, { method: 'POST' }); ctx.go('#/s/learning'); });
  $$('[data-check]', root).forEach((b) => b.onclick = () => skillCheck(b.dataset.check, ctx));
}

/* ===================== 5. Drives & eligibility ===================== */
export async function drives(root, ctx) {
  const list = await api('/api/me/drives');
  if (!ctx.alive()) return;
  root.innerHTML = `${head('My drives', 'Eligible? <em>Here is exactly why.</em>', 'Every decision is computed from versioned rules and the exact inputs shown, hashed so it can be reproduced. Not eligible? Appeal and a T&P officer will review it.')}
    <div class="stack">${list.map((d) => `<section class="card">
      <div class="card-title"><div><p class="eyebrow">${fmtDay(d.date)} · ${esc(d.slot)} · ${esc(d.venue || '')}</p><h3 class="h3">${esc(d.company)} — ${esc(d.title)}</h3><span class="mono small muted">${d.ctc ? `${d.ctc} LPA · ` : ''}${d.rounds.map(esc).join(' → ')}</span></div>
        <div class="stack" style="justify-items:end;gap:6px">${d.decision.eligible ? '<span class="badge ok">Eligible</span>' : '<span class="badge red">Not eligible</span>'}<span class="hash">rules v${d.decision.ruleVersion} · inputs ${esc(d.decision.inputsHash.slice(0, 16))}…</span></div></div>
      <ul class="list-plain">${d.decision.results.map((r) => `<li class="small" style="color:${r.pass ? 'var(--green)' : 'var(--orange)'};font-weight:600">${esc(r.explain)}</li>`).join('')}</ul>
      ${d.decision.override ? `<p class="notice small">Officer review: <b>${d.decision.override.eligible ? 'eligibility granted' : 'appeal declined'}</b> by ${esc(d.decision.override.by)}${d.decision.override.note ? ` — "${esc(d.decision.override.note)}"` : ''}</p>` : ''}
      <div class="row" style="margin-top:12px">${d.application ? `<span class="badge cobalt">${esc(d.application.replace('_', ' '))}</span>` : d.decision.eligible ? `<button class="btn btn-primary btn-sm" data-apply="${d.id}">Apply</button>` : d.appeal ? `<span class="badge">appeal ${esc(d.appeal.status)}</span>` : `<button class="btn btn-sm" data-appeal="${d.id}" data-co="${esc(d.company)}">Appeal this decision</button>`}</div>
    </section>`).join('') || '<p class="muted">No upcoming drives.</p>'}</div>`;
  $$('[data-apply]', root).forEach((b) => b.onclick = async () => { await api(`/api/me/drives/${b.dataset.apply}/apply`, { method: 'POST' }); toast('Application submitted', 'ink'); ctx.go('#/s/drives'); });
  $$('[data-appeal]', root).forEach((b) => b.onclick = async () => {
    const res = await modal(`<form><p class="eyebrow">Appeal · ${esc(b.dataset.co)}</p><h3 class="h3" style="margin-bottom:12px">Tell the T&P officer why</h3><textarea class="input" name="reason" placeholder="e.g. My revaluation result is pending…" required></textarea><div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn btn-sm" data-v="cancel">Cancel</button><button type="button" class="btn btn-primary btn-sm" data-v="send">Send appeal</button></div></form>`);
    if (!res) return;
    await api(`/api/me/drives/${b.dataset.appeal}/appeal`, { method: 'POST', body: { reason: res.form.reason } });
    toast('Appeal sent to your T&P officer', 'ink'); ctx.go('#/s/drives');
  });
}

/* ===================== 6. Resume ===================== */
export async function resume(root, ctx) {
  const r = await api('/api/me/resume');
  if (!ctx.alive()) return;
  root.innerHTML = `<div class="no-print">${head('One-click resume', 'Generated from <em>evidence.</em>', 'You never upload a PDF. This resume is built from your verified profile — every skill links back to proof.', '<div class="row"><button class="btn btn-primary" id="print">Save as PDF</button><button class="btn btn-sm" id="copy">Copy text</button></div>')}</div>
    <article class="resume" id="resume">
      <h1>${esc(r.user.name)}</h1>
      <p class="mono small">${esc(r.user.email)} · ${esc(r.user.branch)}, ${esc(r.tenant.name)}, ${esc(r.tenant.city)} · CGPA ${r.user.cgpa}${r.user.github ? ` · github.com/${esc(r.user.github)}` : ''}${r.user.leetcode ? ` · leetcode.com/u/${esc(r.user.leetcode)}` : ''}</p>
      <h4>Objective</h4><p>Final-year ${esc(r.user.branch)} student targeting <b>${esc(r.target)}</b> roles, with skills verified through code, assessments and mentor review.</p>
      <h4>Verified skills</h4><p>${r.verified.map((s) => `${esc(s.name)}<span class="vbadge">VERIFIED</span>`).join(', ') || '—'}</p>
      ${r.linked.length ? `<p><b>Also evidenced:</b> ${r.linked.map((s) => esc(s.name)).join(', ')}</p>` : ''}
      ${r.repos.length ? `<h4>Projects</h4>${r.repos.map((p) => `<p><b>${esc(p.name)}</b> — ${esc(p.desc || 'Source on GitHub')}${p.skills?.length ? ` <i>(${esc(p.skills.join(', '))})</i>` : ''}<br><span class="mono small">${esc(p.url || '')}</span></p>`).join('')}` : ''}
      ${r.leetcode ? `<h4>Problem solving</h4><p>${r.leetcode.solved} LeetCode problems solved (${r.leetcode.easy} easy · ${r.leetcode.medium} medium · ${r.leetcode.hard} hard).</p>` : ''}
      ${r.mock ? `<h4>Assessments</h4><p>Mock placement drive (${esc(r.mock.role)}): ${r.mock.rounds.map((x) => `${esc(x.label)} ${x.score}/${x.max}`).join(' · ')}.</p>` : ''}
      ${r.certs.length ? `<h4>Certifications</h4><p>${r.certs.map(esc).join(' · ')}</p>` : ''}
      <p class="mono small" style="margin-top:26px;color:#666">Generated by Skyline Campus on ${fmtDate(r.generatedAt)} · skills marked VERIFIED are backed by evidence your T&P cell can audit.</p>
    </article>`;
  $('#print', root).onclick = () => window.print();
  $('#copy', root).onclick = async () => { try { await navigator.clipboard.writeText($('#resume', root).innerText); toast('Resume text copied', 'ink'); } catch { toast('Copy blocked — select the text manually', 'orange'); } };
}

/* ===================== 7. Privacy & consent ===================== */
export async function privacy(root, ctx) {
  const [p, log] = await Promise.all([api('/api/me/profile'), api('/api/me/access-log')]);
  if (!ctx.alive()) return;
  const c = p.user.consent;
  const tg = (k, label, sub) => `<label class="row" style="justify-content:space-between;padding:12px 0;border-bottom:1.5px dashed var(--line);flex-wrap:nowrap"><span><b>${label}</b><br><span class="small muted">${sub}</span></span><input type="checkbox" data-c="${k}" ${c[k] !== false ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--orange)"></label>`;
  root.innerHTML = `${head('Privacy & consent · DPDP Act 2023', 'Your data, <em>your call.</em>', 'You decide what is shared, you can withdraw access any time, and you can see who looked at your profile and why.')}
    <div class="grid-2">
      <section class="card"><h3 class="h3" style="margin-bottom:6px">Consent</h3>
        ${tg('recruiterVisible', 'Visible to approved recruiters', 'Only verified / evidence-linked skills are shown, never raw scores')}
        ${tg('analytics', 'Use my data for placement-readiness analytics', 'Lets your T&P cell offer early mentoring; nobody is labelled "at-risk" without a human review')}
        ${tg('notices', 'Drive and training notices', 'Email notices about drives you are eligible for')}
        <div class="row" style="justify-content:space-between;padding:12px 0"><span><b>GitHub (read-only)</b><br><span class="small muted">${p.user.github ? `Connected as ${esc(p.user.github)}` : 'Not connected'}</span></span>${p.user.github ? '<button class="btn btn-sm" id="revoke">Withdraw & delete GitHub evidence</button>' : '<a class="btn btn-sm" href="#/s/profile">Connect</a>'}</div>
        <div class="row" style="margin-top:8px"><button class="btn btn-ink btn-sm" id="export">Download all my data (JSON)</button><button class="btn btn-sm" id="erase" style="color:#be123c;border-color:#fecdd3">Erase my account</button></div>
        <p class="small muted" style="margin:12px 0 0">Retention: evidence and reports are kept while you are enrolled and for 12 months after graduation, then deleted. The audit log keeps only the fact that an action happened (a legal record), never your content.</p>
      </section>
      <section class="card"><h3 class="h3" style="margin-bottom:10px">Who accessed my profile</h3>
        ${log.length ? `<table class="results-table"><thead><tr><th>When</th><th>Who</th><th>Purpose</th></tr></thead><tbody>${log.map((l) => `<tr><td class="mono small">${fmtDate(l.ts)}</td><td>${esc(l.actor)} <span class="muted small">(${esc(l.actor_role)})</span></td><td class="small">${esc(l.purpose)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Nobody has opened your profile yet.</p>'}
      </section>
    </div>
    <section class="card" style="margin-top:22px"><h3 class="h3" style="margin-bottom:10px">Why every score, in plain words</h3>
      <div class="stack" style="gap:6px">${p.skills.map((s) => `<div class="row" style="flex-wrap:nowrap;justify-content:space-between;padding:8px 0;border-bottom:1.5px dashed var(--line)"><span><b>${esc(s.name)}</b> — <span class="small">${esc(s.reason)}</span></span>${stateChip(s.state)}</div>`).join('')}
      <div class="row" style="flex-wrap:nowrap;justify-content:space-between;padding:8px 0"><span><b>Readiness ${p.readiness.pct}%</b> — <span class="small">weighted share of the ${esc(p.roles.find((r) => r.id === p.user.target)?.name)} requirements you have proven: verified counts fully, evidence-linked counts half, observed a quarter, and self-claims count zero.</span></span></div></div>
    </section>`;
  $$('[data-c]', root).forEach((cb) => cb.onchange = async () => { await api('/api/me/consent', { method: 'POST', body: { [cb.dataset.c]: cb.checked } }); toast('Consent updated · logged in the audit trail', 'ink'); });
  $('#revoke', root)?.addEventListener('click', async () => {
    const ok = await modal(`<p class="h3" style="font-size:26px">Withdraw GitHub access and delete all evidence that came from it?</p><div class="row" style="justify-content:flex-end;margin-top:18px"><button class="btn btn-sm" data-v="cancel">Cancel</button><button class="btn btn-ink btn-sm" data-v="yes">Withdraw & delete</button></div>`);
    if (!ok) return;
    const out = await api('/api/me/github', { method: 'DELETE' });
    toast(`Removed ${out.removed} evidence items`, 'ink'); ctx.go('#/s/privacy');
  });
  $('#export', root).onclick = async () => { const d = await api('/api/me/export'); download(`skyline-campus-my-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(d, null, 2)); };
  $('#erase', root).onclick = async () => {
    const res = await modal(`<form><p class="eyebrow">Right to erasure · DPDP Act 2023</p><h3 class="h3" style="margin-bottom:8px">Erase your account and all your data?</h3><p class="small muted">Evidence, skill states, mock drives, learning path, applications and credentials are deleted permanently. Type <b>ERASE</b> to confirm.</p><input class="input" name="confirm" placeholder="ERASE"><div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn btn-sm" data-v="cancel">Cancel</button><button type="button" class="btn btn-ink btn-sm" data-v="erase">Erase permanently</button></div></form>`);
    if (!res) return;
    await api('/api/me/erase', { method: 'POST', body: { confirm: res.form.confirm } });
    toast('Your data was erased', 'ink');
    window.dispatchEvent(new Event('skyline:session'));
  };
}
