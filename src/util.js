// Small shared helpers: deterministic RNG, hashing, ids, time.
import { createHash, randomBytes } from 'node:crypto';

export const sha256 = (s) => createHash('sha256').update(typeof s === 'string' ? s : JSON.stringify(s)).digest('hex');
export const uid = (p = '') => p + randomBytes(6).toString('hex');
export const now = () => new Date().toISOString();
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
export const DAY = 86400000;
export const daysAgo = (n) => new Date(Date.now() - n * DAY).toISOString();
export const daysBetween = (a, b = Date.now()) => (new Date(b) - new Date(a)) / DAY;

/** Stable 32-bit hash of a string (for seeding). */
export function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** mulberry32 PRNG — deterministic per seed, so every student gets their own reproducible paper. */
export function rng(seed) {
  let a = typeof seed === 'string' ? hash32(seed) : seed >>> 0;
  const next = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.shuffle = (arr) => { const a2 = [...arr]; for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; };
  next.normal = (mu = 0, sd = 1) => { const u = 1 - next(), v = next(); return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  next.chance = (p) => next() < p;
  return next;
}

export const sigmoid = (z) => 1 / (1 + Math.exp(-z));
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
export const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);

export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
export const bad = (msg, extra) => new HttpError(400, msg, extra);
export const notFound = (what = 'Not found') => new HttpError(404, what);
export const forbidden = (msg = 'Forbidden') => new HttpError(403, msg);
