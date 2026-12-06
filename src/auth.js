// Signed-cookie sessions. The tenant (college) and role come ONLY from the server-signed session, never from
// request parameters — so a user of one college can never address another college's data.
import { createHmac, randomBytes, timingSafeEqual, scryptSync } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { get } from './db.js';
import { HttpError } from './util.js';

let SECRET = process.env.SESSION_SECRET;
if (!SECRET) {
  const f = 'data/.session-secret';
  if (existsSync(f)) SECRET = readFileSync(f, 'utf8').trim();
  else { mkdirSync('data', { recursive: true }); SECRET = randomBytes(32).toString('hex'); writeFileSync(f, SECRET); }
}
const COOKIE = 'sc_session';
// In production (served over HTTPS) the cookie is also marked Secure.
const FLAGS = `Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
const sign = (v) => createHmac('sha256', SECRET).update(v).digest('base64url');

export function issue(res, user) {
  const payload = Buffer.from(JSON.stringify({ u: user.id, t: user.tenant_id, r: user.role, iat: Date.now() })).toString('base64url');
  res.setHeader('Set-Cookie', `${COOKIE}=${payload}.${sign(payload)}; ${FLAGS}; Max-Age=${60 * 60 * 12}`);
}
export const clear = (res) => res.setHeader('Set-Cookie', `${COOKIE}=; ${FLAGS}; Max-Age=0`);

function read(req) {
  const raw = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!raw) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()); } catch { return null; }
}

/** Attach req.user (fresh from DB, tenant-checked) when a valid session exists. */
export function session(req, _res, next) {
  const s = read(req);
  if (s) {
    const u = get('SELECT * FROM users WHERE id = ? AND tenant_id = ?', s.u, s.t);
    if (u && u.role === s.r) req.user = u;
  }
  next();
}

/* ---------- passwords (scrypt, per-user salt, timing-safe compare) ---------- */
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = scryptSync(String(pw), salt, 32, SCRYPT);
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}
export function verifyPassword(pw, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, salt, key] = stored.split('$');
  const want = Buffer.from(key, 'base64url');
  const got = scryptSync(String(pw), Buffer.from(salt, 'base64url'), want.length, SCRYPT);
  return timingSafeEqual(got, want);
}
export function passwordProblem(pw) {
  pw = String(pw || '');
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use letters and at least one number.';
  return null;
}

/* ---------- rate limiting (fixed window, in-memory) ---------- */
const buckets = new Map();
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.reset) { buckets.set(key, { n: 1, reset: now + windowMs }); return { ok: true, remaining: limit - 1 }; }
  b.n++;
  return b.n > limit ? { ok: false, retryInSec: Math.ceil((b.reset - now) / 1000) } : { ok: true, remaining: limit - b.n };
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k); }, 60000).unref?.();

/** General API limiter: 600 requests / minute per user (or IP when signed out). */
export function apiLimiter(req, res, next) {
  const key = `api:${req.user?.id || req.ip}`;
  const r = rateLimit(key, 600, 60000);
  if (!r.ok) { res.setHeader('Retry-After', r.retryInSec); return res.status(429).json({ error: `Too many requests — try again in ${r.retryInSec}s` }); }
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) throw new HttpError(401, 'Sign in first');
  if (!roles.includes(req.user.role)) throw new HttpError(403, 'Not allowed for your role');
  if (req.user.role === 'recruiter' && !req.user.approved) throw new HttpError(403, 'Your recruiter access is waiting for T&P officer approval');
  next();
};
