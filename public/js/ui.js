// Small DOM helpers shared by every view.
import { SKILL_MAP } from './data.js';
import { modelLabel } from './ai.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const skillName = (id) => SKILL_MAP[id]?.name || id;
export const shortName = (id) => (SKILL_MAP[id]?.name || id).replace(/\s*\(.*\)/, '').replace('Data Structures & Algorithms', 'DSA').replace('Linear Algebra & Calculus', 'Maths').replace('Statistics & Probability', 'Statistics').replace('Communication & Storytelling', 'Communication').replace('Security Fundamentals', 'Security').replace('Computer Networking', 'Networking');

// tiny markdown: **bold**, `code`, "- " bullets, paragraphs
export function md(text) {
  const lines = esc(text).split(/\n/);
  let out = '', list = false;
  for (const raw of lines) {
    const l = raw.trim();
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>');
    if (/^[-•*]\s+/.test(l)) {
      if (!list) { out += '<ul>'; list = true; }
      out += `<li>${inline(l.replace(/^[-•*]\s+/, ''))}</li>`;
    } else {
      if (list) { out += '</ul>'; list = false; }
      if (l) out += `<p>${inline(l)}</p>`;
    }
  }
  if (list) out += '</ul>';
  return out;
}

export function toast(msg, kind = '', ms = 3200) {
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = msg;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
}

export function sourceBadge(source) {
  return source === 'ai'
    ? `<span class="badge ai" title="Generated live by ${esc(modelLabel())}">${esc(modelLabel())}</span>`
    : `<span class="badge local" title="Computed by Skyline's explainable local engine">Local engine</span>`;
}

export function thinking(title, sub) {
  return `<div class="thinking">
    <div class="cubes"><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
    <h3 class="h3">${title}</h3><p>${sub}</p></div>`;
}

export function ring(pct, size = 116, stroke = 12, color = 'var(--orange)') {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--paper)" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--ink)" stroke-width="${stroke + 3}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" stroke-linecap="round" opacity=".9"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke - 3}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" stroke-linecap="round" style="transition:stroke-dashoffset 1s"/></svg>
    <div class="ring-val" style="font-size:${Math.round(size * 0.3)}px"><span>${pct}<small>%</small></span></div></div>`;
}

export function lvlBar(have, need) {
  return `<div class="lvl-bar">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= Math.round(have) ? 'have' : ''} ${i <= need ? 'need' : ''}"></i>`).join('')}</div>`;
}

// 3D tilt for [data-tilt] cards
export function tilt(root) {
  $$('[data-tilt]', root).forEach((el) => {
    if (el._tilt) return;
    el._tilt = true;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--ry', `${x * 7}deg`);
      el.style.setProperty('--rx', `${-y * 7}deg`);
    });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); });
  });
}

export function sparkline(points, w = 600, h = 180) {
  if (!points.length) return '';
  const pts = points.length === 1 ? [points[0], points[0]] : points;
  const max = 100, min = 0;
  const xy = pts.map((p, i) => [(i / (pts.length - 1)) * w, h - ((p - min) / (max - min)) * (h - 16) - 8]);
  const line = xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${w},${h} L0,${h} Z`;
  const last = xy[xy.length - 1];
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    ${[25, 50, 75].map((g) => `<line x1="0" x2="${w}" y1="${h - (g / 100) * (h - 16) - 8}" y2="${h - (g / 100) * (h - 16) - 8}" stroke="rgba(23,22,20,.12)" stroke-dasharray="4 5"/>`).join('')}
    <path d="${area}" fill="rgba(255,90,31,.14)"/>
    <path d="${line}" fill="none" stroke="#171614" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
    <circle cx="${last[0]}" cy="${last[1]}" r="6" fill="#ff5a1f" stroke="#171614" stroke-width="2"/></svg>`;
}

export const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// Running inside a claude.ai artifact viewer?
export const inViewer = () => !!window.claude?.use;

/** In-page confirmation (native confirm() is unavailable inside artifact viewers). */
export function confirmBox(message, { ok = 'Continue', cancel = 'Cancel', danger = false } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal card" role="dialog" aria-modal="true" aria-labelledby="mTitle">
      <p class="h3" id="mTitle" style="font-size:26px">${message}</p>
      <div class="row" style="justify-content:flex-end;margin-top:22px"><button class="btn btn-sm" type="button" data-v="0">${cancel}</button><button class="btn btn-sm ${danger ? 'btn-ink' : 'btn-primary'}" type="button" data-v="1">${ok}</button></div></div>`;
    document.body.appendChild(wrap);
    const done = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    document.addEventListener('keydown', onKey);
    wrap.addEventListener('click', (e) => { if (e.target === wrap) done(false); const b = e.target.closest('[data-v]'); if (b) done(b.dataset.v === '1'); });
    wrap.querySelector('[data-v="1"]').focus();
  });
}

/** Save a generated file: claude.ai "downloads" capability when framed, a normal download otherwise. */
export async function saveFile(filename, data, mime = 'application/octet-stream') {
  try {
    const dl = inViewer() ? await window.claude.use('downloads') : null;
    if (dl) { await dl.save({ filename, data }); toast(`Saved <b>${esc(filename)}</b>`, 'ink'); return true; }
  } catch (e) {
    if (e?.code === 'declined') return false;
    if (e?.code === 'rejected_extension') { toast('This file type cannot be saved here.', 'orange'); return false; }
  }
  try {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`Downloaded <b>${esc(filename)}</b>`, 'ink');
    return true;
  } catch { toast('Download is not available in this view.', 'orange'); return false; }
}

export async function copyText(text, label = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(label, 'ink'); }
  catch { toast('Copy blocked here — select the text and copy it manually.', 'orange'); }
}
