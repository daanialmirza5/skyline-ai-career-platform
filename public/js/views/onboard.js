import { state, save, resetFrom } from '../store.js';
import { SKILLS, SKILL_MAP, INTERESTS, DEGREES, YEARS, ROLES, LEVELS } from '../data.js';
import { extractFromText } from '../engine.js';
import { aiTask } from '../ai.js';
import { $, $$, esc, toast, sourceBadge, confirmBox } from '../ui.js';

const N = 5;
const CAT_ORDER = ['Programming', 'Frontend', 'Backend', 'Databases', 'Data & AI', 'Infrastructure', 'Security', 'Mobile', 'Design', 'Tools', 'Soft skills'];

export function render(root, { go, alive }) {
  const draft = structuredClone(state.profile || { name: '', degree: DEGREES[0], year: YEARS[1], interests: [], skills: {}, goal: 'unsure', hours: 10, weeks: 12 });
  let cur = 0;
  let extractNote = '';
  let resumeText = '';

  const foot = (i, nextLabel = 'Continue') => `
    <div class="step-foot">
      <div class="dots">${Array.from({ length: N }, (_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row">
        ${i > 0 ? '<button class="btn btn-sm" data-act="back" type="button">← Back</button>' : ''}
        <button class="btn ${i === N - 1 ? 'btn-ink' : 'btn-primary'}" data-act="next" type="button">${nextLabel} <span class="arrow">→</span></button>
      </div>
    </div>`;

  const steps = [
    () => `<span class="step-num">01 / 05 · ABOUT YOU</span>
      <h2 class="h3" style="margin-top:8px">First — who are you?</h2>
      <p class="muted" style="margin:6px 0 22px">Your education helps Skyline pitch recommendations at the right level.</p>
      <div class="grid-2">
        <div class="field" style="grid-column:1/-1"><label for="f-name">Your first name</label><input class="input" id="f-name" value="${esc(draft.name)}" placeholder="e.g. Priya" maxlength="40"/></div>
        <div class="field"><label for="f-degree">Education</label><select class="input" id="f-degree">${DEGREES.map((d) => `<option ${d === draft.degree ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
        <div class="field"><label for="f-year">Year</label><select class="input" id="f-year">${YEARS.map((y) => `<option ${y === draft.year ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
      </div>${foot(0)}`,

    () => `<span class="step-num">02 / 05 · INTERESTS</span>
      <h2 class="h3" style="margin-top:8px">What pulls you in?</h2>
      <p class="muted" style="margin:6px 0 22px">Pick everything that genuinely excites you — interests weigh heavily in your career matches.</p>
      <div class="chips" id="interestChips">${INTERESTS.map((it) => `<button type="button" class="chip ${draft.interests.includes(it.id) ? 'on' : ''}" data-id="${it.id}">${it.name}</button>`).join('')}</div>
      ${foot(1)}`,

    () => {
      const owned = Object.keys(draft.skills);
      return `<span class="step-num">03 / 05 · SKILLS</span>
      <h2 class="h3" style="margin-top:8px">What can you already do?</h2>
      <p class="muted" style="margin:6px 0 16px">Paste your resume and let AI read it — or tap skills and rate yourself honestly. You'll verify them in a quick skill check later.</p>
      <div class="resume-box">
        <div class="field"><label for="f-resume">Resume / LinkedIn “About” (optional)</label>
        <textarea class="input" id="f-resume" placeholder="e.g. 2nd-year B.Tech CSE student. Built a Flask app with Python and SQLite, solved 150 LeetCode problems, learning React…">${esc(resumeText)}</textarea></div>
        <div class="row" style="margin-top:10px"><button class="btn btn-sm btn-ink" type="button" id="extractBtn">✦ Read it with AI</button><span class="small muted" id="extractNote">${extractNote}</span></div>
      </div>
      <div class="skill-groups">
        ${CAT_ORDER.map((c) => {
          const list = SKILLS.filter((s) => s.cat === c);
          return list.length ? `<div><span class="label">${c}</span><div class="chips">${list.map((s) => `<button type="button" class="chip sm ${draft.skills[s.id] ? 'on' : ''}" data-skill="${s.id}">${s.name}</button>`).join('')}</div></div>` : '';
        }).join('')}
      </div>
      <hr class="rule"/>
      <span class="label">Your stack — rate each skill (1 aware → 5 expert)</span>
      <div class="stack-list" id="stackList">
        ${owned.length ? owned.map((id) => `<div class="stack-row" data-id="${id}"><span class="nm">${SKILL_MAP[id].name}</span>
          <span class="row" style="gap:10px"><span class="rater">${[1, 2, 3, 4, 5].map((l) => `<button type="button" class="${draft.skills[id] >= l ? 'on' : ''}" data-lvl="${l}" title="${LEVELS[l]}">${l}</button>`).join('')}</span><span class="rater-name">${LEVELS[draft.skills[id]]}</span></span>
          <button class="x-btn" type="button" data-rm="${id}" aria-label="Remove ${SKILL_MAP[id].name}">✕</button></div>`).join('') : '<p class="small muted" style="margin:6px 0">No skills yet — that’s completely fine. Everyone starts somewhere.</p>'}
      </div>
      ${foot(2)}`;
    },

    () => `<span class="step-num">04 / 05 · ASPIRATION</span>
      <h2 class="h3" style="margin-top:8px">Where are you headed?</h2>
      <p class="muted" style="margin:6px 0 4px">Not sure is a perfectly good answer — Skyline will recommend paths for you.</p>
      <div class="goal-grid">
        <button type="button" class="goal-opt ${draft.goal === 'unsure' ? 'on' : ''}" data-goal="unsure"><span class="g">?</span><b>Not sure yet</b><span class="small">Recommend for me</span></button>
        ${ROLES.map((r) => `<button type="button" class="goal-opt ${draft.goal === r.id ? 'on' : ''}" data-goal="${r.id}"><span class="g">${r.glyph}</span><b>${r.name}</b></button>`).join('')}
      </div>${foot(3)}`,

    () => `<span class="step-num">05 / 05 · TIME</span>
      <h2 class="h3" style="margin-top:8px">How much time can you give?</h2>
      <p class="muted" style="margin:6px 0 22px">Be realistic — your roadmap is built around this budget and adapts if life gets busy.</p>
      <div class="grid-2">
        <div class="field"><label for="f-hours">Hours per week · <b id="hv">${draft.hours}</b></label><input type="range" id="f-hours" min="2" max="30" value="${draft.hours}"/></div>
        <div class="field"><label for="f-weeks">Target timeline · <b id="wv">${draft.weeks}</b> weeks</label><input type="range" id="f-weeks" min="4" max="52" value="${draft.weeks}"/></div>
      </div>
      <div class="card flat" style="margin-top:24px;background:var(--paper)">
        <div class="time-out" id="tv">${draft.hours * draft.weeks}<small> focused hours of learning</small></div>
        <p class="small muted" style="margin:8px 0 0" id="tvNote">${noteFor(draft.hours)}</p>
      </div>
      ${foot(4, 'Find my career paths')}`,
  ];

  root.innerHTML = `
    <div class="onboard">
      <div class="page-head"><div>
        <p class="eyebrow">Step 01 · Profile</p>
        <h1 class="h2">Let’s map <em>where you are.</em></h1>
        <p class="lede">Five quick cards. Skyline uses your background, skills, interests and time to personalise everything that follows.</p>
      </div></div>
      <div class="deck" id="deck">${steps.map((_, i) => `<div class="step" data-i="${i}"><div class="card">${steps[i]()}</div></div>`).join('')}</div>
    </div>`;

  const deck = $('#deck', root);
  const stepEl = (i) => deck.querySelector(`.step[data-i="${i}"]`);
  const layout = () => {
    $$('.step', deck).forEach((el) => {
      const i = +el.dataset.i;
      el.className = `step ${i < cur ? 'is-past' : i === cur ? 'is-current' : i === cur + 1 ? 'is-next' : i === cur + 2 ? 'is-later' : 'is-hidden'}`;
      el.inert = i !== cur;
    });
  };
  const rerender = (i) => { stepEl(i).querySelector('.card').innerHTML = steps[i](); bind(i); };

  function readStep0() {
    const s = stepEl(0);
    draft.name = $('#f-name', s).value.trim();
    draft.degree = $('#f-degree', s).value;
    draft.year = $('#f-year', s).value;
  }

  function next() {
    if (cur === 0) readStep0();
    if (cur === 1 && !draft.interests.length) { toast('Pick at least one interest.', 'orange'); return; }
    if (cur === N - 1) return finish();
    cur++;
    layout();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function back() { if (cur === 0) readStep0(); cur = Math.max(0, cur - 1); layout(); }

  async function finish() {
    if (state.roadmap && !(await confirmBox('Updating your profile rebuilds your recommendations and roadmap. Continue?', { ok: 'Rebuild' }))) return;
    draft.name = draft.name || 'Student';
    state.profile = draft;
    state.target = null;
    resetFrom('profile');
    save();
    toast(`Profile saved — finding paths for <b>${esc(draft.name)}</b>…`, 'ink');
    go('discover');
  }

  function bind(i) {
    const s = stepEl(i);
    s.querySelector('[data-act="next"]').onclick = next;
    const b = s.querySelector('[data-act="back"]');
    if (b) b.onclick = back;
    if (i === 0) $('#f-name', s).onkeydown = (e) => { if (e.key === 'Enter') next(); };
    if (i === 1) {
      $$('#interestChips .chip', s).forEach((c) => (c.onclick = () => {
        const id = c.dataset.id;
        draft.interests = draft.interests.includes(id) ? draft.interests.filter((x) => x !== id) : [...draft.interests, id];
        c.classList.toggle('on');
      }));
    }
    if (i === 2) {
      $('#f-resume', s).oninput = (e) => { resumeText = e.target.value; };
      $$('[data-skill]', s).forEach((c) => (c.onclick = () => {
        const id = c.dataset.skill;
        if (draft.skills[id]) delete draft.skills[id]; else draft.skills[id] = 2;
        rerender(2);
      }));
      $$('.stack-row', s).forEach((row) => {
        const id = row.dataset.id;
        $$('[data-lvl]', row).forEach((btn) => (btn.onclick = () => { draft.skills[id] = +btn.dataset.lvl; rerender(2); }));
      });
      $$('[data-rm]', s).forEach((x) => (x.onclick = () => { delete draft.skills[x.dataset.rm]; rerender(2); }));
      $('#extractBtn', s).onclick = async () => {
        const text = $('#f-resume', s).value.trim();
        resumeText = text;
        if (text.length < 20) { toast('Paste a few lines of your resume first.', 'orange'); return; }
        const btn = $('#extractBtn', s);
        btn.disabled = true; btn.textContent = 'Reading…';
        const { data, source } = await aiTask('extract', { text }, () => extractFromText(text));
        if (!alive()) return;
        let added = 0;
        (data.skills || []).forEach(({ id, level }) => { if (SKILL_MAP[id] && (draft.skills[id] || 0) < level) { draft.skills[id] = level; added++; } });
        (data.interests || []).forEach((it) => { if (!draft.interests.includes(it)) draft.interests.push(it); });
        if (data.degree && DEGREES.includes(data.degree)) draft.degree = data.degree;
        if (data.year && YEARS.includes(data.year)) draft.year = data.year;
        extractNote = `${sourceBadge(source)} ${esc(data.summary || '')} · ${added} skill${added === 1 ? '' : 's'} added`;
        rerender(2); rerender(1); rerender(0);
        toast(`Found <b>${(data.skills || []).length}</b> skills in your text`, 'ink');
      };
    }
    if (i === 3) {
      $$('[data-goal]', s).forEach((g) => (g.onclick = () => { draft.goal = g.dataset.goal; $$('[data-goal]', s).forEach((x) => x.classList.toggle('on', x === g)); }));
    }
    if (i === 4) {
      const upd = () => {
        draft.hours = +$('#f-hours', s).value; draft.weeks = +$('#f-weeks', s).value;
        $('#hv', s).textContent = draft.hours; $('#wv', s).textContent = draft.weeks;
        $('#tv', s).innerHTML = `${draft.hours * draft.weeks}<small> focused hours of learning</small>`;
        $('#tvNote', s).textContent = noteFor(draft.hours);
      };
      $('#f-hours', s).oninput = upd; $('#f-weeks', s).oninput = upd;
    }
  }

  steps.forEach((_, i) => bind(i));
  layout();
}

function noteFor(h) {
  if (h <= 5) return 'A light, steady pace — perfect alongside heavy coursework.';
  if (h <= 12) return 'A strong, sustainable pace — about 1.5 hours a day.';
  if (h <= 20) return 'An intensive pace — great for semester breaks.';
  return 'Bootcamp mode — make sure you leave room to rest.';
}
