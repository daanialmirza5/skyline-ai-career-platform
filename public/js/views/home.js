import { state, save, resetAll } from '../store.js';
import { mountHero } from '../scenes.js';
import { aiStatus, modelLabel } from '../ai.js';
import { $, esc, toast } from '../ui.js';

export const DEMO_PROFILE = {
  name: 'Aarav',
  degree: 'B.Tech / B.E. Computer Science',
  year: '2nd Year',
  interests: ['ai', 'problem'],
  skills: { python: 3, math: 2 },
  goal: 'unsure',
  hours: 10,
  weeks: 12,
};

export function render(root, { go }) {
  const p = state.profile;
  root.innerHTML = `
  <section class="home">
    <div class="home-canvas" id="heroCanvas" aria-hidden="true"></div>
    <div class="home-copy">
      <div class="home-top">
        <a class="brand" href="#/home" aria-label="Skyline">
          <svg class="brand-mark" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="9" fill="#171614"/><rect x="6.5" y="17" width="5.5" height="11" fill="#efe9de"/><rect x="14.25" y="8" width="5.5" height="20" fill="#ff5a1f"/><rect x="22" y="12.5" width="5.5" height="15.5" fill="#efe9de"/></svg>
          <span class="brand-name">Sky<em>line</em></span>
        </a>
        <span class="badge ${aiStatus.ai ? 'ai' : 'local'}">${aiStatus.ai ? esc(modelLabel()) + ' · live' : 'Local engine'}</span>
      </div>
      <div class="home-hero">
        <p class="eyebrow">AI career companion for students</p>
        <h1 class="display">Build your<br/>career <em>skyline.</em></h1>
        <p class="lede">Tell Skyline where you are today. It maps the skills you have, the ones your dream tech role needs, and builds a week-by-week plan to close the gap — then grows with you as you learn.</p>
        <div class="cta-row">
          <a class="btn btn-primary" href="#/onboard">Start mapping <span class="arrow">→</span></a>
          <button class="btn" id="demoBtn" type="button">Try a demo student</button>
        </div>
        ${p ? `<a class="continue-link" href="#/${state.roadmap ? 'progress' : state.target ? 'skyline' : 'discover'}">Continue as ${esc(p.name || 'you')} →</a>` : ''}
      </div>
      <ol class="home-steps">
        <li><b>01</b><span>Discover paths</span></li>
        <li><b>02</b><span>Measure the gap</span></li>
        <li><b>03</b><span>Follow the plan</span></li>
        <li><b>04</b><span>Watch it grow</span></li>
      </ol>
    </div>
    <div class="home-tag">EVERY TOWER IS A SKILL<br/>DRAG · WATCH IT RISE</div>
  </section>`;

  $('#demoBtn').onclick = () => {
    resetAll();
    state.profile = structuredClone(DEMO_PROFILE);
    save();
    toast('Loaded demo student: <b>Aarav</b>, B.Tech CSE 2nd year', 'ink');
    go('discover');
  };

  const dispose = mountHero($('#heroCanvas'));
  return dispose;
}
