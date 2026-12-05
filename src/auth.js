// Signed-cookie sessions. The tenant (college) and role come ONLY from the server-signed session, never from
// request parameters — so a user of one college can never address another college's data.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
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
const sign = (v) => createHmac('sha256', SECRET).update(v).digest('base64url');

export function issue(res, user) {
  const payload = Buffer.from(JSON.stringify({ u: user.id, t: user.tenant_id, r: user.role, iat: Date.now() })).toString('base64url');
  res.setHeader('Set-Cookie', `${COOKIE}=${payload}.${sign(payload)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 12}`);
}
export const clear = (res) => res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);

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

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) throw new HttpError(401, 'Sign in first');
  if (!roles.includes(req.user.role)) throw new HttpError(403, 'Not allowed for your role');
  if (req.user.role === 'recruiter' && !req.user.approved) throw new HttpError(403, 'Your recruiter access is waiting for T&P officer approval');
  next();
};
