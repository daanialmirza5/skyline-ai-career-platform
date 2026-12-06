// Relational store (SQLite via node:sqlite). Every tenant-owned table carries tenant_id and every
// query in the repositories filters on it — the college boundary is enforced in the data layer,
// not in the UI. In production the same schema runs on PostgreSQL with row-level security.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const FILE = process.env.DB_FILE || 'data/campus.db';

let db;
export function open(file = FILE) {
  if (db) return db;
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  migrate();
  return db;
}
export const conn = () => db || open();

function migrate() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, city TEXT, code TEXT, config TEXT DEFAULT '{}', created_at TEXT);

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), role TEXT NOT NULL,
    name TEXT NOT NULL, email TEXT, title TEXT,
    branch TEXT, year INTEGER, gender TEXT, category TEXT, cgpa REAL, backlogs INTEGER DEFAULT 0,
    target_role TEXT, github TEXT, leetcode TEXT, org TEXT, approved INTEGER DEFAULT 1,
    consent TEXT DEFAULT '{}', flags TEXT DEFAULT '{}', created_at TEXT);
  CREATE INDEX IF NOT EXISTS ix_users_tenant ON users(tenant_id, role);

  CREATE TABLE IF NOT EXISTS evidence (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_id TEXT NOT NULL, kind TEXT NOT NULL, source TEXT, ref TEXT, url TEXT,
    level REAL, score REAL, detail TEXT DEFAULT '{}', observed_at TEXT, created_at TEXT);
  CREATE INDEX IF NOT EXISTS ix_ev_user ON evidence(tenant_id, user_id, skill_id);

  CREATE TABLE IF NOT EXISTS skill_state (
    tenant_id TEXT NOT NULL, user_id TEXT NOT NULL, skill_id TEXT NOT NULL,
    state TEXT NOT NULL, level REAL, confidence REAL, evidence_count INTEGER, verified_at TEXT, expires_at TEXT, updated_at TEXT,
    PRIMARY KEY (tenant_id, user_id, skill_id));

  CREATE TABLE IF NOT EXISTS mock_attempts (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id TEXT, seed TEXT, stage TEXT, paper TEXT DEFAULT '{}', key TEXT DEFAULT '{}', answers TEXT DEFAULT '{}',
    report TEXT, total REAL, created_at TEXT, finished_at TEXT);
  CREATE INDEX IF NOT EXISTS ix_mock_user ON mock_attempts(tenant_id, user_id);

  CREATE TABLE IF NOT EXISTS learning_items (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_id TEXT, kind TEXT, title TEXT, detail TEXT DEFAULT '{}', status TEXT DEFAULT 'todo', source TEXT,
    created_at TEXT, done_at TEXT);

  CREATE TABLE IF NOT EXISTS rule_versions (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, ruleset TEXT NOT NULL, version INTEGER NOT NULL,
    rules TEXT NOT NULL, hash TEXT, created_by TEXT, created_at TEXT);

  CREATE TABLE IF NOT EXISTS companies (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT, sector TEXT, contact TEXT, email TEXT, status TEXT DEFAULT 'new', created_at TEXT);

  CREATE TABLE IF NOT EXISTS drives (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, company TEXT NOT NULL, role_id TEXT, title TEXT, ctc REAL,
    date TEXT, slot TEXT, venue TEXT, rounds TEXT, status TEXT, ruleset TEXT, rule_version_id TEXT,
    source TEXT, created_by TEXT, created_at TEXT);

  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, drive_id TEXT NOT NULL REFERENCES drives(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, status TEXT, match REAL, reasons TEXT DEFAULT '[]',
    created_at TEXT, updated_at TEXT, UNIQUE (drive_id, user_id));

  CREATE TABLE IF NOT EXISTS decisions (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, drive_id TEXT, user_id TEXT, eligible INTEGER, results TEXT,
    rule_version_id TEXT, inputs TEXT, inputs_hash TEXT, override TEXT, created_at TEXT);
  CREATE INDEX IF NOT EXISTS ix_dec ON decisions(tenant_id, drive_id, user_id);

  CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, kind TEXT, title TEXT, agent TEXT, payload TEXT,
    explanation TEXT, status TEXT DEFAULT 'pending', decided_by TEXT, decided_at TEXT, note TEXT, created_at TEXT);

  CREATE TABLE IF NOT EXISTS audit (
    tenant_id TEXT NOT NULL, seq INTEGER NOT NULL, ts TEXT, actor TEXT, actor_role TEXT, action TEXT,
    entity TEXT, data TEXT, prev_hash TEXT, hash TEXT, PRIMARY KEY (tenant_id, seq));

  CREATE TABLE IF NOT EXISTS access_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_id TEXT, student_id TEXT, actor TEXT, actor_role TEXT, purpose TEXT, ts TEXT);

  CREATE TABLE IF NOT EXISTS outbox (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, kind TEXT, to_email TEXT, to_name TEXT, subject TEXT, body TEXT,
    status TEXT DEFAULT 'queued', provider TEXT, attempts INTEGER DEFAULT 0, error TEXT, reply TEXT, ref TEXT,
    created_at TEXT, sent_at TEXT);

  CREATE TABLE IF NOT EXISTS jds (
    id TEXT PRIMARY KEY, tenant_id TEXT, company TEXT, title TEXT, role_id TEXT, skills TEXT, text TEXT, source TEXT, posted_at TEXT);

  CREATE TABLE IF NOT EXISTS alumni (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, batch INTEGER, branch TEXT, gender TEXT, category TEXT, cgpa REAL,
    backlogs INTEGER, readiness REAL, mock REAL, learning REAL, placed INTEGER, ctc REAL, company TEXT, higher_studies INTEGER);

  CREATE TABLE IF NOT EXISTS snapshots (
    tenant_id TEXT NOT NULL, week TEXT NOT NULL, skill_id TEXT NOT NULL, branch TEXT NOT NULL, coverage REAL, weak REAL,
    PRIMARY KEY (tenant_id, week, skill_id, branch));

  CREATE TABLE IF NOT EXISTS universities (id TEXT PRIMARY KEY, name TEXT, city TEXT, created_at TEXT);

  CREATE TABLE IF NOT EXISTS aptitude_custom (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, topic TEXT, q TEXT, options TEXT, answer INTEGER, explain TEXT,
    status TEXT DEFAULT 'active', created_by TEXT, created_at TEXT);

  CREATE TABLE IF NOT EXISTS coding_custom (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, title TEXT, level TEXT, pattern TEXT, statement TEXT, tests TEXT,
    status TEXT DEFAULT 'active', created_by TEXT, created_at TEXT);

  CREATE TABLE IF NOT EXISTS recruiter_feedback (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, recruiter_id TEXT, student_id TEXT, decision TEXT, note TEXT, created_at TEXT);

  CREATE TABLE IF NOT EXISTS credentials (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT, skill_id TEXT, credential TEXT, issued_at TEXT, revoked INTEGER DEFAULT 0);

  CREATE TABLE IF NOT EXISTS proveit (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, skill_id TEXT,
    repo TEXT, file TEXT, fn TEXT, snippet TEXT, task TEXT, questions TEXT, coherence TEXT, status TEXT, result TEXT,
    created_at TEXT, graded_at TEXT);

  CREATE TABLE IF NOT EXISTS interview_bank (
    id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, role_id TEXT, q TEXT, focus TEXT, key_points TEXT, status TEXT, source TEXT, created_at TEXT);
  `);
  // additive column migrations (idempotent)
  const addCol = (table, col, def) => { try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`); } catch { /* exists */ } };
  addCol('users', 'password_hash', 'TEXT');
  addCol('users', 'dept_branch', 'TEXT');
  addCol('users', 'university_id', 'TEXT');
  addCol('users', 'last_login', 'TEXT');
  addCol('tenants', 'university_id', 'TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS ux_users_email ON users(email) WHERE password_hash IS NOT NULL');
}

// ---------- tiny query helpers ----------
const norm = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));
export const all = (sql, ...p) => conn().prepare(sql).all(...norm(p));
export const get = (sql, ...p) => conn().prepare(sql).get(...norm(p));
export const run = (sql, ...p) => conn().prepare(sql).run(...norm(p));
let depth = 0;
export function tx(fn) {
  if (depth > 0) return fn(); // re-entrant: inner calls join the outer transaction
  const d = conn();
  d.exec('BEGIN');
  depth++;
  try { const r = fn(); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; } finally { depth--; }
}
export const J = (s, fallback = null) => { if (s == null) return fallback; try { return JSON.parse(s); } catch { return fallback; } };
export const S = (o) => JSON.stringify(o ?? null);

/** Insert a row from a plain object. */
export function insert(table, row) {
  const keys = Object.keys(row);
  run(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, ...keys.map((k) => row[k]));
  return row;
}
