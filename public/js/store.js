// Persistent app state (per browser). Wrapped in try/catch so private windows still work.
import { currentLevels, analyzeGap } from './engine.js';

const KEY = 'skyline.v1';
const fresh = () => ({
  profile: null,      // { name, degree, year, interests[], skills{id:lvl}, goal, hours, weeks }
  matches: null,      // engine career matches
  careerAI: null,     // { data, source }
  target: null,       // role id
  assessment: null,   // { results, date, source }
  baseLevels: null,   // levels the current roadmap starts from
  gapAI: null,
  roadmap: null,      // { phases[], summary, capstone, source, createdAt, weeks, hours, startedAt }
  projectsAI: null,
  built: {},          // projectKey -> { title, skills }
  history: [],        // [{ t, v }] readiness over time
  activity: {},       // 'YYYY-MM-DD' -> count
  xp: 0,
  archivedDone: 0,
  interview: { sessions: [] },
  chat: [],
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...JSON.parse(raw) };
  } catch { /* storage unavailable */ }
  return fresh();
}

export const state = load();

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

export function resetAll() {
  const f = fresh();
  Object.keys(state).forEach((k) => delete state[k]);
  Object.assign(state, f);
  save();
}

// clear everything downstream of a step when an upstream choice changes
export function resetFrom(step) {
  const order = ['profile', 'target', 'assessment', 'roadmap'];
  const i = order.indexOf(step);
  if (i <= 0) { state.matches = null; state.careerAI = null; }
  if (i <= 1) { state.assessment = null; state.baseLevels = null; state.gapAI = null; state.opps = null; }
  if (i <= 2) { state.roadmap = null; state.projectsAI = null; }
}

export const today = () => new Date().toISOString().slice(0, 10);

export function logActivity(n = 1) {
  const d = today();
  state.activity[d] = (state.activity[d] || 0) + n;
}

export function readiness() {
  if (!state.target) return null;
  return analyzeGap(state.target, currentLevels(state)).readiness;
}

export function recordReadiness() {
  const v = readiness();
  if (v == null) return;
  const last = state.history[state.history.length - 1];
  if (!last || last.v !== v || last.target !== state.target) state.history.push({ t: Date.now(), v, target: state.target });
  if (state.history.length > 200) state.history.shift();
}

export function streak() {
  let s = 0;
  const d = new Date();
  for (;;) {
    const k = d.toISOString().slice(0, 10);
    if (state.activity[k]) { s++; d.setDate(d.getDate() - 1); } else break;
  }
  return s;
}
