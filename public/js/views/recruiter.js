import { $, $$, esc, api, toast, stateChip, fmtDate, drawer, modal, busy, safeUrl } from '../ui.js';
import { SKILLS, ROLES } from '../data.js';

export async function search(root, ctx) {
  const picked = new Set(['python', 'sql', 'dsa']);
  root.innerHTML = `<header class="page-head"><div><p class="eyebrow">Recruiter · ${esc(ctx.session.user.org)}</p><h1 class="h2">Search by <em>verified</em> skill.</h1><p class="lede">Every match comes with reason codes and links to the proof. No secret ranking scores, and only students who opted in are shown.</p></div></header>
    <section class="card"><div class="row" style="justify-content:space-between"><div class="chips" id="chips">${SKILLS.map((s) => `<button class="chip ${picked.has(s.id) ? 'on' : ''}" data-sk="${s.id}">${esc(s.name.replace(/\s*\(.*\)/, ''))}</button>`).join('')}</div></div>
      <div class="row" style="margin-top:14px"><div class="seg" id="min"><button class="on" data-v="verified">Verified only</button><button data-v="evidence_linked">Evidence-linked or better</button></div><button class="btn btn-primary" id="go">Search talent →</button><span class="mono small muted" id="engine"></span></div></section>
    <div id="results" style="margin-top:22px"></div>`;
  let minState = 'verified';
  $$('#chips [data-sk]', root).forEach((b) => b.onclick = () => { b.classList.toggle('on'); b.classList.contains('on') ? picked.add(b.dataset.sk) : picked.delete(b.dataset.sk); });
  $$('#min button', root).forEach((b) => b.onclick = () => { minState = b.dataset.v; $$('#min button', root).forEach((x) => x.classList.toggle('on', x === b)); });
  $('#go', root).onclick = async (e) => {
    busy(e.currentTarget, true, 'Traversing graph…');
    const o = await api('/api/recruiter/search', { method: 'POST', body: { skills: [...picked], minState } }).finally(() => busy(e.currentTarget, false));
    $('#engine', root).textContent = o.engine === 'neo4j' ? 'Cypher query on Neo4j' : 'SQL graph';
    $('#results', root).innerHTML = `<div class="grid-2">${o.results.map((r) => `<section class="card"><div class="card-title"><div><h3 class="h3" style="font-size:24px">${esc(r.name)}</h3><span class="mono small muted">${esc(r.branch)} · CGPA ${r.cgpa}</span></div><span class="badge cobalt">${r.matched}/${r.of} skills</span></div>
      <ul class="list-plain small">${r.reasons.map((x) => `<li>✓ ${esc(x)}</li>`).join('')}</ul>${r.proofs.length ? `<p class="small muted" style="margin-top:6px">Proof: ${r.proofs.map(esc).join(' · ')}</p>` : ''}
      <div class="row" style="margin-top:10px"><button class="btn btn-sm" data-view="${r.id}">View verified profile</button><button class="btn btn-ink btn-sm" data-req="${r.id}" data-name="${esc(r.name)}">Request interview</button></div></section>`).join('') || '<p class="muted">No students match. Try "evidence-linked or better".</p>'}</div>`;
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
