// Skyline — app shell: rail, router, mentor chat.
import { state, save, resetAll, readiness } from './store.js';
import { ROLE_MAP, SKILL_MAP, INTEREST_MAP } from './data.js';
import { currentLevels, analyzeGap, roadmapStats, nextTask, mentorReply } from './engine.js';
import { checkStatus, aiStatus, aiChat, modelLabel } from './ai.js';
import { $, esc, md, toast, confirmBox } from './ui.js';
import * as home from './views/home.js';
import * as onboard from './views/onboard.js';
import * as discover from './views/discover.js';
import * as assess from './views/assess.js';
import * as skyline from './views/skyline.js';
import * as roadmap from './views/roadmap.js';
import * as projects from './views/projects.js';
import * as progress from './views/progress.js';
import * as interview from './views/interview.js';
import * as opportunities from './views/opportunities.js';

const VIEWS = { home, onboard, discover, assess, skyline, roadmap, projects, progress, interview, opportunities };
const STEPS = [
  { id: 'onboard', label: 'Profile' },
  { id: 'discover', label: 'Discover paths' },
  { id: 'assess', label: 'Skill check' },
  { id: 'skyline', label: 'Skill gap · 3D' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'projects', label: 'Projects' },
  { id: 'progress', label: 'Progress' },
  { id: 'interview', label: 'Interview prep' },
  { id: 'opportunities', label: 'Opportunities' },
];
const NEEDS = { discover: 'profile', assess: 'target', skyline: 'target', roadmap: 'target', projects: 'target', progress: 'target', interview: 'target', opportunities: 'target' };

const isDone = (id) => ({
  onboard: !!state.profile,
  discover: !!state.target,
  assess: !!state.assessment,
  skyline: !!state.gapAI,
  roadmap: !!state.roadmap,
  projects: Object.keys(state.built || {}).length > 0,
  progress: roadmapStats(state.roadmap).done > 0,
  interview: (state.interview?.sessions || []).length > 0,
  opportunities: !!(state.opps?.match || state.opps?.review),
}[id]);
const isLocked = (id) => (NEEDS[id] === 'profile' && !state.profile) || (NEEDS[id] === 'target' && !state.target);

export function go(name) {
  if (location.hash === `#${name}`) route();
  else location.hash = `#${name}`;
}

export function renderRail(active) {
  const rail = $('#rail');
  const r = readiness();
  const role = ROLE_MAP[state.target];
  rail.innerHTML = `
    <a class="brand" href="#home" aria-label="Skyline home">
      <svg class="brand-mark" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="9" fill="#171614"/><rect x="6.5" y="17" width="5.5" height="11" fill="#efe9de"/><rect x="14.25" y="8" width="5.5" height="20" fill="#ff5a1f"/><rect x="22" y="12.5" width="5.5" height="15.5" fill="#efe9de"/></svg>
      <span class="brand-name">Sky<em>line</em></span>
    </a>
    <ol class="nav">
      ${STEPS.map((s, i) => `<li><a href="#${s.id}" class="${active === s.id ? 'active' : ''} ${isDone(s.id) ? 'done' : ''} ${isLocked(s.id) ? 'locked' : ''}" ${active === s.id ? 'aria-current="page"' : ''}>
        <span class="num">${String(i + 1).padStart(2, '0')}</span><span class="lbl">${s.label}</span><span class="tick">${isDone(s.id) ? '●' : ''}</span></a></li>`).join('')}
    </ol>
    ${r != null ? `<div class="rail-meter"><div class="lbl"><span>Readiness</span><span>${esc(role?.name || '')}</span></div><div class="val">${r}%</div><div class="bar"><i style="width:${r}%"></i></div></div>` : ''}
    <div class="rail-foot">
      <div class="ai-pill ${aiStatus.ai ? 'on' : ''}" title="${aiStatus.ai ? 'Live AI via the Anthropic API' : 'Add ANTHROPIC_API_KEY on the server to enable Claude'}">
        <span class="dot"></span><span>${aiStatus.ai ? `${esc(modelLabel())} · live` : 'Local engine · offline AI'}</span></div>
      <button class="link-btn" id="resetBtn">Reset my journey</button>
    </div>`;
  $('#resetBtn').onclick = async () => {
    if (await confirmBox('Reset everything and start over?', { ok: 'Reset', danger: true })) { resetAll(); toast('Fresh start ✦', 'ink'); go('home'); }
  };
}

let cleanup = null;
let navToken = 0;
async function route() {
  let name = (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0];
  if (!VIEWS[name]) name = 'home';
  if (isLocked(name)) {
    const to = NEEDS[name] === 'profile' ? 'onboard' : state.profile ? 'discover' : 'onboard';
    toast(NEEDS[name] === 'profile' ? 'Build your profile first.' : 'Pick a target career first.', 'ink');
    location.replace(`#${to}`);
    return;
  }
  try { cleanup?.(); } catch (e) { console.warn(e); }
  cleanup = null;
  const root = $('#view');
  root.classList.remove('enter');
  root.innerHTML = '';
  document.body.dataset.view = name;
  renderRail(name);
  window.scrollTo(0, 0);
  void root.offsetWidth;
  root.classList.add('enter');
  try {
    const token = ++navToken;
    const ctx = { go, refresh: () => renderRail(name), openMentor, alive: () => token === navToken };
    cleanup = (await VIEWS[name].render(root, ctx)) || null;
    if (token !== navToken) { try { cleanup?.(); } catch { /* ignore */ } cleanup = null; }
  } catch (err) {
    console.error(err);
    root.innerHTML = `<div class="empty"><h2 class="h2">Something went <em>sideways.</em></h2><p class="lede" style="margin:12px auto">${esc(err.message)}</p><a class="btn" href="#home">Back home</a></div>`;
  }
}

