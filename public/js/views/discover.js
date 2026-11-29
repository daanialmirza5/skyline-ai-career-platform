import { state, save, resetFrom, recordReadiness } from '../store.js';
import { ROLES, ROLE_MAP, SKILL_MAP } from '../data.js';
import { matchRoles, careerInsight } from '../engine.js';
import { aiTask } from '../ai.js';
import { mountOrbit } from '../scenes.js';
import { $, $$, esc, toast, sourceBadge, thinking, tilt, lvlBar, skillName, shortName } from '../ui.js';

export function render(root, { go, alive, refresh }) {
  const p = state.profile;
  if (!state.matches) { state.matches = matchRoles(p); save(); }
  const matches = state.matches;
  let selected = state.target || matches[0].roleId;

  root.innerHTML = `
    <div class="page-head"><div>
      <p class="eyebrow">Step 02 · Discover</p>
      <h1 class="h2">Paths that fit <em>${esc(p.name)}.</em></h1>
      <p class="lede">Every career orbits you. The closer and bigger a gem, the better it fits your interests, skills and goals. Tap one to explore it.</p>
    </div></div>
    <div class="split">
      <div class="card orbit-card" id="orbitCard">
        <div class="orbit-hud"><span class="badge">Career orbit · drag to rotate</span><span class="badge orange">${matches.length} paths scored</span></div>
        <div id="orbit" style="position:absolute;inset:0"></div>
        <div class="orbit-legend"><span class="l1">Top matches</span><span class="l2">Worth exploring</span></div>
      </div>
      <div class="stack" id="panel">
        <div class="card" id="insightCard">${thinking('Reading your profile…', 'Combining engine scores with AI reasoning')}</div>
        <div id="topCards" class="stack"></div>
        <div class="card" id="detailCard"></div>
        <div class="card"><div class="card-title"><h3 class="h3">All paths</h3><span class="small muted">match score</span></div>
          <div class="all-roles" id="allRoles">${matches.map((m) => {
            const r = ROLE_MAP[m.roleId];
            return `<button class="role-row" type="button" data-role="${r.id}"><span class="g">${r.glyph}</span><span class="nm">${r.name}</span><span class="bar"><i style="width:${m.pct}%"></i></span><span class="pct">${m.pct}%</span></button>`;
          }).join('')}</div>
        </div>
      </div>
    </div>`;

  const orbit = mountOrbit($('#orbit', root), matches, ROLE_MAP, { onPick: (id) => select(id, true) });

  function detail(id) {
    const r = ROLE_MAP[id];
    const m = matches.find((x) => x.roleId === id);
    $('#detailCard', root).innerHTML = `
      <div class="role-top"><div><p class="eyebrow">Selected path</p><div class="role-name">${r.glyph} ${r.name}</div></div><div class="match">${m.pct}<small>%</small></div></div>
      <p class="role-why" style="margin:10px 0 14px">${esc(r.tagline)}</p>
      <div class="role-meta" style="margin-bottom:14px"><span class="badge">Demand · ${r.demand}</span><span class="badge" title="Indicative entry-level range in India">${r.salary} · indicative</span></div>
      <span class="label">What this role needs vs. you</span>
      <div class="req-list" style="margin-top:8px">${r.reqs.map((q) => `<div class="req"><span>${SKILL_MAP[q.skill].name}</span>${lvlBar(p.skills[q.skill] || 0, q.level)}<span class="mono small">${p.skills[q.skill] || 0}/${q.level}</span></div>`).join('')}</div>
      <p class="small muted" style="margin:12px 0 0">Why: ${esc(m.reasons.join(' · '))}</p>
      <div class="row" style="margin-top:18px"><button class="btn btn-primary" type="button" data-choose="${id}">Choose ${r.name} <span class="arrow">→</span></button></div>`;
    bindChoose($('#detailCard', root));
  }

  function select(id, fromOrbit) {
    selected = id;
    orbit.select(id);
    $$('.role-row', root).forEach((b) => b.classList.toggle('selected', b.dataset.role === id));
    $$('.role-card', root).forEach((c) => c.classList.toggle('selected', c.dataset.role === id));
    detail(id);
    if (fromOrbit) $('#detailCard', root).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function choose(id) {
    if (state.target !== id) { state.target = id; resetFrom('target'); }
    recordReadiness();
    save();
    refresh();
    toast(`Target locked: <b>${ROLE_MAP[id].name}</b>`, 'ink');
    go('assess');
  }
  function bindChoose(el) { $$('[data-choose]', el).forEach((b) => (b.onclick = () => choose(b.dataset.choose))); }

  $$('.role-row', root).forEach((b) => (b.onclick = () => select(b.dataset.role)));
  select(selected);

  function paintInsight(res) {
    const d = res.data;
    const picks = d.picks.filter((x) => ROLE_MAP[x.roleId]);
    $('#insightCard', root).innerHTML = `
      <div class="card-title"><p class="eyebrow" style="margin:0">Career recommendation</p>${sourceBadge(res.source)}</div>
      <h2 class="h3" style="margin-bottom:16px">${esc(d.headline)}</h2>
      <dl class="insight" style="margin:0">
        <div><dt>Recommended paths</dt><dd>${picks.map((x) => ROLE_MAP[x.roleId].name).join(', ')}</dd></div>
        <div><dt>Suggested next step</dt><dd>${esc(d.nextStep)}</dd></div>
        <div><dt>Recommended skills</dt><dd><div class="chips">${(d.recommendedSkills || []).filter((s) => SKILL_MAP[s]).map((s) => `<span class="chip static sm ${p.skills[s] ? 'have' : 'gap'}" title="${esc(skillName(s))}">${shortName(s)}</span>`).join('')}</div></dd></div>
        <div><dt>Suggested action</dt><dd>${esc(d.suggestedAction)}</dd></div>
      </dl>`;
    $('#topCards', root).innerHTML = `<div class="grid-2" style="gap:18px">${picks.slice(0, 2).map((x, i) => {
      const r = ROLE_MAP[x.roleId];
      const m = matches.find((mm) => mm.roleId === x.roleId);
      return `<article class="card role-card ${x.roleId === selected ? 'selected' : ''}" data-tilt data-role="${r.id}" ${i === 1 ? 'style="background:var(--paper)"' : ''}>
        <div class="role-top lift"><span class="badge ${i === 0 ? 'orange' : ''}">#${i + 1} match</span><div class="match">${m?.pct ?? '–'}<small>%</small></div></div>
        <div class="role-name">${r.name}</div>
        <p class="role-why">${esc(x.why)}</p>
        <div class="row"><button class="btn btn-sm" type="button" data-view="${r.id}">Explore</button><button class="btn btn-sm btn-primary" type="button" data-choose="${r.id}">Choose →</button></div>
      </article>`;
    }).join('')}</div>`;
    $$('[data-view]', root).forEach((b) => (b.onclick = () => select(b.dataset.view, true)));
    bindChoose($('#topCards', root));
    tilt(root);
  }

  if (state.careerAI) paintInsight(state.careerAI);
  else {
    (async () => {
      const res = await aiTask('careers', { profile: p, candidates: matches.slice(0, 6) }, () => careerInsight(p, matches));
      if (!res.data?.picks?.length) res.data = careerInsight(p, matches);
      state.careerAI = res; save();
      if (alive()) paintInsight(res);
    })();
  }

  return () => orbit.dispose();
}
