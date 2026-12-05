// Skyline Campus SPA shell: session, role-based navigation, hash router.
import { $, esc, api, initials, toast } from './ui.js';
import * as login from './views/login.js';
import * as student from './views/student.js';
import * as officer from './views/officer.js';
import * as recruiter from './views/recruiter.js';

const NAV = {
  student: [['profile', 'My skill graph'], ['proveit', 'Prove-it check'], ['mock', 'Mock drive'], ['learning', 'Learning path'], ['drives', 'Drives & eligibility'], ['resume', 'One-click resume'], ['privacy', 'Privacy & consent']],
  officer: [['dashboard', 'Cohort dashboard'], ['agents', 'AI agents'], ['approvals', 'Approvals'], ['drives', 'Drives & rules'], ['students', 'Students'], ['mock', 'Mock drive setup'], ['outreach', 'Outreach (n8n)'], ['trust', 'Fairness & audit']],
  recruiter: [['search', 'Verified talent search']],
};
const VIEWS = { student, officer, recruiter };
const PREFIX = { student: 's', officer: 'o', recruiter: 'r' };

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
  let pending = 0;
  if (s.user.role === 'officer') pending = (await api('/api/officer/approvals?status=pending', { quiet: true }).catch(() => [])).length;
  const st = state.status || {};
  r.innerHTML = `
    <a class="brand" href="#/" aria-label="Skyline Campus">
      <svg class="brand-mark" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#171614"/><rect x="6" y="16" width="5" height="10" fill="#EFE9DE"/><rect x="13.5" y="8" width="5" height="18" fill="#FF5A1F"/><rect x="21" y="12" width="5" height="14" fill="#3048E8"/></svg>
      <span class="brand-name">Sky<em>line</em> <small class="mono" style="font-size:11px;letter-spacing:.1em">CAMPUS</small></span>
    </a>
    <div class="tenant"><span>TENANT · ${esc(s.tenant.code)}</span><b>${esc(s.tenant.name)}</b><span>${esc(s.tenant.city)} · data isolated</span></div>
    <ul class="nav">${NAV[s.user.role].map(([id, label], i) => `<li><a href="#/${PREFIX[s.user.role]}/${id}" class="${active === id ? 'active' : ''}"><span class="num">${String(i + 1).padStart(2, '0')}</span><span class="lbl">${label}</span>${id === 'approvals' && pending ? `<span class="count">${pending}</span>` : '<span></span>'}</a></li>`).join('')}</ul>
    <div class="rail-foot">
      <div class="ctx" style="flex-direction:column;align-items:stretch">
        <span class="pill ${st.graph?.connected ? 'on' : ''}" title="Skill knowledge graph"><i></i>Graph: ${st.graph?.engine === 'neo4j' ? `Neo4j${st.graph.nodes ? ` · ${st.graph.nodes} nodes` : ''}` : 'SQL fallback'}</span>
        <span class="pill ${st.ai ? 'on' : ''}" title="Agent reasoning"><i></i>AI: ${st.ai ? esc(st.model) : 'Local engine'}</span>
        <span class="pill ${st.automation?.provider === 'n8n' ? 'on' : ''}" title="Outbound automation"><i></i>Automation: ${st.automation?.provider === 'n8n' ? 'n8n' : 'Local log'}</span>
      </div>
      <div class="who"><span class="avatar ${s.user.role}">${esc(initials(s.user.name))}</span><div><b style="font-size:13.5px">${esc(s.user.name)}</b><div class="mono small muted">${esc(s.user.role === 'student' ? `${s.user.branch} · student` : s.user.role === 'officer' ? 'T&P officer' : s.user.org)}</div></div></div>
      <button class="link-btn" id="logout">Switch user</button>
    </div>`;
  $('#logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); state.session = null; go('#/'); };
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
