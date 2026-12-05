// Fairness monitor: adverse-impact ratios using the four-fifths (80%) rule across gender, category and
// branch. Groups smaller than MIN_N are reported but not flagged (too few to judge). Flags go to a human.
import { round } from './util.js';

export const MIN_N = 5;
export const DIMENSIONS = { gender: 'Gender', category: 'Category', branch: 'Branch' };

/** applicants: [{ gender, category, branch, selected: boolean }] */
export function impactRatios(applicants, dims = Object.keys(DIMENSIONS)) {
  const out = {};
  for (const dim of dims) {
    const groups = {};
    applicants.forEach((a) => { const g = (groups[a[dim] || 'Unknown'] ||= { group: a[dim] || 'Unknown', n: 0, selected: 0 }); g.n++; if (a.selected) g.selected++; });
    const rows = Object.values(groups).map((g) => ({ ...g, rate: g.n ? g.selected / g.n : 0 }));
    const eligible = rows.filter((r) => r.n >= MIN_N);
    const best = Math.max(0, ...eligible.map((r) => r.rate));
    out[dim] = rows.map((r) => {
      const ratio = best ? r.rate / best : 1;
      return { ...r, rate: round(r.rate, 3), ratio: round(ratio, 3), flagged: r.n >= MIN_N && best > 0 && ratio < 0.8, small: r.n < MIN_N };
    }).sort((a, b) => b.n - a.n);
  }
  const flags = Object.entries(out).flatMap(([dim, rows]) => rows.filter((r) => r.flagged).map((r) => ({ dim, dimLabel: DIMENSIONS[dim], group: r.group, ratio: r.ratio, n: r.n })));
  return { byDimension: out, flags, ok: flags.length === 0 };
}
