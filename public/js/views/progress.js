import { state, save, recordReadiness, streak } from '../store.js';
import { ROLE_MAP, SKILL_MAP, INTEREST_MAP } from '../data.js';
import { currentLevels, analyzeGap, roadmapStats, nextTask } from '../engine.js';
import { $, esc, ring, sparkline, skillName, fmtDate } from '../ui.js';

export function render(root, { openMentor }) {
  const role = ROLE_MAP[state.target];
  const lv = currentLevels(state);
  const g = analyzeGap(state.target, lv);
  recordReadiness(); save();
  const st = roadmapStats(state.roadmap);
  const hist = state.history.filter((h) => h.target === state.target);
  const first = hist[0]?.v ?? g.readiness;
  const delta = g.readiness - first;
  const base = { ...(state.profile.skills || {}), ...(state.baseLevels || {}) };
  const initial = { ...(state.profile.skills || {}) };
  const nt = nextTask(state.roadmap);
  const level = Math.floor((state.xp || 0) / 250) + 1;
  const sessions = state.interview?.sessions || [];
  const p = state.profile;

  // activity heatmap: last 12 weeks
  const days = [];
  const d = new Date(); d.setDate(d.getDate() - (7 * 12 - 1) - d.getDay());
  for (let i = 0; i < 7 * 12; i++) { const k = d.toISOString().slice(0, 10); days.push(state.activity[k] || 0); d.setDate(d.getDate() + 1); }

  root.innerHTML = `
    <div class="page-head"><div>
      <p class="eyebrow">Step 07 · Progress</p>
      <h1 class="h2">Look how far <em>you’ve come.</em></h1>
      <p class="lede">Every task you tick, project you build and skill check you pass updates this dashboard — and your plan adapts with it.</p>
    </div><a class="btn" href="#/onboard">Edit profile</a></div>

    <div class="kpis">
      <div class="card kpi"><p class="eyebrow">Readiness</p><div class="v">${g.readiness}<small>%</small></div><div class="d">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} pts since you started · ${esc(role.name)}</div></div>
      <div class="card kpi"><p class="eyebrow">Tasks done</p><div class="v">${st.done + (state.archivedDone || 0)}<small>/ ${st.total + (state.archivedDone || 0)}</small></div><div class="d">${st.doneHours} of ${st.hours} planned hours</div></div>
      <div class="card kpi"><p class="eyebrow">Streak</p><div class="v">${streak()}<small>days</small></div><div class="d">${Object.keys(state.activity).length} active days total</div></div>
      <div class="card kpi ink"><p class="eyebrow">Level ${level}</p><div class="v" style="color:var(--orange)">${state.xp || 0}<small style="color:rgba(239,233,222,.7)">XP</small></div><div class="d" style="color:rgba(239,233,222,.7)">${250 - ((state.xp || 0) % 250)} XP to level ${level + 1}</div></div>
    </div>

    <div class="split" style="margin-top:24px">
      <div class="stack">
        <div class="card trend"><div class="card-title"><h3 class="h3">Readiness over time</h3><span class="small muted mono">${hist.length} data point${hist.length === 1 ? '' : 's'}</span></div>
          ${sparkline(hist.map((h) => h.v))}
          <div class="row small muted mono" style="justify-content:space-between;margin-top:6px"><span>${hist[0] ? fmtDate(hist[0].t) : ''}</span><span>now</span></div>
        </div>
        <div class="card"><div class="card-title"><h3 class="h3">Skill growth</h3><span class="row small mono" style="gap:14px"><span><i class="sw ink" style="width:10px;height:10px"></i> start</span><span><i class="sw" style="width:10px;height:10px;background:var(--orange)"></i> gained</span><span style="color:var(--cobalt)">┆ target</span></span></div>
          <div class="growth">${g.rows.map((r) => {
            const s0 = Math.min(initial[r.skill] || 0, r.have);
            return `<div class="growth-row"><span><b>${esc(r.name)}</b></span>
              <div class="growth-track"><span class="base" style="width:${(s0 / 5) * 100}%"></span><span class="gain" style="left:${(s0 / 5) * 100}%;width:${(Math.max(0, r.have - s0) / 5) * 100}%"></span><span class="target" style="left:${(r.need / 5) * 100}%"></span></div>
              <span class="mono small">${r.have.toFixed(1)} / ${r.need}</span></div>`;
          }).join('')}</div>
        </div>
        <div class="card"><div class="card-title"><h3 class="h3">Activity</h3><span class="small muted mono">last 12 weeks</span></div>
          <div class="heat">${days.map((n) => `<i class="${n >= 4 ? 'l3' : n >= 2 ? 'l2' : n >= 1 ? 'l1' : ''}" title="${n} actions"></i>`).join('')}</div>
        </div>
      </div>
      <aside class="stack sticky">
        <div class="card orange"><p class="eyebrow" style="color:var(--ink)">Next best action</p>
          ${nt ? `<h3 class="h3" style="font-size:26px">${esc(nt.title)}</h3><p class="small" style="margin:8px 0 14px">${esc(skillName(nt.skill))} · ${nt.hours}h · ${esc(nt.phase.title)}</p><div class="row"><a class="btn btn-ink btn-sm" href="#/roadmap">Open roadmap</a><button class="btn btn-sm" id="askToday" type="button">Ask mentor</button></div>`
            : state.roadmap ? '<h3 class="h3" style="font-size:26px">Roadmap complete — adapt your plan for the next level.</h3>' : '<h3 class="h3" style="font-size:26px">Generate your roadmap to get daily actions.</h3><a class="btn btn-ink btn-sm" href="#/roadmap" style="margin-top:12px">Generate roadmap</a>'}
        </div>
        <div class="card"><div class="card-title"><h3 class="h3">Milestones</h3>${ring(st.pct, 64, 8)}</div>
          <ul class="milestones">${state.roadmap ? state.roadmap.phases.map((ph) => {
            const dn = ph.tasks.filter((t) => t.done).length;
            const ok = dn === ph.tasks.length;
            return `<li class="${ok ? 'done' : ''}"><span class="m">${ok ? '✓' : ''}</span><span><b>${esc(ph.title)}</b><br/><span class="small muted">${esc(ph.milestone)}</span></span><span class="mono small">${dn}/${ph.tasks.length}</span></li>`;
          }).join('') : '<li class="muted">No roadmap yet.</li>'}</ul>
        </div>
        <div class="card"><p class="eyebrow">Portfolio & interviews</p>
          <p style="margin:4px 0"><b>${Object.keys(state.built || {}).length}</b> project${Object.keys(state.built || {}).length === 1 ? '' : 's'} built${Object.values(state.built || {}).length ? ` — ${Object.values(state.built).map((b) => esc(b.title)).join(', ')}` : ''}</p>
          <p style="margin:4px 0"><b>${sessions.length}</b> mock answer${sessions.length === 1 ? '' : 's'}${sessions.length ? ` · avg ${(sessions.reduce((s, x) => s + x.score, 0) / sessions.length).toFixed(1)}/10` : ''}</p>
        </div>
        <div class="card flat" style="background:var(--paper)"><p class="eyebrow">Profile</p>
          <p style="margin:0"><b>${esc(p.name)}</b> · ${esc(p.degree)}, ${esc(p.year)}</p>
          <p class="small muted" style="margin:6px 0 0">${(p.interests || []).map((i) => INTEREST_MAP[i]?.name).join(' · ')}</p>
          <p class="small muted" style="margin:6px 0 0">${p.hours} hrs/week · ${p.weeks}-week goal</p>
        </div>
      </aside>
    </div>`;

  $('#askToday', root)?.addEventListener('click', () => openMentor('What should I do today?'));
}
