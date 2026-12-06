// Parametric aptitude generators. A seeded RNG gives every student a DIFFERENT 30-question paper
// (different numbers and order) that is still reproducible for audit and re-grading.
import { rng } from './util.js';

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
const nCr = (n, r) => fact(n) / (fact(r) * fact(n - r));
const fmt = (x) => (Number.isInteger(x) ? String(x) : String(Math.round(x * 100) / 100));

function options(R, answer, deltas, unit = '') {
  const set = new Set([fmt(answer)]);
  for (const d of R.shuffle(deltas)) { if (set.size >= 4) break; const v = typeof d === 'function' ? d(answer) : answer + d; if (v > 0 || answer <= 0) set.add(fmt(v)); }
  let k = 2; while (set.size < 4) set.add(fmt(answer + k++ * (answer > 20 ? 5 : 1)));
  const opts = R.shuffle([...set]).map((o) => o + unit);
  return { options: opts, a: opts.indexOf(fmt(answer) + unit) };
}

export const GENERATORS = {
  percentage: (R) => { const p = R.pick([12, 15, 18, 25, 35, 40, 45, 60]); const y = R.pick([240, 360, 480, 560, 720, 840]); const ans = (p * y) / 100; return { q: `What is ${p}% of ${y}?`, ...options(R, ans, [10, -10, (x) => x * 1.1, (x) => x * 0.9, 6, -6]), explain: `${p}/100 × ${y} = ${fmt(ans)}` }; },
  successive: (R) => { const a = R.pick([10, 20, 25, 30]); const b = R.pick([10, 20, 25]); const net = ((1 + a / 100) * (1 - b / 100) - 1) * 100; const ans = Math.round(net * 100) / 100; return { q: `A price is increased by ${a}% and then decreased by ${b}%. What is the net change (%)? (negative = decrease)`, ...options(R, ans, [a - b - ans, 1, -1, 2, -2, 0.5]), explain: `(1 + ${a}/100)(1 − ${b}/100) − 1 = ${fmt(ans)}%` }; },
  profit: (R) => { const cp = R.pick([400, 500, 800, 1200, 1500]); const p = R.pick([10, 15, 20, 25, 30]); const sp = cp * (1 + p / 100); return { q: `An item bought for ₹${cp} is sold for ₹${sp}. What is the profit percentage?`, ...options(R, p, [5, -5, 2.5, 10, -2.5], '%'), explain: `(${sp} − ${cp}) / ${cp} × 100 = ${p}%` }; },
  simpleInterest: (R) => { const P = R.pick([2000, 5000, 8000, 12000]); const r = R.pick([5, 6, 8, 10, 12]); const t = R.pick([2, 3, 4, 5]); const si = (P * r * t) / 100; return { q: `Simple interest on ₹${P} at ${r}% per annum for ${t} years is:`, ...options(R, si, [(x) => x + P * r / 100, (x) => x - P * r / 100, 100, -100, 200]), explain: `SI = P × R × T / 100 = ${si}` }; },
  compound: (R) => { const P = R.pick([1000, 5000, 10000, 20000]); const r = R.pick([10, 20]); const ci = P * ((1 + r / 100) ** 2 - 1); return { q: `Compound interest on ₹${P} at ${r}% per annum for 2 years (compounded yearly) is:`, ...options(R, ci, [(x) => P * r * 2 / 100, (x) => x + P * 0.01, (x) => x - P * 0.01, (x) => x * 1.1]), explain: `CI = P[(1 + r/100)² − 1] = ${fmt(ci)}` }; },
  work: (R) => { const [a, b] = R.pick([[10, 15], [12, 24], [20, 30], [6, 12], [18, 36], [15, 30], [12, 36], [20, 20], [8, 24]]); const t = (a * b) / (a + b); return { q: `A can finish a job in ${a} days and B in ${b} days. Working together, how many days will they take?`, ...options(R, t, [1, -1, 2, (x) => (a + b) / 2, 3]), explain: `1/${a} + 1/${b} = 1/${fmt(t)} → ${fmt(t)} days` }; },
  train: (R) => { const s = R.pick([36, 54, 72, 90, 108]); const ms = (s * 5) / 18; const t = R.pick([8, 10, 12, 15, 18]); const L = ms * t; return { q: `A train running at ${s} km/h crosses a pole in ${t} seconds. What is the length of the train (m)?`, ...options(R, L, [(x) => s * t, 20, -20, 50, -50]), explain: `${s} km/h = ${fmt(ms)} m/s; ${fmt(ms)} × ${t} = ${fmt(L)} m` }; },
  ratio: (R) => { const a = R.int(2, 5); const b = R.int(3, 7); if (a === b) return GENERATORS.ratio(R); const k = R.pick([100, 150, 200, 250]); const total = (a + b) * k; return { q: `₹${total} is divided between P and Q in the ratio ${a}:${b}. What is Q's share?`, ...options(R, b * k, [(x) => a * k, k, -k, (x) => total / 2]), explain: `${b}/(${a}+${b}) × ${total} = ${b * k}` }; },
  average: (R) => { const n = R.pick([4, 5, 6, 8]); const m = R.pick([20, 25, 30, 40, 45]); const x = m + n + 1; const ans = (n * m + x) / (n + 1); return { q: `The average of ${n} numbers is ${m}. If ${x} is added, what is the new average?`, ...options(R, ans, [1, -1, 2, (v) => (m + x) / 2]), explain: `(${n}×${m} + ${x}) / ${n + 1} = ${fmt(ans)}` }; },
  ages: (R) => { const b = R.int(8, 16); const k = R.pick([2, 3]); const a = b * k; return { q: `A father is ${k} times as old as his son. The sum of their ages is ${a + b}. How old is the son?`, ...options(R, b, [2, -2, 4, (x) => a]), explain: `${k}x + x = ${a + b} → x = ${b}` }; },
  series: (R) => { const kind = R.pick(['ap', 'gp', 'sq']); let seq, ans, why; if (kind === 'ap') { const s = R.int(3, 12), d = R.int(3, 9); seq = [0, 1, 2, 3, 4].map((i) => s + i * d); ans = s + 5 * d; why = `+${d} each time`; } else if (kind === 'gp') { const s = R.int(2, 4), r = R.pick([2, 3]); seq = [0, 1, 2, 3, 4].map((i) => s * r ** i); ans = s * r ** 5; why = `×${r} each time`; } else { const s = R.int(2, 6); seq = [0, 1, 2, 3, 4].map((i) => (s + i) ** 2); ans = (s + 5) ** 2; why = 'consecutive squares'; } return { q: `Find the next number: ${seq.join(', ')}, ?`, ...options(R, ans, [1, -1, (x) => x + seq[1] - seq[0], 2, -3]), explain: why }; },
  probability: (R) => { const s = R.int(4, 10); const fav = 6 - Math.abs(7 - s); const g = gcd(fav, 36); const ans = `${fav / g}/${36 / g}`; const frac = ([n, d]) => { const gg = gcd(n, d); return `${n / gg}/${d / gg}`; }; const pool = [[fav + 1, 36], [fav, 30], [Math.max(1, fav - 1), 36], [1, 6], [fav + 2, 36], [fav, 18], [1, 12], [5, 36]].map(frac); const set = [ans]; for (const w of pool) { if (set.length >= 4) break; if (!set.includes(w)) set.push(w); } const opts = R.shuffle(set); return { q: `Two fair dice are rolled. What is the probability that the sum is ${s}?`, options: opts, a: opts.indexOf(ans), explain: `${fav} favourable outcomes out of 36 = ${ans}` }; },
  combinatorics: (R) => { const n = R.int(6, 9); const r = R.pick([2, 3]); const ans = nCr(n, r); return { q: `In how many ways can a committee of ${r} be chosen from ${n} people?`, ...options(R, ans, [(x) => x * fact(r), (x) => n * r, 5, -5]), explain: `C(${n},${r}) = ${ans}` }; },
  clock: (R) => { const h = R.int(1, 11); const m = R.pick([10, 20, 30, 40, 50]); let ang = Math.abs(30 * h - 5.5 * m); if (ang > 180) ang = 360 - ang; return { q: `What is the angle between the hour and minute hands at ${h}:${String(m).padStart(2, '0')}?`, ...options(R, ang, [5, -5, 10, (x) => Math.abs(30 * h - 6 * m) % 180, 15], '°'), explain: `|30×${h} − 5.5×${m}| = ${fmt(ang)}°` }; },
  boats: (R) => { const b = R.pick([8, 10, 12, 15]); const s = R.pick([2, 3, 4]); return { q: `A boat goes ${b + s} km/h downstream and ${b - s} km/h upstream. What is its speed in still water (km/h)?`, ...options(R, b, [s, -s, 1, (x) => b + s]), explain: `(down + up)/2 = ${b}` }; },
};
export const TOPIC_LABEL = {
  percentage: 'Percentages', successive: 'Successive change', profit: 'Profit & loss', simpleInterest: 'Simple interest', compound: 'Compound interest',
  work: 'Time & work', train: 'Speed, time & distance', ratio: 'Ratio & proportion', average: 'Averages', ages: 'Problems on ages',
  series: 'Number series', probability: 'Probability', combinatorics: 'Permutation & combination', clock: 'Clocks', boats: 'Boats & streams',
};

