// DOM + API helpers shared by every view.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);

export async function api(path, { method = 'GET', body, quiet = false } = {}) {
  const r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  let data = null;
  try { data = await r.json(); } catch { /* non-JSON */ }
  if (!r.ok) {
    const err = new Error(data?.error || `Request failed (${r.status})`);
    err.status = r.status; err.details = data?.details;
    if (!quiet) toast(esc(err.message), 'orange', 4200);
    throw err;
  }
  return data;
}

export function toast(msg, kind = '', ms = 3200) {
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = msg;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
}

export const STATE_LABEL = { claimed: 'Claimed', observed: 'Observed', evidence_linked: 'Evidence-linked', verified: 'Verified', expired: 'Expired', none: 'No evidence' };
export const stateChip = (s) => `<span class="state ${esc(s || 'none')}">${STATE_LABEL[s] || 'No evidence'}</span>`;
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : '—');
export const fmtTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const initials = (n) => String(n || '?').split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const sourceBadge = (src) => (src === 'claude' ? '<span class="badge ai">Claude</span>' : '<span class="badge local">Local engine</span>');

export function thinking(title, sub = '') {
  return `<div class="thinking"><div class="cubes"><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div></div><h3 class="h3">${title}</h3><p>${sub}</p></div>`;
}

let ringId = 0;
export function ring(pct, size = 116, stroke = 10) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, pct || 0)), id = `rg${++ringId}`;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#eef2f6" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${stroke}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v / 100)}" stroke-linecap="round" style="transition:stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)"/></svg>
    <div class="ring-val" style="font-size:${Math.round(size * 0.26)}px"><span>${Math.round(v)}<small>%</small></span></div></div>`;
}

/** Calm heat colour for a 0–100 "good" value (higher = better): rose → peach → mint → teal. */
export function heat(v, invert = false) {
  const x = Math.max(0, Math.min(100, invert ? 100 - v : v)) / 100;
  const stops = [[0, [255, 228, 230]], [0.35, [254, 243, 199]], [0.65, [209, 250, 229]], [1, [153, 246, 228]]];
  let i = 0; while (i < stops.length - 2 && x > stops[i + 1][0]) i++;
  const [a, ca] = stops[i], [b, cb] = stops[i + 1], t = (x - a) / (b - a);
  return `rgb(${ca.map((v0, k) => Math.round(v0 + (cb[k] - v0) * t)).join(',')})`;
}
export const heatText = (v, invert = false) => ((invert ? 100 - v : v) < 35 ? '#9f1239' : (invert ? 100 - v : v) < 65 ? '#92400e' : '#065f46');

/** Multi-series line chart (values 0–100). series: [{ name, points:[{x,y}], color }] */
export function lineChart(series, { w = 640, h = 220, yMax = 100, labels = [] } = {}) {
  const pad = { l: 34, r: 14, t: 12, b: 26 };
  const n = Math.max(...series.map((s) => s.points.length));
  const X = (i) => pad.l + (i / Math.max(1, n - 1)) * (w - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - v / yMax) * (h - pad.t - pad.b);
  const grid = [0, 25, 50, 75, 100].filter((g) => g <= yMax).map((g) => `<line x1="${pad.l}" x2="${w - pad.r}" y1="${Y(g)}" y2="${Y(g)}" stroke="#e6eaf0"/><text class="axis" x="${pad.l - 6}" y="${Y(g) + 3}" text-anchor="end">${g}</text>`).join('');
  const xl = labels.map((l, i) => (i % Math.ceil(labels.length / 6) === 0 || i === labels.length - 1 ? `<text class="axis" x="${X(i)}" y="${h - 6}" text-anchor="middle">${esc(l)}</text>` : '')).join('');
  const lines = series.map((s) => {
    const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
    const last = s.points.at(-1);
    return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.bold ? 3 : 2}" stroke-linecap="round" stroke-linejoin="round" ${s.dash ? 'stroke-dasharray="5 4"' : ''} opacity="${s.bold ? 1 : 0.75}"/>${last ? `<circle cx="${X(s.points.length - 1)}" cy="${Y(last.y)}" r="${s.bold ? 5 : 3.5}" fill="#fff" stroke="${s.color}" stroke-width="2.5"/>` : ''}`;
  }).join('');
  return `<div class="chart"><svg viewBox="0 0 ${w} ${h}">${grid}${xl}${lines}</svg></div>`;
}

