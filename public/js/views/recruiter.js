import { $, $$, esc, api, toast, stateChip, fmtDate, drawer, modal, busy, safeUrl } from '../ui.js';
import { SKILLS, ROLES } from '../data.js';

export async function shortlist(root, ctx) {
  const [reqs, sl] = await Promise.all([api('/api/recruiter/requirements'), api('/api/recruiter/shortlist')]);
  if (!ctx.alive()) return;
  root.innerHTML = `<header class="page-head"><div><p class="eyebrow">Recruiter · ${esc(ctx.session.user.org)}</p><h1 class="h2">Requirements & <em>shortlist.</em></h1><p class="lede">Save what you are hiring for, keep a shortlist with structured feedback, and track interview requests approved by the college.</p></div></header>
    <div class="split"><div class="stack">
      <section class="card"><div class="card-title"><h3 class="h3">My shortlist</h3><span class="small muted">${sl.candidates.length} candidates</span></div>
        ${sl.candidates.length ? `<table class="results-table"><thead><tr><th>Candidate</th><th>Decision</th><th>Interview request</th></tr></thead><tbody>${sl.candidates.map((c) => `<tr><td><b>${esc(c.name)}</b><br><span class="small muted">${esc(c.branch)} · CGPA ${c.cgpa}</span>${c.note ? `<br><span class="small">“${esc(c.note)}”</span>` : ''}</td><td><span class="badge ${c.decision === 'shortlist' ? 'ok' : c.decision === 'reject' ? 'red' : ''}">${esc(c.decision)}</span></td><td>${c.request ? `<span class="badge ${c.request === 'approved' ? 'ok' : ''}">${esc(c.request)}</span>` : '<span class="small muted">—</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Shortlist candidates from the talent search.</p>'}</section>
      <section class="card"><h3 class="h3" style="margin-bottom:10px">Interview requests</h3>${sl.requests.length ? `<ul class="list-plain">${sl.requests.map((r) => `<li class="row" style="justify-content:space-between"><span class="small">${esc(r.title)}</span><span class="badge ${r.status === 'approved' ? 'ok' : r.status === 'rejected' ? 'red' : 'orange'}">${esc(r.status)}</span></li>`).join('')}</ul>` : '<p class="muted small">No requests yet.</p>'}</section>
    </div>
    <aside class="stack sticky">
      <form class="card" id="reqForm"><h3 class="h3" style="margin-bottom:10px">New requirement</h3>
        <input class="input" name="title" placeholder="e.g. Backend interns · Jan 2027" required>
        <select class="input" name="roleId" style="margin-top:8px">${ROLES.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select>
        <div class="chips" id="reqSkills" style="margin-top:10px">${SKILLS.slice(0, 24).map((s) => `<button type="button" class="chip sm" data-sk="${s.id}">${esc(s.name.replace(/\s*\(.*\)/, ''))}</button>`).join('')}</div>
        <button class="btn btn-primary btn-sm" style="margin-top:12px">Save requirement</button></form>
      <section class="card"><h3 class="h3" style="margin-bottom:10px">Saved requirements</h3>${reqs.length ? `<ul class="list-plain">${reqs.map((q) => `<li><b class="small">${esc(q.title)}</b><br><span class="small muted">${q.skills.map((k) => esc(SKILLS.find((s) => s.id === k)?.name || k)).join(', ')} · ${q.minState === 'verified' ? 'verified only' : 'evidence-linked+'}</span> <button class="link-btn" data-run="${q.id}">search →</button> <button class="link-btn" data-del="${q.id}">remove</button></li>`).join('')}</ul>` : '<p class="muted small">None yet.</p>'}</section>
    </aside></div>`;
  const picked = new Set();
  $$('#reqSkills [data-sk]', root).forEach((b) => b.onclick = () => { b.classList.toggle('on'); b.classList.contains('on') ? picked.add(b.dataset.sk) : picked.delete(b.dataset.sk); });
  $('#reqForm', root).onsubmit = async (e) => { e.preventDefault(); await api('/api/recruiter/requirements', { method: 'POST', body: { ...Object.fromEntries(new FormData(e.target)), skills: [...picked], minState: 'evidence_linked' } }); toast('Requirement saved', 'ink'); shortlist(root, ctx); };
  $$('[data-del]', root).forEach((b) => b.onclick = async () => { await api(`/api/recruiter/requirements/${b.dataset.del}`, { method: 'DELETE' }); shortlist(root, ctx); });
  $$('[data-run]', root).forEach((b) => b.onclick = () => { sessionStorage.setItem('sc.req', JSON.stringify(reqs.find((q) => q.id === b.dataset.run))); ctx.go('#/r/search'); });
}

export async function search(root, ctx) {
  let saved = null; try { saved = JSON.parse(sessionStorage.getItem('sc.req') || 'null'); sessionStorage.removeItem('sc.req'); } catch { /* ignore */ }
  const picked = new Set(saved?.skills || ['python', 'sql', 'dsa']);
  root.innerHTML = `<header class="page-head"><div><p class="eyebrow">Recruiter · ${esc(ctx.session.user.org)}</p><h1 class="h2">Search by <em>verified</em> skill.</h1><p class="lede">Every match comes with reason codes and links to the proof. No secret ranking scores, and only students who opted in are shown.</p></div></header>
    <section class="card"><div class="row" style="justify-content:space-between"><div class="chips" id="chips">${SKILLS.map((s) => `<button class="chip ${picked.has(s.id) ? 'on' : ''}" data-sk="${s.id}">${esc(s.name.replace(/\s*\(.*\)/, ''))}</button>`).join('')}</div></div>
      <div class="row" style="margin-top:14px"><div class="seg" id="min"><button class="on" data-v="verified">Verified only</button><button data-v="evidence_linked">Evidence-linked or better</button></div><button class="btn btn-primary" id="go">Search talent →</button><span class="mono small muted" id="engine"></span></div></section>
    <div id="results" style="margin-top:22px"></div>`;
  let minState = saved?.minState || 'verified';
  $$('#min button', root).forEach((x) => x.classList.toggle('on', x.dataset.v === minState));
  $$('#chips [data-sk]', root).forEach((b) => b.onclick = () => { b.classList.toggle('on'); b.classList.contains('on') ? picked.add(b.dataset.sk) : picked.delete(b.dataset.sk); });
  $$('#min button', root).forEach((b) => b.onclick = () => { minState = b.dataset.v; $$('#min button', root).forEach((x) => x.classList.toggle('on', x === b)); });
  $('#go', root).onclick = async (e) => {
    busy(e.currentTarget, true, 'Traversing graph…');
    const o = await api('/api/recruiter/search', { method: 'POST', body: { skills: [...picked], minState } }).finally(() => busy(e.currentTarget, false));
    if (!ctx.alive() || !$('#engine', root)) return; // user navigated away while the query ran
    $('#engine', root).textContent = o.engine === 'neo4j' ? 'Cypher query on Neo4j' : 'SQL graph';
    $('#results', root).innerHTML = `<div class="grid-2">${o.results.map((r) => `<section class="card"><div class="card-title"><div><h3 class="h3" style="font-size:24px">${esc(r.name)}</h3><span class="mono small muted">${esc(r.branch)} · CGPA ${r.cgpa}</span></div><span class="badge cobalt">${r.matched}/${r.of} skills</span></div>
      <ul class="list-plain small">${r.reasons.map((x) => `<li>✓ ${esc(x)}</li>`).join('')}</ul>${r.proofs.length ? `<p class="small muted" style="margin-top:6px">Proof: ${r.proofs.map(esc).join(' · ')}</p>` : ''}
      <div class="row" style="margin-top:10px"><button class="btn btn-sm" data-view="${r.id}">View verified profile</button><button class="btn btn-sm" data-fb="${r.id}" data-name="${esc(r.name)}">★ Shortlist</button><button class="btn btn-primary btn-sm" data-req="${r.id}" data-name="${esc(r.name)}">Request interview</button></div></section>`).join('') || '<p class="muted">No students match. Try "evidence-linked or better".</p>'}</div>`;
    $$('[data-fb]', root).forEach((b) => b.onclick = async () => {
      const res = await modal(`<form><p class="eyebrow">Feedback · ${esc(b.dataset.name)}</p><h3 class="h3" style="margin-bottom:10px">Your decision</h3><select class="input" name="decision"><option value="shortlist">Shortlist</option><option value="hold">Hold</option><option value="reject">Not a fit</option></select><textarea class="input" name="note" placeholder="Note (visible to the T&P officer)" style="margin-top:8px"></textarea><div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn btn-sm" data-v="cancel">Cancel</button><button type="button" class="btn btn-primary btn-sm" data-v="ok">Save</button></div></form>`);
      if (!res) return;
      await api(`/api/recruiter/candidate/${b.dataset.fb}/feedback`, { method: 'POST', body: res.form });
      toast('Saved to your shortlist', 'ink');
    });
    $$('[data-view]', root).forEach((b) => b.onclick = async () => {
      const c = await api(`/api/recruiter/candidate/${b.dataset.view}`);
      drawer(`<p class="eyebrow">${esc(c.branch)} · CGPA ${c.cgpa} · aiming for ${esc(c.target || '')}</p><h2 class="h2" style="font-size:40px">${esc(c.name)}</h2><p class="small muted">You see verified and evidence-linked skills only. This view is logged and shown to the student.</p>
        <div class="stack" style="gap:10px;margin-top:12px">${c.skills.map((s) => `<div class="card flat" style="padding:12px"><div class="row" style="justify-content:space-between"><b>${esc(s.name)}</b>${stateChip(s.state)}</div><p class="small muted" style="margin:4px 0">${esc(s.reason)}</p><ul class="list-plain small">${s.evidence.slice(0, 4).map((e) => `<li>· ${esc(e.kind)} — ${esc(e.source)} (${esc(e.at || '')})${safeUrl(e.url) ? ` <a href="${esc(e.url)}" target="_blank" rel="noopener">↗</a>` : ''}</li>`).join('')}</ul></div>`).join('')}</div>`);
    });
    $$('[data-req]', root).forEach((b) => b.onclick = async () => {
      const res = await modal(`<form><p class="eyebrow">Interview request · ${esc(b.dataset.name)}</p><h3 class="h3" style="margin-bottom:10px">Goes to the college's T&P officer for approval</h3><select class="input" name="roleId">${ROLES.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select><textarea class="input" name="note" placeholder="Note for the T&P officer" style="margin-top:8px"></textarea><div class="row" style="justify-content:flex-end;margin-top:12px"><button type="button" class="btn btn-sm" data-v="cancel">Cancel</button><button type="button" class="btn btn-primary btn-sm" data-v="ok">Send request</button></div></form>`);
      if (!res) return;
      await api(`/api/recruiter/candidate/${b.dataset.req}/request`, { method: 'POST', body: res.form });
      toast('Request sent to the T&P officer', 'ink');
    });
  };
  $('#go', root).click();
}
