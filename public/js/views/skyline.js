import { state, save, recordReadiness } from '../store.js';
import { ROLE_MAP, SKILL_MAP } from '../data.js';
import { currentLevels, analyzeGap, gapInsight } from '../engine.js';
import { aiTask } from '../ai.js';
import { mountSkyline } from '../scenes.js';
import { $, esc, sourceBadge, thinking, ring, skillName, shortName } from '../ui.js';

export function towersFor(roleId, levels) {
  return ROLE_MAP[roleId].reqs.map((r) => ({ id: r.skill, name: SKILL_MAP[r.skill].name, short: shortName(r.skill), have: Math.round((levels[r.skill] || 0) * 10) / 10, need: r.level }));
}

export function render(root, { alive }) {
  const role = ROLE_MAP[state.target];
  const levels = currentLevels(state);
  const g = analyzeGap(state.target, levels);
  recordReadiness(); save();

  root.innerHTML = `
    <div class="skyline-layout">
      <section class="skyline-stage" aria-label="3D skill skyline">
        <div class="stage-hud">
          <div><p class="eyebrow">Step 04 · Skill gap</p><h1 class="h2">Your skyline vs. <em>${esc(role.name)}</em></h1></div>
          <span class="badge">${g.met.length}/${g.rows.length} requirements met</span>
        </div>
        <div id="sky" style="position:absolute;inset:0"></div>
        <div class="stage-legend"><span><i class="sw cobalt"></i>Your level</span><span><i class="sw ink"></i>Requirement met</span><span><i class="sw ghost"></i>Level the role needs</span></div>
        <div class="stage-tip">drag to orbit · scroll to zoom</div>
      </section>
      <aside class="side-panel">
        <div class="card">
          <div class="ring-wrap">${ring(g.readiness)}<div><p class="eyebrow">Job readiness</p><div class="h3">${g.readiness < 35 ? 'Foundations phase' : g.readiness < 65 ? 'Building momentum' : g.readiness < 90 ? 'Almost there' : 'Job-ready'}</div><p class="small muted" style="margin:6px 0 0">≈ ${g.remainingHours} focused hours to close every gap</p></div></div>
        </div>
        <div class="card" id="gapAI">${thinking('Analysing your gap…', 'Comparing your verified levels to the role')}</div>
        <div class="card">
          <div class="card-title"><h3 class="h3" style="font-size:24px">Gaps by priority</h3><span class="small muted mono">have → need</span></div>
          <div class="gap-list">${g.gaps.length ? g.gaps.map((r) => `<div class="gap-item"><div class="top"><span>${esc(r.name)}</span><span>${r.have} → ${r.need} · w${r.w}</span></div>
            <div class="gap-track"><span class="need" style="width:${(r.need / 5) * 100}%"></span><span class="have" style="width:${(r.have / 5) * 100}%"></span></div></div>`).join('') : '<p class="muted">Every requirement met. Time to prove it with projects.</p>'}</div>
          ${g.met.length ? `<p class="small muted" style="margin:14px 0 0">Already met: ${g.met.map((r) => esc(r.name)).join(', ')}</p>` : ''}
        </div>
        <a class="btn btn-ink" href="#/roadmap" style="justify-self:start">${state.roadmap ? 'Open my roadmap' : 'Generate my roadmap'} <span class="arrow">→</span></a>
      </aside>
    </div>`;

  const sky = mountSkyline($('#sky', root), towersFor(state.target, levels));

  function paint(res) {
    const d = res.data;
    $('#gapAI', root).innerHTML = `
      <div class="card-title"><p class="eyebrow" style="margin:0">Skill gap analysis</p>${sourceBadge(res.source)}</div>
      <dl class="insight" style="margin:0">
        <div><dt>Existing skills</dt><dd>${esc(d.existing)}</dd></div>
        <div><dt>Skills to develop</dt><dd><div class="chips">${(d.toDevelop || []).filter((s) => SKILL_MAP[s]).map((s) => `<span class="chip static sm gap" title="${esc(skillName(s))}">${shortName(s)}</span>`).join('') || '—'}</div></dd></div>
        <div><dt>Identified gap</dt><dd><b>${esc(d.identifiedGap)}</b></dd></div>
        <div><dt>Next step</dt><dd>${esc(d.nextStep)}</dd></div>
      </dl>
      <p style="margin:14px 0 0;font-family:var(--serif);font-size:20px;line-height:1.25">${esc(d.insight)}</p>`;
  }

  const key = `${state.target}:${g.readiness}`;
  if (state.gapAI && state.gapAI.key === key) paint(state.gapAI);
  else {
    (async () => {
      const res = await aiTask('gap', { roleId: state.target, rows: g.rows, readiness: g.readiness, remainingHours: g.remainingHours, profile: state.profile },
        () => gapInsight(state.target, levels, state.profile));
      res.key = key;
      state.gapAI = res; save();
      if (alive()) paint(res);
    })();
  }

  return () => sky.dispose();
}
