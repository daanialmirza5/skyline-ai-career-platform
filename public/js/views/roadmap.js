import { state, save, recordReadiness, logActivity, readiness } from '../store.js';
import { ROLE_MAP, SKILL_MAP } from '../data.js';
import { currentLevels, analyzeGap, buildRoadmap, normalizeRoadmap, roadmapStats, nextTask } from '../engine.js';
import { aiTask } from '../ai.js';
import { mountSkyline } from '../scenes.js';
import { towersFor } from './skyline.js';
import { $, $$, esc, toast, sourceBadge, thinking, ring, skillName, shortName, fmtDate, saveFile, copyText, inViewer } from '../ui.js';
import { weekPlan, buildICS, roadmapMarkdown } from '../extras.js';

const pad = (n) => String(n).padStart(2, '0');

export function render(root, { alive, refresh, openMentor }) {
  const role = ROLE_MAP[state.target];
  let sky = null;

  const head = (rm) => `<div class="page-head"><div>
      <p class="eyebrow">Step 05 · Personalised roadmap</p>
      <h1 class="h2">${rm ? `${rm.weeks} weeks to <em>${esc(role.name)}.</em>` : `Designing your path to <em>${esc(role.name)}.</em>`}</h1>
      ${rm ? `<p class="lede">${esc(rm.summary)}</p>
      <div class="rm-meta">${sourceBadge(rm.source)}<span class="badge">${rm.hours} hrs / week</span><span class="badge">${roadmapStats(rm).hours} hrs planned</span><span class="badge">${rm.phases.length} phases</span><span class="badge orange">Target · ${fmtDate(rm.createdAt + rm.weeks * 7 * 864e5)}</span>${rm.replans ? `<span class="badge cobalt">Re-planned ×${rm.replans}</span>` : ''}</div>` : ''}
    </div>
    ${rm ? `<div class="row"><button class="btn btn-primary" id="weekBtn" type="button">This week</button><button class="btn" id="tableBtn" type="button">Table view</button><button class="btn" id="exportBtn" type="button">Export</button><button class="btn btn-ink" id="replanBtn" type="button">↻ Adapt my plan</button></div>` : ''}
  </div>`;

  async function generate({ progressNote = '', weeks = state.profile.weeks, hours = state.profile.hours } = {}) {
    const levels = currentLevels(state); // includes progress from any previous plan
    const g = analyzeGap(state.target, levels);
    sky?.dispose(); sky = null;
    root.innerHTML = `${head(null)}<div class="card">${thinking(progressNote ? 'Adapting your plan to your progress…' : `Planning ${weeks} weeks × ${hours} hrs…`, `Prioritising ${g.gaps.slice(0, 3).map((r) => r.name).join(', ') || 'your next level'} · building tasks, milestones and a capstone`)}</div>`;
    const res = await aiTask('roadmap', { roleId: state.target, rows: g.rows, hours, weeks, profile: state.profile, progressNote },
      () => buildRoadmap(state.target, levels, hours, weeks), { timeout: 150000 });
    let rm = normalizeRoadmap(res.data, state.target, weeks);
    let source = res.source;
    if (rm.phases.length < 2) { rm = normalizeRoadmap(buildRoadmap(state.target, levels, hours, weeks), state.target, weeks); source = 'local'; }
    if (progressNote && source === 'local') rm.summary = `Adapted to your latest progress: rebuilt from your current levels (${g.readiness}% ready) at ${hours} hrs/week. ${rm.summary}`;
    const prev = state.roadmap;
    if (prev) state.archivedDone = (state.archivedDone || 0) + roadmapStats(prev).done;
    state.baseLevels = levels;
    state.roadmap = { ...rm, source, createdAt: Date.now(), hours, weeks, replans: prev ? (prev.replans || 0) + 1 : 0 };
    recordReadiness(); save(); refresh();
    if (alive()) { paint(); toast(prev ? 'Plan adapted to your progress ✦' : 'Your roadmap is ready ✦', 'ink'); }
  }

  function taskHTML(t) {
    return `<label class="task ${t.done ? 'done' : ''}" data-task="${t.id}">
      <input type="checkbox" ${t.done ? 'checked' : ''} aria-label="${esc(t.title)}"/>
      <span class="box">✓</span>
      <span><span class="t-title">${esc(t.title)}</span><span class="t-meta"><span class="t-type ${t.type}">${t.type}</span><span class="chip static sm">${esc(skillName(t.skill))}</span></span></span>
      <span class="t-hrs">${t.hours}h</span></label>`;
  }

  function phaseHTML(p, i) {
    const done = p.tasks.filter((t) => t.done).length;
    return `<div class="phase ${done === p.tasks.length ? 'complete' : ''}" data-phase="${p.id}">
      <div class="phase-tower"><div class="slab"><div class="wk">WEEK${p.startWeek === p.endWeek ? '' : 'S'}</div><div class="wn">${pad(p.startWeek)}${p.startWeek === p.endWeek ? '' : `–${pad(p.endWeek)}`}</div><div class="pp" data-pp>${done}/${p.tasks.length} done</div></div></div>
      <article class="card phase-card">
        <p class="eyebrow">Phase ${i + 1}</p>
        <h3 class="h3">${esc(p.title)}</h3>
        <div class="phase-sub"><div><b>Learning focus</b>${esc(p.focus)}</div><div><b>Suggested activity</b>${esc(p.activity)}</div></div>
        <div class="tasks">${p.tasks.map(taskHTML).join('')}</div>
        <p class="small" style="margin:14px 0 0"><b class="mono" style="font-size:11px;letter-spacing:.1em">MILESTONE ·</b> ${esc(p.milestone)}</p>
        ${p.resources?.length ? `<div class="res-list">${p.resources.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</div>` : ''}
      </article>
    </div>`;
  }

  function sideHTML() {
    const rm = state.roadmap;
    const st = roadmapStats(rm);
    const r = readiness();
    const nt = nextTask(rm);
    const rem = st.hours - st.doneHours;
    return `
      <div class="card mini-stage" style="position:relative">
        <div class="stage-hud"><span class="badge">Live skyline</span><span class="badge orange">ticks grow towers</span></div>
        <div id="miniSky" style="position:absolute;inset:0"></div>
      </div>
      <div class="card"><div class="ring-wrap" id="sideRing">${ring(r, 104, 11)}<div><p class="eyebrow">Readiness</p><div class="h3" style="font-size:26px">${st.done}/${st.total} tasks</div><p class="small muted mono" style="margin:4px 0 0">${st.doneHours}/${st.hours} hrs · ${st.pct}%</p></div></div></div>
      <div class="card next-up" id="nextUp">${nt ? `<p class="eyebrow">Next up</p><b>${esc(nt.title)}</b><span class="small muted">${esc(skillName(nt.skill))} · ${nt.hours}h · ${esc(nt.phase.title)}</span><div class="row" style="margin-top:8px"><button class="btn btn-sm" type="button" id="askNext">Ask mentor how to start</button></div>` : '<p class="eyebrow">All done</p><b>Every task complete — run “Adapt my plan” to level up further.</b>'}</div>
      <div class="card">
        <p class="eyebrow">What if?</p>
        <label class="label" for="whatif">Hours per week · <b id="wiH">${rm.hours}</b></label>
        <input type="range" id="whatif" min="2" max="30" value="${rm.hours}"/>
        <div class="whatif-out" id="wiOut">${rem ? Math.ceil(rem / rm.hours) : 0} weeks</div>
        <p class="small muted" style="margin:4px 0 12px" id="wiNote">to finish the remaining ${rem} hrs</p>
        <button class="btn btn-sm" type="button" id="wiApply" hidden>Re-plan at this pace</button>
      </div>`;
  }

  function paint() {
    const rm = state.roadmap;
    sky?.dispose();
    root.innerHTML = `${head(rm)}
      <div id="weekBox" class="card" style="margin-bottom:28px" hidden></div>
      <div id="tableBox" style="margin-bottom:28px" hidden>
        <table class="rm-table"><thead><tr><th>Timeline</th><th>Learning focus</th><th>Suggested activity</th><th>Milestone</th></tr></thead><tbody>
          ${rm.phases.map((p) => `<tr><td>Week${p.startWeek === p.endWeek ? '' : 's'} ${p.startWeek}${p.startWeek === p.endWeek ? '' : `–${p.endWeek}`}</td><td><b>${esc(p.title)}</b></td><td>${esc(p.activity)}</td><td>${esc(p.milestone)}</td></tr>`).join('')}
        </tbody></table>
      </div>
      <div class="split">
        <div class="phases">${rm.phases.map(phaseHTML).join('')}
          ${rm.capstone ? `<div class="card ink"><p class="eyebrow">Capstone project</p><h3 class="h3" style="color:var(--paper)">${esc(rm.capstone.title)}</h3><p style="margin:8px 0 0;opacity:.85">${esc(rm.capstone.desc)}</p></div>` : ''}
        </div>
        <aside class="stack sticky" id="side">${sideHTML()}</aside>
      </div>`;
    sky = mountSkyline($('#miniSky', root), towersFor(state.target, currentLevels(state)), { compact: true });
    bind();
  }

  function refreshSide() {
    const side = $('#side', root);
    const keepSky = $('#miniSky', root).parentElement;
    const tmp = document.createElement('div');
    tmp.innerHTML = sideHTML();
    // replace everything except the live 3D canvas card
    [...side.children].forEach((c) => { if (c !== keepSky) c.remove(); });
    [...tmp.children].slice(1).forEach((c) => side.appendChild(c));
    bindSide();
  }

  function bindSide() {
    const rm = state.roadmap;
    const st = roadmapStats(rm);
    const rem = st.hours - st.doneHours;
    $('#askNext', root)?.addEventListener('click', () => { const nt = nextTask(rm); openMentor(`How should I start this task: "${nt.title}"? Give me a concrete first session plan.`); });
    const wi = $('#whatif', root);
    wi.oninput = () => {
      const h = +wi.value;
      $('#wiH', root).textContent = h;
      const w = rem ? Math.ceil(rem / h) : 0;
      $('#wiOut', root).textContent = `${w} week${w === 1 ? '' : 's'}`;
      $('#wiNote', root).textContent = `to finish the remaining ${rem} hrs · done by ${fmtDate(Date.now() + w * 7 * 864e5)}`;
      $('#wiApply', root).hidden = h === rm.hours;
    };
    $('#wiApply', root).onclick = () => {
      const h = +wi.value;
      state.profile.hours = h; save();
      const weeksLeft = Math.max(2, Math.ceil(rem / h));
      generate({ hours: h, weeks: Math.min(52, weeksLeft), progressNote: `The student changed their weekly time budget from ${rm.hours} to ${h} hours. Completed ${st.done}/${st.total} tasks so far.` });
    };
  }

  function bind() {
    const rm = state.roadmap;
    $('#weekBtn', root).onclick = () => {
      const box = $('#weekBox', root);
      box.hidden = !box.hidden;
      $('#weekBtn', root).textContent = box.hidden ? 'This week' : 'Hide week';
      if (!box.hidden) paintWeek();
    };
    $('#exportBtn', root).onclick = () => saveFile(`skyline-roadmap-${state.target}.md`, roadmapMarkdown(state), 'text/markdown');
    $('#tableBtn', root).onclick = () => { const d = $('#tableBox', root); d.hidden = !d.hidden; $('#tableBtn', root).textContent = d.hidden ? 'Table view' : 'Hide table'; };
    $('#replanBtn', root).onclick = () => {
      const st = roadmapStats(rm);
      const days = Math.max(0, Math.floor((Date.now() - rm.createdAt) / 864e5));
      const week = Math.min(rm.weeks, Math.floor(days / 7) + 1);
      const expected = Math.round((week / rm.weeks) * st.total);
      const pace = st.done >= expected ? 'They are on or ahead of schedule.' : `They are behind schedule (${st.done} done vs ~${expected} expected).`;
      generate({
        weeks: Math.max(2, rm.weeks - (week - 1)),
        progressNote: `Completed ${st.done}/${st.total} tasks (${st.doneHours}/${st.hours} hours) of the previous plan, now in week ${week} of ${rm.weeks}. ${pace} Completed: ${rm.phases.flatMap((p) => p.tasks.filter((t) => t.done).map((t) => t.title)).slice(0, 12).join('; ') || 'none yet'}.`,
      });
    };
    $$('.task input', root).forEach((inp) => inp.addEventListener('change', () => toggle(inp)));
    bindSide();
  }

  function paintWeek() {
    const rm = state.roadmap;
    const days = weekPlan(rm, rm.hours);
    const todayIdx = (new Date().getDay() + 6) % 7;
    const box = $('#weekBox', root);
    box.innerHTML = `<div class="card-title"><div><p class="eyebrow" style="margin:0">This week · ${rm.hours} hrs</p><h3 class="h3" style="font-size:26px;margin-top:4px">Your next ${rm.hours} hours, scheduled</h3></div>
      <div class="row">${inViewer() ? '' : '<button class="btn btn-sm btn-ink" type="button" id="icsBtn">Add to calendar (.ics)</button>'}<button class="btn btn-sm" type="button" id="copyWeek">Copy plan</button></div></div>
      <div class="week">${days.map((d, i) => `<div class="day ${i === todayIdx ? 'today' : ''}"><h5><span>${d.name}</span><span>${d.slots.reduce((s, x) => s + x.hours, 0)}h</span></h5>
        ${d.slots.map((s) => `<div class="slot ${s.type}"><b>${s.hours}h · ${esc(shortName(s.skill))}</b>${esc(s.title.length > 70 ? s.title.slice(0, 68) + '…' : s.title)}</div>`).join('') || '<span class="rest">Rest / review</span>'}</div>`).join('')}</div>
      <p class="small muted" style="margin:12px 0 0">Weekdays are short evening sessions; weekends carry the longer build blocks. Tick tasks in the plan below as you finish them.</p>`;
    $('#icsBtn', box)?.addEventListener('click', () => saveFile('skyline-this-week.ics', buildICS(days), 'text/calendar'));
    $('#copyWeek', box).onclick = () => copyText(days.map((d) => `${d.name}: ${d.slots.map((s) => `${s.hours}h ${s.title}`).join(' | ') || 'rest'}`).join('\n'), 'Week plan copied');
  }

  function toggle(inp) {
    const rm = state.roadmap;
    const id = inp.closest('.task').dataset.task;
    let task, phase;
    rm.phases.forEach((p) => p.tasks.forEach((t) => { if (t.id === id) { task = t; phase = p; } }));
    if (!task) return;
    const before = currentLevels(state)[task.skill] || 0;
    const r0 = readiness();
    task.done = inp.checked;
    const lv = currentLevels(state);
    const after = lv[task.skill] || 0;
    inp.closest('.task').classList.toggle('done', task.done);
    const done = phase.tasks.filter((t) => t.done).length;
    const ph = root.querySelector(`[data-phase="${phase.id}"]`);
    ph.querySelector('[data-pp]').textContent = `${done}/${phase.tasks.length} done`;
    ph.classList.toggle('complete', done === phase.tasks.length);
    sky?.update(towersFor(state.target, lv));
    if (task.done) {
      sky?.pulse(task.skill);
      logActivity(1);
      state.xp += 10 + task.hours;
      const r1 = readiness();
      toast(`${esc(skillName(task.skill))} <b>${before.toFixed(1)} → ${after.toFixed(1)}</b> ▲ · readiness ${r0}% → ${r1}%`, 'ink');
      if (done === phase.tasks.length) setTimeout(() => toast(`Milestone reached: <b>${esc(phase.title)}</b> · +50 XP`, 'orange', 4200), 400);
      if (done === phase.tasks.length) state.xp += 50;
    }
    recordReadiness(); save(); refresh();
    refreshSide();
  }

  if (state.pendingReplan) {
    const { note, hours } = state.pendingReplan;
    const rm = state.roadmap;
    state.pendingReplan = null; save();
    const days = rm ? Math.max(0, Math.floor((Date.now() - rm.createdAt) / 864e5)) : 0;
    const week = rm ? Math.min(rm.weeks, Math.floor(days / 7) + 1) : 1;
    generate({ progressNote: note, hours: hours || state.profile.hours, weeks: rm ? Math.max(2, rm.weeks - (week - 1)) : state.profile.weeks });
  } else if (state.roadmap) paint(); else generate();
  return () => sky?.dispose();
}