/** 30 questions: every topic twice, shuffled; unique per seed. Returns { questions (no answers), key }. */
export function aptitudePaper(seed, { n = 30, disabled = [], custom = [] } = {}) {
  const R = rng(`apt:${seed}`);
  let topics = Object.keys(GENERATORS).filter((t) => !disabled.includes(t));
  if (topics.length < 5) topics = Object.keys(GENERATORS); // never let a paper collapse to a handful of topics
  const own = R.shuffle(custom).slice(0, Math.min(6, custom.length));
  const generated = n - own.length;
  const plan = [];
  while (plan.length < generated) plan.push(...R.shuffle(topics));
  const gen = plan.slice(0, generated).map((t) => ({ topic: t, ...GENERATORS[t](R) }));
  const mine = own.map((c) => ({ topic: c.topic || 'custom', q: c.q, options: c.options, a: c.answer, explain: c.explain || 'Officer-provided question' }));
  const qs = R.shuffle([...gen, ...mine]).map((x, i) => ({ id: `a${i + 1}`, ...x }));
  return {
    questions: qs.map(({ id, topic, q, options: o }) => ({ id, topic, topicLabel: TOPIC_LABEL[topic] || 'College question bank', q, options: o })),
    key: Object.fromEntries(qs.map((x) => [x.id, { a: x.a, topic: x.topic, explain: x.explain }])),
  };
}
