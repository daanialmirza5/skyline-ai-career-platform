import { $, $$, esc, api, initials, toast, busy } from '../ui.js';
import { mountHero } from '../scenes.js';
import { ROLES } from '../data.js';

const ROLE_NAME = { student: 'Student', officer: 'T&P officer', dept: 'Head of department', recruiter: 'Recruiter', university: 'University admin' };

export async function render(root, ctx) {
  const meta = await api('/api/tenants');
  const st = ctx.status || {};
  const demo = meta.demo.accounts;
  root.innerHTML = `
  <div class="login">
    <section class="login-copy">
      <a class="brand" href="#/"><svg class="brand-mark" viewBox="0 0 32 32"><defs><linearGradient id="bm2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14B8A6"/><stop offset="1" stop-color="#6366F1"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#bm2)"/><rect x="7" y="15" width="4.5" height="10" rx="2" fill="#fff" opacity=".75"/><rect x="13.75" y="8" width="4.5" height="17" rx="2" fill="#fff"/><rect x="20.5" y="12" width="4.5" height="13" rx="2" fill="#fff" opacity=".88"/></svg><span class="brand-name">Skyline<small>CAMPUS</small></span></a>
      <div>
        <p class="eyebrow">Agentic placement intelligence</p>
        <h1 class="display">Placements, built on <em>proof.</em></h1>
        <p class="lede">Skyline Campus turns repositories, tests and mock drives into a verified skill graph, closes skill gaps before hiring season and runs every drive with explainable, fair and auditable decisions.</p>
      </div>
      <div class="feature-row"><span>Evidence-verified skills</span><span>AI agents · human decides</span><span>${st.graph?.engine === 'neo4j' ? 'Neo4j knowledge graph' : 'Skill knowledge graph'}</span><span>${st.automation?.provider === 'n8n' ? 'n8n automation' : 'Automation outbox'}</span><span>Signed credentials</span></div>
      <div class="card auth-card">
        <div class="seg" id="mode" style="margin-bottom:16px"><button class="on" data-m="in">Sign in</button><button data-m="up">Join your college</button></div>
        <form id="signin" class="stack" style="gap:12px" autocomplete="on">
          <div class="field"><label for="em">Email</label><input class="input" id="em" name="email" type="email" autocomplete="username" placeholder="you@college.edu" required></div>
          <div class="field"><label for="pw">Password</label><input class="input" id="pw" name="password" type="password" autocomplete="current-password" required></div>
          <button class="btn btn-primary" type="submit">Sign in</button>
        </form>
        <form id="signup" class="stack" style="gap:12px" hidden>
          <div class="field"><label>College join code</label><input class="input" name="joinCode" placeholder="from your T&P cell, e.g. HIT-2027" required></div>
          <div class="grid-2" style="gap:10px"><div class="field"><label>Full name</label><input class="input" name="name" required></div><div class="field"><label>Branch</label><select class="input" name="branch">${['CSE', 'IT', 'AIML', 'ENTC', 'MECH'].map((b) => `<option>${b}</option>`).join('')}</select></div></div>
          <div class="grid-2" style="gap:10px"><div class="field"><label>Email</label><input class="input" name="email" type="email" required></div><div class="field"><label>Target role</label><select class="input" name="target">${ROLES.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></div></div>
          <div class="grid-2" style="gap:10px"><div class="field"><label>Password</label><input class="input" name="password" type="password" autocomplete="new-password" placeholder="8+ chars, letters + number" required></div><div class="field"><label>CGPA (verified by T&P)</label><input class="input" name="cgpa" inputmode="decimal" placeholder="e.g. 7.4"></div></div>
          <button class="btn btn-primary" type="submit">Create student account</button>
        </form>
        <hr class="rule">
        <p class="label" style="margin:0 0 8px">Demo accounts · password <span class="kbd">${esc(meta.demo.password)}</span></p>
        <div class="demo-grid">${demo.map((a) => `<button class="persona" data-email="${esc(a.email)}"><span class="avatar ${a.role}">${esc(initials(a.name))}</span><span><b>${esc(a.name)}</b><small>${esc(ROLE_NAME[a.role])} · ${esc(a.role === 'recruiter' ? `${a.org}${a.approved ? '' : ' (pending)'}` : a.role === 'dept' ? `${a.dept_branch} · ${a.code}` : a.code)}</small></span></button>`).join('')}</div>
      </div>
      <p class="small muted" style="margin:0">Demo data: ${meta.colleges.length} fictional colleges, ${meta.colleges.reduce((s, t) => s + t.students, 0)} synthetic students. Each college is an isolated tenant.</p>
    </section>
    <section class="login-canvas">
      <div class="stage" id="hero"></div>
      <div class="float-card" style="left:24px;top:24px"><span class="muted">Skill states</span><b>Claimed → Verified</b><span class="small muted">no proof, no "verified"</span></div>
      <div class="float-card" style="right:24px;top:110px;animation-delay:-2s"><span class="muted">Every decision</span><b>Reproducible</b><span class="small muted">rule version + inputs hash</span></div>
      <div class="float-card" style="left:40px;bottom:30px;animation-delay:-4s"><span class="muted">Fairness monitor</span><b>Four-fifths rule</b><span class="small muted">a human reviews every flag</span></div>
    </section>
  </div>`;
  ctx.onLeave(mountHero($('#hero', root)));

  const signIn = async (email, password, btn) => {
    busy(btn, true, 'Signing in…');
    try { await api('/api/auth/login', { method: 'POST', body: { email, password } }); window.dispatchEvent(new Event('skyline:session')); }
    catch { /* toast shown */ } finally { busy(btn, false); }
  };
  $('#signin', root).onsubmit = (e) => { e.preventDefault(); signIn($('#em', root).value, $('#pw', root).value, e.target.querySelector('button')); };
  $('#signup', root).onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type=submit]'); busy(btn, true, 'Creating…');
    try { await api('/api/auth/signup', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Welcome to Skyline Campus', 'ink'); window.dispatchEvent(new Event('skyline:session')); }
    catch { /* toast */ } finally { busy(btn, false); }
  };
  $$('#mode button', root).forEach((b) => b.onclick = () => { $$('#mode button', root).forEach((x) => x.classList.toggle('on', x === b)); $('#signin', root).hidden = b.dataset.m !== 'in'; $('#signup', root).hidden = b.dataset.m !== 'up'; });
  $$('[data-email]', root).forEach((b) => b.addEventListener('click', () => { $('#em', root).value = b.dataset.email; $('#pw', root).value = meta.demo.password; signIn(b.dataset.email, meta.demo.password, b); }));
}
