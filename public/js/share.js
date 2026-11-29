// Draws a 1200×630 "Skyline card" (isometric towers + stats) to share on LinkedIn.
import { ROLE_MAP } from './data.js';
import { shortName } from './ui.js';

export function drawShareCard({ name, roleId, readiness, rows, tasksDone, streak }) {
  const W = 1200, H = 630;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const C = { paper: '#efe9de', card: '#f8f4ec', ink: '#171614', ink2: '#4a463f', orange: '#ff5a1f', cobalt: '#3048e8', sand: '#e0d4bd', sandD: '#cdbd9f' };

  g.fillStyle = C.paper; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(23,22,20,0.09)';
  for (let x = 11; x < W; x += 22) for (let y = 11; y < H; y += 22) g.fillRect(x, y, 1.4, 1.4);

  // text block
  g.fillStyle = C.ink;
  g.font = '600 18px "Geist Mono", monospace';
  g.fillText('SKYLINE · CAREER READINESS', 64, 82);
  g.font = '64px "Instrument Serif", Georgia, serif';
  g.fillText(`${name} is`, 64, 170);
  g.fillStyle = C.orange;
  g.font = 'italic 150px "Instrument Serif", Georgia, serif';
  g.fillText(`${readiness}%`, 58, 300);
  g.fillStyle = C.ink;
  g.font = '44px "Instrument Serif", Georgia, serif';
  wrap(g, `ready to be a ${ROLE_MAP[roleId].name}`, 64, 360, 470, 50);

  // stat pills
  const stats = [[`${tasksDone}`, 'tasks done'], [`${rows.filter((r) => r.have >= r.need).length}/${rows.length}`, 'skills met'], [`${streak}`, 'day streak']];
  stats.forEach(([v, l], i) => {
    const x = 64 + i * 160, y = 470;
    g.fillStyle = C.ink; roundRect(g, x + 5, y + 5, 145, 86, 16); g.fill();
    g.fillStyle = C.card; roundRect(g, x, y, 145, 86, 16); g.fill();
    g.strokeStyle = C.ink; g.lineWidth = 2; roundRect(g, x, y, 145, 86, 16); g.stroke();
    g.fillStyle = C.ink; g.font = '40px "Instrument Serif", Georgia, serif'; g.fillText(v, x + 16, y + 46);
    g.fillStyle = C.ink2; g.font = '500 14px "Geist Mono", monospace'; g.fillText(l.toUpperCase(), x + 16, y + 72);
  });

  // isometric skyline
  const n = rows.length, cols = Math.ceil(Math.sqrt(n));
  const tile = 62, ox = 860, oy = 300, unit = 34;
  const iso = (gx, gy, z = 0) => [ox + (gx - gy) * tile * 0.87, oy + (gx + gy) * tile * 0.5 - z];
  // plinth
  const span = cols;
  const p0 = iso(-0.6, -0.6), p1 = iso(span - 0.4, -0.6), p2 = iso(span - 0.4, span - 0.4), p3 = iso(-0.6, span - 0.4);
  poly(g, [[p0[0], p0[1]], [p1[0], p1[1]], [p2[0], p2[1]], [p3[0], p3[1]]], C.sand, C.ink);
  poly(g, [[p3[0], p3[1]], [p2[0], p2[1]], [p2[0], p2[1] + 18], [p3[0], p3[1] + 18]], C.sandD, C.ink);
  poly(g, [[p2[0], p2[1]], [p1[0], p1[1]], [p1[0], p1[1] + 18], [p2[0], p2[1] + 18]], '#d6c8ad', C.ink);

  const order = rows.map((r, i) => ({ ...r, gx: i % cols, gy: Math.floor(i / cols) })).sort((a, b) => a.gx + a.gy - (b.gx + b.gy));
  order.forEach((r) => {
    const s = 0.36;
    const box = (h, top, left, right, stroke, dash) => {
      const a = iso(r.gx - s, r.gy - s, h), b = iso(r.gx + s, r.gy - s, h), cc = iso(r.gx + s, r.gy + s, h), d = iso(r.gx - s, r.gy + s, h);
      const b0 = iso(r.gx + s, r.gy - s), c0 = iso(r.gx + s, r.gy + s), d0 = iso(r.gx - s, r.gy + s);
      g.setLineDash(dash || []);
      poly(g, [d, cc, c0, d0], left, stroke);
      poly(g, [cc, b, b0, c0], right, stroke);
      poly(g, [a, b, cc, d], top, stroke);
      g.setLineDash([]);
    };
    const met = r.have >= r.need;
    const hv = Math.max(4, r.have * unit);
    box(hv, met ? '#3a3732' : '#5a6df0', met ? C.ink : C.cobalt, met ? '#24221e' : '#2437b8', C.ink);
    if (!met) box(r.need * unit, 'rgba(255,90,31,0.10)', 'rgba(255,90,31,0.08)', 'rgba(255,90,31,0.12)', C.orange, [6, 5]);
    const lp = iso(r.gx, r.gy, Math.max(hv, r.need * unit) + 16);
    const label = shortName(r.skill);
    g.font = '600 12px "Geist Mono", monospace';
    const tw = g.measureText(label).width + 14;
    g.fillStyle = met ? C.ink : C.card; roundRect(g, lp[0] - tw / 2, lp[1] - 18, tw, 22, 6); g.fill();
    g.strokeStyle = C.ink; g.lineWidth = 1.5; roundRect(g, lp[0] - tw / 2, lp[1] - 18, tw, 22, 6); g.stroke();
    g.fillStyle = met ? C.paper : C.ink; g.textAlign = 'center'; g.fillText(label, lp[0], lp[1] - 3); g.textAlign = 'left';
  });

  g.fillStyle = C.ink2; g.font = '500 14px "Geist Mono", monospace';
  g.fillText('solid = my level   ·   dashed orange = what the role needs', 640, 600);
  return c;
}

function poly(g, pts, fill, stroke) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 1.6; g.stroke();
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function wrap(g, text, x, y, max, lh) {
  let line = '';
  text.split(' ').forEach((w) => {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) { g.fillText(line, x, y); line = w; y += lh; } else line = t;
  });
  g.fillText(line, x, y);
}
