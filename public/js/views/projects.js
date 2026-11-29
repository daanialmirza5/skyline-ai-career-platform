import { state, save, recordReadiness, logActivity } from '../store.js';
import { ROLE_MAP, SKILL_MAP } from '../data.js';
import { currentLevels, analyzeGap, recommendProjects } from '../engine.js';
import { aiTask } from '../ai.js';
import { $, $$, esc, toast, sourceBadge, thinking, tilt, skillName } from '../ui.js';

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);

export function render(root, { alive, refresh }) {
  const role = ROLE_MAP[state.target];
  const levels = currentLevels(state);
  const g = analyzeGap(state.target, levels);
  const gapSet = new Set(g.gaps.slice(0, 5).map((r) => r.skill));
  const catalog = recommendProjects(state.target, levels);
  const added = new Set(state.roadmap?.phases.flatMap((p) => p.tasks.map((t) => t.fromProject)).filter(Boolean) || []);

  root.innerHTML = `
    <div class="page-head"><div>
      <p class="eyebrow">Step 06 · Projects</p>
      <h1 class="h2">Build proof, not just <em>knowledge.</em></h1>
      <p class="lede">Projects are how recruiters see your skills. Each one is matched to your level and tagged with the gaps it closes. Mark one as built and watch your skyline rise.</p>
    </div><span class="badge orange">Readiness ${g.readiness}% · ${g.readiness < 40 ? 'Starter' : g.readiness < 70 ? 'Builder' : 'Showcase'} tier</span></div>
    <div class="section-title" style="margin-top:0"><h2 class="h3">Picked for you</h2><span id="aiSrc"></span></div>
    <div class="grid-3" id="aiGrid"><div class="card" style="grid-column:1/-1">${thinking('Designing projects around your gaps…', `Targeting ${g.gaps.slice(0, 3).map((r) => r.name).join(', ') || 'your strengths'}`)}</div></div>
    <div class="section-title"><h2 class="h3">${esc(role.name)} project library</h2><span class="small muted">Starter → Builder → Showcase</span></div>
    <div class="grid-3" id="libGrid">${catalog.map((p) => card(p, p.key, p.recommended)).join('')}</div>`;

  function card(p, key, recommended) {
    const built = !!state.built[key];
    const closes = p.skills.filter((s) => gapSet.has(s));
    return `<article class="card proj ${built ? 'built' : ''} ${recommended && !built ? 'recommended' : ''}" data-tilt data-key="${esc(key)}">
      <div class="lvl"><span class="badge ${p.level === 'Showcase' ? 'orange' : p.level === 'Builder' ? 'cobalt' : ''}">${p.level}</span>${closes.length ? `<span class="small mono">closes ${closes.length} gap${closes.length > 1 ? 's' : ''}</span>` : ''}</div>
      <h4>${esc(p.title)}</h4>
      <p>${esc(p.desc)}</p>
      <div class="chips">${p.skills.filter((s) => SKILL_MAP[s]).map((s) => `<span class="chip static sm ${gapSet.has(s) ? 'gap' : 'have'}">${esc(skillName(s))}</span>`).join('')}</div>
      <details><summary>4-step build plan</summary><ol>${(p.steps || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>
      ${p.angle ? `<p class="angle">“${esc(p.angle)}”</p>` : ''}
      <div class="actions">
        <button class="btn btn-sm ${built ? '' : 'btn-primary'}" type="button" data-built="${esc(key)}">${built ? '✓ Built' : 'Mark as built'}</button>
        <button class="btn btn-sm" type="button" data-add="${esc(key)}" ${added.has(key) ? 'disabled' : ''}>${added.has(key) ? 'In roadmap' : '+ Add to roadmap'}</button>
      </div>
    </article>`;
  }

  const all = {};
  catalog.forEach((p) => { all[p.key] = p; });

  function bind(scope) {
    $$('[data-built]', scope).forEach((b) => (b.onclick = () => {
      const key = b.dataset.built;
      const p = all[key];
      if (state.built[key]) { delete state.built[key]; toast(`Unmarked “${esc(p.title)}”`); }
      else {
        state.built[key] = { title: p.title, skills: p.skills.filter((s) => SKILL_MAP[s]), at: Date.now() };
        state.xp += 80; logActivity(2);
        toast(`Portfolio +1 · <b>${esc(p.title)}</b> · ${p.skills.map(skillName).join(', ')} ▲`, 'orange');
      }
      recordReadiness(); save(); refresh();
      const el = b.closest('.proj');
      const tmp = document.createElement('div');
      tmp.innerHTML = card(p, key, el.classList.contains('recommended'));
      el.replaceWith(tmp.firstElementChild);
      bind(root); tilt(root);
    }));
    $$('[data-add]', scope).forEach((b) => (b.onclick = () => {
      const key = b.dataset.add;
      const p = all[key];
      if (!state.roadmap) { toast('Generate your roadmap first.', 'orange'); return; }
      const last = state.roadmap.phases[state.roadmap.phases.length - 1];
      const allowed = new Set(ROLE_MAP[state.target].reqs.map((r) => r.skill));
      const sk = p.skills.filter((s) => allowed.has(s));
      (p.steps || []).forEach((step, i) => last.tasks.push({ id: `x${Date.now().toString(36)}${i}`, title: `${p.title}: ${step}`, skill: sk[i % sk.length] || [...allowed][0], hours: 3, type: 'build', done: false, fromProject: key }));
      added.add(key); save();
      b.disabled = true; b.textContent = 'In roadmap';
      toast(`Added ${p.steps.length} build tasks to “${esc(last.title)}”`, 'ink');
    }));
  }
  bind(root); tilt(root);

  function paintAI(res) {
    if (res.source !== 'ai') {
      // offline: the library below is already ranked for this student
      $('#aiGrid', root).previousElementSibling.remove();
      $('#aiGrid', root).remove();
      $('#libGrid', root).previousElementSibling.style.marginTop = '0';
      return;
    }
    const list = (res.data.projects || []).slice(0, 3);
    $('#aiSrc', root).innerHTML = sourceBadge(res.source);
    list.forEach((p, i) => {
      p.key = res.source === 'ai' ? `ai-${slug(p.title)}` : p.key || `${state.target}-${i}`;
      all[p.key] = p;
    });
    const tier = g.readiness < 40 ? 'Starter' : g.readiness < 70 ? 'Builder' : 'Showcase';
    $('#aiGrid', root).innerHTML = list.map((p) => card(p, p.key, p.level === tier)).join('');
    bind($('#aiGrid', root)); tilt(root);
  }

  const key = `${state.target}:${Math.round(g.readiness / 10)}`;
  if (state.projectsAI && state.projectsAI.key === key) paintAI(state.projectsAI);
  else {
    (async () => {
      const res = await aiTask('projects', { roleId: state.target, rows: g.rows, profile: state.profile }, () => ({ projects: catalog }));
      if (!res.data?.projects?.length) { res.data = { projects: catalog }; res.source = 'local'; }
      res.key = key; state.projectsAI = res; save();
      if (alive()) paintAI(res);
    })();
  }
}
