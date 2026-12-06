import { esc, api, ring } from '../ui.js';
import * as officer from './officer.js';

/* Department head: the officer views, scoped to one branch by the server */
const D = { base: '/api/dept', dept: true };
export const dept = {
  dashboard: (root, ctx) => officer.dashboard(root, ctx, D),
  students: (root, ctx) => officer.students(root, ctx, D),
  reports: (root, ctx) => officer.reports(root, ctx, D),
};

/* University admin: aggregates across colleges, never student-level data */
export const university = {
  async overview(root, ctx) {
    const u = await api('/api/university/overview');
    if (!ctx.alive()) return;
    const t = u.totals;
    root.innerHTML = `<header class="page-head"><div><p class="eyebrow">University · ${esc(u.university.city)}</p><h1 class="h2">${esc(u.university.name)} — <em>placement health.</em></h1><p class="lede">${esc(u.note)} Each college stays a separate tenant; this view is built from aggregates only.</p></div></header>
      <div class="kpi-grid">${[['Colleges', t.colleges], ['Final-year students', t.students], ['Avg placement rate', `${t.placementRate}%`], ['Avg verified coverage', `${t.verifiedCoverage}%`], ['Upcoming drives', t.upcomingDrives], ['Open fairness flags', t.fairnessFlags]].map(([l, v]) => `<div class="card kpi-tile"><div class="lbl">${l}</div><div class="v">${v}</div></div>`).join('')}</div>
      <div class="uni-grid" style="margin-top:22px">${u.colleges.map((c) => `<section class="card">
        <div class="card-title"><div><p class="eyebrow" style="margin:0">${esc(c.code)} · ${esc(c.city)}</p><h3 class="h3" style="font-size:21px">${esc(c.name)}</h3></div>${ring(c.placementRate, 76, 8)}</div>
        <table class="compare-table">
          <tr><th>Final-year students</th><td><b>${c.students}</b></td></tr>
          <tr><th>Placement rate (last batch)</th><td><b>${c.placementRate}%</b> · median ${c.medianCtc ?? '—'} LPA</td></tr>
          <tr><th>Verified skill coverage</th><td><b>${c.verifiedCoverage}%</b></td></tr>
          <tr><th>Mock drives</th><td>${c.mockAttempts} taken · avg ${c.mockAvg ?? '—'}%</td></tr>
          <tr><th>Upcoming drives</th><td>${c.upcomingDrives}</td></tr>
          <tr><th>Students with mentors</th><td>${c.mentoring}</td></tr>
          <tr><th>Pending T&P decisions</th><td>${c.pendingApprovals}</td></tr>
          <tr><th>Fairness flags</th><td>${c.fairnessFlags ? `<span class="badge red">${c.fairnessFlags} to review</span>` : '<span class="badge ok">none</span>'}</td></tr>
          <tr><th>Audit chain</th><td>${c.auditIntact ? `<span class="badge ok">intact · ${c.auditEntries} entries</span>` : '<span class="badge red">broken</span>'}</td></tr>
        </table></section>`).join('')}</div>`;
  },
};
