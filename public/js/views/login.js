import { $, $$, esc, api, initials } from '../ui.js';
import { mountHero } from '../scenes.js';

export async function render(root, ctx) {
  const tenants = await api('/api/tenants');
  const st = ctx.status || {};
  root.innerHTML = `
  <div class="login">
    <section class="login-copy">
      <a class="brand" href="#/"><svg class="brand-mark" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#171614"/><rect x="6" y="16" width="5" height="10" fill="#EFE9DE"/><rect x="13.5" y="8" width="5" height="18" fill="#FF5A1F"/><rect x="21" y="12" width="5" height="14" fill="#3048E8"/></svg><span class="brand-name">Sky<em>line</em> <small class="mono" style="font-size:11px;letter-spacing:.1em">CAMPUS</small></span></a>
      <div>
        <p class="eyebrow">Agentic placement intelligence</p>
        <h1 class="display" style="font-size:clamp(52px,6.6vw,104px)">Proof,<br>not <em>claims.</em></h1>
        <p class="lede">Every skill is a tower, and a tower only rises with evidence. Skyline Campus turns repos, tests and mock drives into a verified skill graph, closes gaps before hiring season, and runs placement drives with explainable, fair and auditable decisions.</p>
      </div>
      <div class="ctx">
        <span class="pill ${st.graph?.connected ? 'on' : ''}"><i></i>${st.graph?.engine === 'neo4j' ? 'Neo4j knowledge graph' : 'SQL graph'}</span>
        <span class="pill ${st.ai ? 'on' : ''}"><i></i>${st.ai ? esc(st.model) : 'Explainable local agents'}</span>
        <span class="pill ${st.automation?.provider === 'n8n' ? 'on' : ''}"><i></i>${st.automation?.provider === 'n8n' ? 'n8n automation' : 'Automation log'}</span>
        <span class="pill on"><i></i>Sandboxed code runner</span>
        <span class="pill on"><i></i>Hash-chained audit</span>
      </div>
      <div class="grid-2">${tenants.map((t) => `
        <div class="card college">
          <div><p class="eyebrow">Tenant · ${esc(t.code)}</p><h3 class="h3">${esc(t.name)}</h3><span class="mono small muted">${esc(t.city)} · ${t.students} students</span></div>
          ${t.personas.map((p) => `<button class="persona" data-user="${esc(p.id)}" ${p.role === 'recruiter' && !p.approved ? 'title="Waiting for T&P approval"' : ''}>
            <span class="avatar ${p.role}">${esc(initials(p.name))}</span>
            <span><b>${esc(p.name)}</b><small><span class="mono" style="font-size:10.5px;letter-spacing:.08em">${p.role.toUpperCase()}</span> · ${esc(p.role === 'officer' ? 'T&P officer' : p.role === 'recruiter' ? `${p.title}${p.approved ? '' : ' (pending approval)'}` : p.title)}</small></span>
            <span class="go">→</span></button>`).join('')}
        </div>`).join('')}
      </div>
      <p class="mono small muted">Demo data: two fictional colleges, ${tenants.reduce((s, t) => s + t.students, 0)} synthetic students. Each college is a separate tenant — data never crosses.</p>
    </section>
    <section class="login-canvas"><div class="stage" id="hero"></div></section>
  </div>`;
  const dispose = mountHero($('#hero', root));
  ctx.onLeave(dispose);
  $$('[data-user]', root).forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    try { await api('/api/auth/login', { method: 'POST', body: { userId: b.dataset.user } }); window.dispatchEvent(new Event('skyline:session')); }
    finally { b.disabled = false; }
  }));
}
