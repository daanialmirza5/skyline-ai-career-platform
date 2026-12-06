// Skyline Campus SPA shell: session, role-based navigation, hash router.
import { $, esc, api, initials, toast, modal } from './ui.js';
import * as login from './views/login.js';
import * as student from './views/student.js';
import * as officer from './views/officer.js';
import * as recruiter from './views/recruiter.js';
import * as org from './views/org.js';

const I = {
  graph: 'M3 3v18h18 M7 15l4-4 3 3 5-6', building: 'M3 21h18 M5 21V7l7-4 7 4v14 M9 10h.01 M15 10h.01 M9 14h.01 M15 14h.01',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4', clipboard: 'M9 4h6v3H9z M7 5H5v16h14V5h-2 M9 12h6 M9 16h4',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z M8 17h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6',
  calendar: 'M4 6h16v15H4z M4 10h16 M8 3v4 M16 3v4', award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M8.5 14l-1.5 7 5-3 5 3-1.5-7',
  file: 'M14 3H6v18h12V7z M14 3v4h4 M9 13h6 M9 17h6', lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4',
  grid: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z', sparkles: 'M12 3l1.8 4.7L18 9.5l-4.2 1.8L12 16l-1.8-4.7L6 9.5l4.2-1.8z M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  check: 'M4 4h16v16H4z M8 12l3 3 5-6', users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  mail: 'M4 6h16v12H4z M4 7l8 6 8-6', chart: 'M4 20V10 M10 20V4 M16 20v-8 M22 20H2', scale: 'M12 3v18 M5 21h14 M6 7l-3 6a3 3 0 0 0 6 0z M18 7l-3 6a3 3 0 0 0 6 0z M6 7h12',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  uni: 'M3 10l9-6 9 6 M5 10v9 M19 10v9 M9 10v9 M15 10v9 M3 21h18', cog: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>`;

const NAV = {
  student: [['profile', 'My skill graph', 'graph'], ['companies', 'Target companies', 'building'], ['proveit', 'Prove-it check', 'shield'], ['mock', 'Mock drive', 'clipboard'], ['learning', 'Learning path', 'route'], ['drives', 'Drives & eligibility', 'calendar'], ['credentials', 'Credentials', 'award'], ['resume', 'One-click resume', 'file'], ['privacy', 'Privacy & consent', 'lock']],
  officer: [['dashboard', 'Cohort dashboard', 'grid'], ['agents', 'AI agents', 'sparkles'], ['approvals', 'Approvals', 'check'], ['drives', 'Drives & rules', 'calendar'], ['students', 'Students', 'users'], ['mock', 'Mock drive setup', 'clipboard'], ['outreach', 'Outreach (n8n)', 'mail'], ['reports', 'Reports', 'chart'], ['trust', 'Fairness & audit', 'scale']],
  recruiter: [['search', 'Verified talent search', 'search'], ['shortlist', 'Requirements & shortlist', 'star']],
  dept: [['dashboard', 'Department dashboard', 'grid'], ['students', 'Department students', 'users'], ['reports', 'Department report', 'chart']],
  university: [['overview', 'University overview', 'uni']],
};
const VIEWS = { student, officer, recruiter, dept: org.dept, university: org.university };
const PREFIX = { student: 's', officer: 'o', recruiter: 'r', dept: 'd', university: 'u' };
const ROLE_LABEL = { student: 'Student', officer: 'T&P officer', recruiter: 'Recruiter', dept: 'Head of department', university: 'University admin' };

const state = { session: null, status: null, cleanups: [], token: 0 };
export const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

async function loadSession() {
  const [me, status] = await Promise.all([api('/api/auth/me', { quiet: true }).catch(() => ({ user: null })), api('/api/status', { quiet: true }).catch(() => null)]);
  state.session = me.user ? me : null;
  state.status = status;
}

async function rail(active) {
  const s = state.session;
  const r = $('#rail');
  if (!s) { r.hidden = true; return; }
  r.hidden = false;
  const role = s.user.role;
  let pending = 0;
  if (role === 'officer') pending = (await api('/api/officer/approvals?status=pending', { quiet: true }).catch(() => [])).length;
  const st = state.status || {};
  const scopeCard = role === 'university' && s.university
    ? `<div class="tenant"><span>University</span><b>${esc(s.university.name)}</b><span>Aggregates across colleges</span></div>`
    : `<div class="tenant"><span>${esc(s.tenant.code)} · ${role === 'dept' ? `${esc(s.user.dept)} department` : 'college tenant'}</span><b>${esc(s.tenant.name)}</b><span>${esc(s.tenant.city)} · data isolated</span></div>`;
  r.innerHTML = `
    <a class="brand" href="#/" aria-label="Skyline Campus">
      <svg class="brand-mark" viewBox="0 0 32 32"><defs><linearGradient id="bm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14B8A6"/><stop offset="1" stop-color="#6366F1"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#bm)"/><rect x="7" y="15" width="4.5" height="10" rx="2" fill="#fff" opacity=".75"/><rect x="13.75" y="8" width="4.5" height="17" rx="2" fill="#fff"/><rect x="20.5" y="12" width="4.5" height="13" rx="2" fill="#fff" opacity=".88"/></svg>
      <span class="brand-name">Skyline<small>CAMPUS</small></span>
    </a>
    ${scopeCard}
    <ul class="nav">${NAV[role].map(([id, label, ic]) => `<li><a href="#/${PREFIX[role]}/${id}" class="${active === id ? 'active' : ''}">${icon(ic)}<span class="lbl">${label}</span>${id === 'approvals' && pending ? `<span class="count">${pending}</span>` : '<span></span>'}</a></li>`).join('')}</ul>
    <div class="rail-foot">
      <div class="ctx" style="flex-direction:column;align-items:stretch">
        <span class="pill ${st.graph?.connected ? 'on' : ''}" title="Skill knowledge graph"><i></i>${st.graph?.engine === 'neo4j' ? `Neo4j graph${st.graph.nodes ? ` · ${st.graph.nodes} nodes` : ''}` : 'SQL graph'}</span>
        <span class="pill ${st.ai ? 'on' : ''}" title="Agent reasoning"><i></i>${st.ai ? esc(st.model) : 'Local AI agents'}</span>
        <span class="pill ${st.automation?.provider === 'n8n' ? 'on' : ''}" title="Outbound automation"><i></i>${st.automation?.provider === 'n8n' ? 'n8n automation' : 'Automation log'}</span>
      </div>
      <div class="who"><span class="avatar ${role}">${esc(initials(s.user.name))}</span><div style="min-width:0;flex:1"><b style="font-size:13.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.user.name)}</b><span class="small muted">${esc(role === 'recruiter' ? s.user.org : ROLE_LABEL[role])}</span></div>
        <button class="icon-btn" id="account" title="Account" aria-label="Account settings" style="padding:0;display:grid;place-items:center"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="${I.cog}"/></svg></button></div>
      <button class="link-btn" id="logout">Sign out</button>
    </div>`;
  $('#logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); state.session = null; go('#/'); };
  $('#account').onclick = async () => {
    const res = await modal(`<form><p class="eyebrow">Account</p><h3 class="h3" style="margin-bottom:6px">${esc(s.user.name)}</h3><p class="small muted" style="margin:0 0 14px">${esc(s.user.email || '')} · ${esc(ROLE_LABEL[role])}</p>
      <div class="stack" style="gap:10px"><div class="field"><label>Current password</label><input class="input" type="password" name="current" autocomplete="current-password"></div><div class="field"><label>New password</label><input class="input" type="password" name="next" autocomplete="new-password" placeholder="8+ characters, letters and a number"></div></div>
      <div class="row" style="justify-content:flex-end;margin-top:16px"><button type="button" class="btn btn-sm" data-v="cancel">Close</button><button type="button" class="btn btn-primary btn-sm" data-v="save">Change password</button></div></form>`);
    if (!res) return;
    await api('/api/auth/password', { method: 'POST', body: res.form });
    toast('Password changed', 'ink');
  };
}

async function route() {
  const token = ++state.token;
  state.cleanups.splice(0).forEach((f) => { try { f(); } catch { /* ignore */ } });
  const [, prefix, page] = (location.hash.match(/^#\/(\w)\/([\w-]+)/) || []);
  if (!state.session) await loadSession();
  const view = $('#view');
  const ctx = { session: state.session, status: state.status, go, alive: () => token === state.token, onLeave: (f) => state.cleanups.push(f), refreshRail: () => rail(page), reloadSession: loadSession };
  document.body.dataset.view = state.session ? 'app' : 'home';
  if (!state.session) { $('#rail').hidden = true; view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); return login.render(view, ctx); }
  const role = state.session.user.role;
  const want = PREFIX[role];
  const pages = NAV[role].map(([id]) => id);
  if (prefix !== want || !pages.includes(page)) return go(`#/${want}/${pages[0]}`);
  await rail(page);
  view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
  window.scrollTo(0, 0);
  try { await VIEWS[role][page](view, ctx); }
  catch (e) { if (ctx.alive()) { console.error(e); view.innerHTML = `<div class="empty"><h2 class="h2">Something went wrong</h2><p class="muted">${esc(e.message)}</p></div>`; } }
}

window.addEventListener('hashchange', route);
window.addEventListener('skyline:session', async () => { await loadSession(); route(); });
route().catch((e) => toast(esc(e.message), 'orange'));
