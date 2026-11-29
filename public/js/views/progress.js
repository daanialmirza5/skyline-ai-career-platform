import { state, save, recordReadiness, streak, logActivity } from '../store.js';
import { ROLE_MAP, SKILL_MAP, INTEREST_MAP } from '../data.js';
import { currentLevels, analyzeGap, roadmapStats, nextTask } from '../engine.js';
import { badges, roadmapMarkdown } from '../extras.js';
import { drawShareCard } from '../share.js';
import { $, $$, esc, ring, sparkline, skillName, fmtDate, toast, saveFile, confirmBox } from '../ui.js';

export function render(root, { openMentor, refresh }) {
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
  const badgeList = badges(state, g.readiness);

  // activity heatmap: last 12 weeks
  const days = [];
  const d = new Date(); d.setDate(d.getDate() - (7 * 12 - 1) - d.getDay());
  for (let i = 0; i < 7 * 12; i++) { const k = d.toISOString().slice(0, 10); days.push(state.activity[k] || 0); d.setDate(d.getDate() + 1); }

  root.innerHTML = `
    <div class="page-head"><div>
      <p class="eyebrow">Step 07 · Progress</p>
      <h1 class="h2">Look how far <em>you’ve come.</em></h1>
      <p class="lede">Every task you tick, project you build and skill check you pass updates this dashboard — and your plan adapts with it.</p>
    </div><a class="btn" href="#onboard">Edit profile</a></div>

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
          ${nt ? `<h3 class="h3" style="font-size:26px">${esc(nt.title)}</h3><p class="small" style="margin:8px 0 14px">${esc(skillName(nt.skill))} · ${nt.hours}h · ${esc(nt.phase.title)}</p><div class="row"><a class="btn btn-ink btn-sm" href="#roadmap">Open roadmap</a><button class="btn btn-sm" id="askToday" type="button">Ask mentor</button></div>`
            : state.roadmap ? '<h3 class="h3" style="font-size:26px">Roadmap complete — adapt your plan for the next level.</h3>' : '<h3 class="h3" style="font-size:26px">Generate your roadmap to get daily actions.</h3><a class="btn btn-ink btn-sm" href="#roadmap" style="margin-top:12px">Generate roadmap</a>'}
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
    </div>

    <div class="grid-2" style="margin-top:26px">
      <div class="card" id="checkin">
        <div class="card-title"><h3 class="h3">Weekly check-in</h3><span class="badge">${(state.checkins || []).length} logged</span></div>
        <p class="muted small" style="margin:0 0 14px">Two minutes every Sunday. Skyline uses your answers to adapt the remaining plan — slower, faster or with extra help where you’re stuck.</p>
        <div class="field"><label for="ciHours">Hours you actually studied this week · <b id="ciH">${p.hours}</b></label><input type="range" id="ciHours" min="0" max="30" value="${p.hours}"/></div>
        <div class="field" style="margin-top:12px"><span class="label">How did it feel?</span><div class="seg" id="ciFeel"><button type="button" data-v="easy">Too easy</button><button type="button" data-v="right" class="on">Just right</button><button type="button" data-v="hard">Too hard</button></div></div>
        <div class="field" style="margin-top:12px"><label for="ciBlock">Anything blocking you? (optional)</label><input class="input" id="ciBlock" placeholder="e.g. backprop maths is confusing, exams next week…" maxlength="300"/></div>
        <div class="row" style="margin-top:16px"><button class="btn btn-ink" type="button" id="ciGo">Submit & adapt my plan <span class="arrow">→</span></button></div>
      </div>
      <div class="card"><div class="card-title"><h3 class="h3">Achievements</h3><span class="badge orange">${badgeList.filter((b) => b.got).length}/${badgeList.length}</span></div>
        <div class="badges">${badgeList.map((b) => `<div class="medal ${b.got ? 'got' : ''}" title="${esc(b.desc)}"><span class="ic">${b.ic}</span><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></div>`).join('')}</div>
      </div>
    </div>

    <div class="grid-2" style="margin-top:26px">
      <div class="card"><p class="eyebrow">Share your progress</p><h3 class="h3" style="font-size:26px">Your Skyline card</h3>
        <p class="muted small" style="margin:6px 0 14px">A shareable image of your skill skyline and readiness — post it on LinkedIn to show your learning journey.</p>
        <div id="cardPreview" style="border:1.5px solid var(--ink);border-radius:14px;overflow:hidden;background:var(--paper)"></div>
        <div class="row" style="margin-top:14px"><button class="btn btn-primary btn-sm" type="button" id="saveCard">Download card (.png)</button></div>
      </div>
      <div class="card"><p class="eyebrow">Your data</p><h3 class="h3" style="font-size:26px">Backup & export</h3>
        <p class="muted small" style="margin:6px 0 14px">Everything is stored privately in this browser. Back it up to move to another device, or export your roadmap to share with a mentor.</p>
        <div class="stack" style="gap:10px">
          <button class="btn btn-sm" type="button" id="expMd" ${state.roadmap ? '' : 'disabled'}>Export roadmap (.md)</button>
          <button class="btn btn-sm" type="button" id="expJson">Download backup (.json)</button>
          <label class="btn btn-sm" for="impJson" style="cursor:pointer">Restore from backup…</label>
          <input type="file" id="impJson" accept="application/json,.json" hidden/>
        </div>
      </div>
    </div>`;

  $('#askToday', root)?.addEventListener('click', () => openMentor('What should I do today?'));

  // ---- weekly check-in → adaptive re-plan ----
  let feel = 'right';
  $('#ciHours', root).oninput = (e) => { $('#ciH', root).textContent = e.target.value; };
  $$('#ciFeel button', root).forEach((b) => (b.onclick = () => { feel = b.dataset.v; $$('#ciFeel button', root).forEach((x) => x.classList.toggle('on', x === b)); }));
  $('#ciGo', root).onclick = () => {
    const hrs = +$('#ciHours', root).value;
    const blockers = $('#ciBlock', root).value.trim();
    (state.checkins ||= []).push({ at: Date.now(), hours: hrs, feel, blockers });
    logActivity(1); state.xp += 20;
    const feelText = { easy: 'The pace felt too easy — they can handle more depth and harder tasks.', right: 'The pace felt about right.', hard: 'The pace felt too hard — slow down, add more foundational practice and smaller tasks.' }[feel];
    const newHours = hrs > 0 && hrs < p.hours * 0.7 ? Math.max(2, hrs) : feel === 'easy' && hrs >= p.hours ? Math.min(30, p.hours + 2) : p.hours;
    if (newHours !== p.hours) p.hours = newHours;
    state.pendingReplan = {
      hours: newHours,
      note: `Weekly check-in: planned ${state.roadmap?.hours ?? newHours} hrs/week, actually studied ${hrs} hrs. ${feelText}${blockers ? ` Blockers: "${blockers}".` : ''} Completed ${st.done}/${st.total} tasks so far. Use ${newHours} hrs/week going forward.`,
    };
    save();
    toast('Check-in saved · adapting your plan…', 'ink');
    location.hash = '#roadmap';
  };

  // ---- share card ----
  const card = drawShareCard({ name: p.name, roleId: state.target, readiness: g.readiness, rows: g.rows, tasksDone: st.done + (state.archivedDone || 0), streak: streak() });
  card.style.cssText = 'width:100%;height:auto;display:block';
  $('#cardPreview', root).appendChild(card);
  $('#saveCard', root).onclick = () => card.toBlob((b) => b && saveFile(`skyline-${p.name.toLowerCase().replace(/\W+/g, '-')}.png`, b, 'image/png'), 'image/png');

  // ---- backup / restore ----
  $('#expMd', root).onclick = () => saveFile(`skyline-roadmap-${state.target}.md`, roadmapMarkdown(state), 'text/markdown');
  $('#expJson', root).onclick = () => saveFile('skyline-backup.json', JSON.stringify({ app: 'skyline', version: 1, savedAt: new Date().toISOString(), state }, null, 2), 'application/json');
  $('#impJson', root).onchange = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== 'skyline' || !j.state?.profile) throw new Error('Not a Skyline backup');
      if (!(await confirmBox('Replace your current journey with this backup?', { ok: 'Restore', danger: true }))) return;
      Object.keys(state).forEach((k) => delete state[k]);
      Object.assign(state, j.state);
      save(); refresh();
      toast('Backup restored ✦', 'ink');
      location.hash = '#progress';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (err) { toast(`Could not restore: ${esc(err.message)}`, 'orange'); }
  };
}