/* ---------------- mentor chat ---------------- */
function mentorContext() {
  const p = state.profile || {};
  const ctx = {
    student: {
      name: p.name, education: [p.degree, p.year].filter(Boolean).join(', '),
      interests: (p.interests || []).map((i) => INTEREST_MAP[i]?.name),
      hoursPerWeek: p.hours, timelineWeeks: p.weeks,
    },
  };
  if (state.target) {
    const lv = currentLevels(state);
    const g = analyzeGap(state.target, lv);
    ctx.targetRole = ROLE_MAP[state.target].name;
    ctx.readinessPercent = g.readiness;
    ctx.skills = g.rows.map((r) => ({ skill: r.name, have: r.have, need: r.need }));
    ctx.topGaps = g.gaps.slice(0, 4).map((r) => r.name);
  }
  if (state.roadmap) {
    const st = roadmapStats(state.roadmap);
    const upcoming = [];
    state.roadmap.phases.forEach((ph) => ph.tasks.forEach((t) => { if (!t.done && upcoming.length < 4) upcoming.push(`${t.title} (${SKILL_MAP[t.skill]?.name}, ${t.hours}h, ${ph.title})`); }));
    ctx.roadmap = {
      progress: `${st.done}/${st.total} tasks, ${st.doneHours}/${st.hours} hours`,
      phases: state.roadmap.phases.map((ph) => `Weeks ${ph.startWeek}-${ph.endWeek}: ${ph.title}`),
      nextTasks: upcoming,
    };
  }
  const built = Object.values(state.built || {}).map((b) => b.title);
  if (built.length) ctx.projectsBuilt = built;
  const ses = state.interview?.sessions || [];
  if (ses.length) ctx.interviewAverage = (ses.reduce((s, x) => s + x.score, 0) / ses.length).toFixed(1);
  return ctx;
}

const SUGGEST = ['What should I do today?', 'Am I on track?', 'Explain my biggest gap', 'Which project should I build?', 'How do I prepare for interviews?'];

function renderLog() {
  const log = $('#mentorLog');
  const name = state.profile?.name ? `, ${esc(state.profile.name)}` : '';
  const greet = `<div class="msg bot"><p>Hi${name} 👋 I'm your Skyline mentor. I can see your profile, skill gaps and roadmap — ask me what to do next, whether you're on track, or how to prepare for interviews.</p></div>`;
  log.innerHTML = greet + state.chat.map((m) => `<div class="msg ${m.role === 'user' ? 'user' : 'bot'}">${m.role === 'user' ? `<p>${esc(m.content)}</p>` : md(m.content)}</div>`).join('');
  log.scrollTop = log.scrollHeight;
  $('#mentorSuggest').innerHTML = SUGGEST.map((s) => `<button class="chip" type="button">${s}</button>`).join('');
  $('#mentorSuggest').querySelectorAll('button').forEach((b) => (b.onclick = () => sendMentor(b.textContent)));
}

let sending = false;
async function sendMentor(text) {
  text = text.trim();
  if (!text || sending) return;
  sending = true;
  state.chat.push({ role: 'user', content: text });
  renderLog();
  const log = $('#mentorLog');
  const bubble = document.createElement('div');
  bubble.className = 'msg bot typing';
  log.appendChild(bubble);
  log.scrollTop = log.scrollHeight;
  let reply = '';
  if (aiStatus.ai) {
    try {
      reply = await aiChat(state.chat.slice(-12), mentorContext(), (t) => { bubble.innerHTML = md(t); log.scrollTop = log.scrollHeight; });
    } catch (e) { console.warn('[mentor] AI failed, using local engine', e); reply = ''; }
  }
  if (!reply) {
    await new Promise((r) => setTimeout(r, 450));
    reply = mentorReply(state, text);
    bubble.innerHTML = md(reply);
  }
  bubble.classList.remove('typing');
  state.chat.push({ role: 'assistant', content: reply });
  if (state.chat.length > 40) state.chat.splice(0, state.chat.length - 40);
  save();
  renderLog();
  sending = false;
}

function initMentor() {
  const panel = $('#mentor');
  $('#mentorFab').onclick = () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) { renderLog(); $('#mentorInput').focus(); }
  };
  $('#mentorClose').onclick = () => { panel.hidden = true; };
  $('#mentorForm').onsubmit = (e) => {
    e.preventDefault();
    const inp = $('#mentorInput');
    sendMentor(inp.value);
    inp.value = '';
  };
}
export function openMentor(prompt) {
  $('#mentor').hidden = false;
  renderLog();
  if (prompt) sendMentor(prompt);
}

/* ---------------- boot ---------------- */
window.addEventListener('hashchange', route);
window.addEventListener('skyline:ai-status', () => renderRail(document.body.dataset.view));
initMentor();
checkStatus().finally(route);