export function modal(html, { wide = false } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal card" role="dialog" aria-modal="true" style="${wide ? 'max-width:720px' : ''}">${html}</div>`;
    document.body.appendChild(wrap);
    const done = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(null); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) return done(null);
      const b = e.target.closest('[data-v]');
      if (b) done(b.dataset.v === 'cancel' ? null : { value: b.dataset.v, form: Object.fromEntries(new FormData(wrap.querySelector('form') || document.createElement('form'))) });
    });
    wrap.querySelector('input,textarea,select,[data-v]')?.focus();
  });
}

export function drawer(html) {
  const wrap = document.createElement('div');
  wrap.className = 'drawer-wrap';
  wrap.innerHTML = `<aside class="drawer" role="dialog" aria-modal="true"><button class="icon-btn" data-close style="float:right" aria-label="Close">✕</button>${html}</aside>`;
  document.body.appendChild(wrap);
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  return { el: wrap.querySelector('.drawer'), close };
}

// Buttons currently showing a busy state. Restoring with `null` (e.g. e.currentTarget after an await) restores them all.
const busyButtons = new Set();
export function busy(btn, on, label) {
  if (on) {
    if (!btn) return;
    btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = label || 'Working…';
    busyButtons.add(btn);
    return;
  }
  const targets = btn ? [btn] : [...busyButtons];
  targets.forEach((b) => { b.disabled = false; if (b.dataset.label) b.innerHTML = b.dataset.label; busyButtons.delete(b); });
}

export function download(filename, text, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

/** Radial evidence graph: student → skills → evidence. */
export function evidenceGraph(g) {
  const W = 760, H = 360, cx = W / 2, cy = H / 2;
  const skills = g.nodes.filter((n) => n.type === 'skill');
  const evs = g.nodes.filter((n) => n.type === 'evidence');
  const pos = {};
  pos[g.nodes[0].id] = [cx, cy];
  skills.forEach((s, i) => { const a = (i / skills.length) * Math.PI * 2 - Math.PI / 2; pos[s.id] = [cx + Math.cos(a) * 150, cy + Math.sin(a) * 118]; });
  const bySkill = {};
  g.edges.filter((e) => e.type === 'PROVES').forEach((e) => (bySkill[e.to] ||= []).push(e.from));
  Object.entries(bySkill).forEach(([sk, list]) => {
    const [sx, sy] = pos[sk] || [cx, cy];
    const base = Math.atan2(sy - cy, sx - cx);
    list.forEach((id, k) => { const a = base + (k - (list.length - 1) / 2) * 0.22; pos[id] = [cx + Math.cos(a) * 290, cy + Math.sin(a) * 165]; });
  });
  const col = { verified: '#10b981', evidence_linked: '#6366f1', observed: '#f59e0b', claimed: '#cbd5e1', expired: '#fb7185' };
  const lines = g.edges.map((e) => { const a = pos[e.from], b = pos[e.to]; return a && b ? `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${e.type === 'HAS_SKILL' ? (col[e.state] || '#cbd5e1') : '#e2e8f0'}" stroke-width="${e.type === 'HAS_SKILL' ? 2 : 1.2}" stroke-linecap="round" opacity="${e.type === 'HAS_SKILL' ? 0.75 : 1}"/>` : ''; }).join('');
  const dots = [
    ...evs.map((n) => { const [x, y] = pos[n.id] || [0, 0]; return `<circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#94a3b8" stroke-width="1.5"><title>${esc(n.label)} (${esc(n.kind)})</title></circle>`; }),
    ...skills.map((n) => { const [x, y] = pos[n.id]; return `<g><circle cx="${x}" cy="${y}" r="15" fill="${col[n.state] || '#cbd5e1'}" opacity=".18"/><circle cx="${x}" cy="${y}" r="9" fill="${col[n.state] || '#cbd5e1'}"/><text x="${x}" y="${y + 28}" text-anchor="middle">${esc(n.label.replace(/\s*\(.*\)/, '').slice(0, 18))}</text></g>`; }),
    `<defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs><g><circle cx="${cx}" cy="${cy}" r="30" fill="url(#eg)" opacity=".18"/><circle cx="${cx}" cy="${cy}" r="22" fill="url(#eg)"/><text x="${cx}" y="${cy + 4}" text-anchor="middle" style="font-weight:800;fill:#fff">YOU</text></g>`,
  ].join('');
  return `<svg class="egraph" viewBox="0 0 ${W} ${H}">${lines}${dots}</svg>`;
}
