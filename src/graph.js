// Skill knowledge graph on Neo4j:
//   (:Student {tenant})-[:HAS_SKILL {state, level, confidence, rank, proofs}]->(:Skill)<-[:REQUIRES {level, weight}]-(:Role)
// Every Cypher query is parameterised by tenant and runs with a transaction timeout. If Neo4j is not configured,
// unreachable or slow, the same queries run on the relational store — the platform never depends on the graph.
import neo4j from 'neo4j-driver';
import { all, get, J } from './db.js';
import { bus } from './events.js';
import { STATE_RANK, KIND_LABEL } from './skills.js';
import { ROLES, SKILLS, SKILL_MAP } from '../public/js/data.js';

let driver = null;
let keepAlive = null;
export const status = { engine: 'sql', connected: false, uri: null, error: null, nodes: null, synced: null, degraded: false };
const TX_TIMEOUT = Number(process.env.NEO4J_TX_TIMEOUT_MS || 15000);

export async function init() {
  const uri = process.env.NEO4J_URI;
  if (!uri) return status;
  try {
    driver = neo4j.driver(uri, neo4j.auth.basic(process.env.NEO4J_USER || 'neo4j', process.env.NEO4J_PASSWORD || 'neo4j'), {
      disableLosslessIntegers: true, connectionTimeout: 10000, connectionAcquisitionTimeout: 20000, maxTransactionRetryTime: 5000, maxConnectionPoolSize: 2,
    });
    await driver.verifyConnectivity();
    Object.assign(status, { engine: 'neo4j', connected: true, uri, error: null });
    // Keep a warm pooled connection so requests rarely pay the cost of opening a new Bolt connection.
    clearInterval(keepAlive);
    keepAlive = setInterval(() => { if (driver) cypher('RETURN 1', {}, { write: false }).catch((e) => degrade(e)); }, 15000);
    keepAlive.unref?.();
    await cypher('CREATE CONSTRAINT student_id IF NOT EXISTS FOR (s:Student) REQUIRE s.id IS UNIQUE');
    await cypher('CREATE CONSTRAINT skill_id IF NOT EXISTS FOR (k:Skill) REQUIRE k.id IS UNIQUE');
    await cypher('CREATE CONSTRAINT role_id IF NOT EXISTS FOR (r:Role) REQUIRE r.id IS UNIQUE');
    await cypher('CREATE INDEX student_tenant IF NOT EXISTS FOR (s:Student) ON (s.tenant)');
    if (!bus.listenerCount('student.changed')) bus.on('student.changed', ({ tenantId, userId }) => scheduleSync(tenantId, userId));
  } catch (e) {
    await driver?.close().catch(() => {});
    Object.assign(status, { engine: 'sql', connected: false, uri, error: e.message });
    driver = null;
    console.warn('[graph] Neo4j unavailable, using SQL graph fallback:', e.message);
  }
  return status;
}

let reconnecting = false;
function degrade(e) {
  status.degraded = true; status.error = e.message;
  console.warn('[graph] Neo4j query failed, served from SQL fallback:', e.message.split('\n')[0]);
  // Connection-level failure: drop the pool now (requests go straight to SQL) and reconnect in the background.
  if (driver && /acquisition|Failed to connect|Connection lost|connection lost|ServiceUnavailable|SessionExpired|didn't respond/i.test(e.message)) {
    const old = driver;
    driver = null;
    Object.assign(status, { engine: 'sql', connected: false });
    old.close().catch(() => {});
    if (!reconnecting) {
      reconnecting = true;
      setTimeout(() => { reconnecting = false; start({ onReady: (s) => console.log(`[graph] Neo4j reconnected · ${s.nodes} nodes`) }); }, 15000).unref?.();
    }
  }
}

// All graph work goes through one warm connection, serialised. On constrained hosts (e.g. Docker Desktop on Windows),
// opening extra Bolt connections can stall for seconds; a single reused connection keeps every query in milliseconds.
let chain = Promise.resolve();
function cypher(q, params = {}, { write = true } = {}) {
  const job = chain.then(async () => {
    if (!driver) throw new Error('Neo4j connection lost');
    const s = driver.session({ defaultAccessMode: write ? neo4j.session.WRITE : neo4j.session.READ });
    try { return (await s.run(q, params, { timeout: TX_TIMEOUT })).records.map((r) => r.toObject()); } finally { await s.close(); }
  });
  chain = job.catch(() => {});
  return job;
}

// Coalesce bursts of evidence changes into one batched sync per tenant.
const pendingSync = new Map();
let syncTimer = null;
function scheduleSync(tenantId, userId) {
  (pendingSync.get(tenantId) || pendingSync.set(tenantId, new Set()).get(tenantId)).add(userId);
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    const work = [...pendingSync.entries()];
    pendingSync.clear();
    work.forEach(([t, ids]) => syncStudents(t, [...ids]).catch((e) => degrade(e)));
  }, 400);
}

/** Full sync of taxonomy + all students (idempotent, batched with UNWIND). */
export async function syncAll() {
  if (!driver) return status;
  await cypher('UNWIND $skills AS k MERGE (s:Skill {id: k.id}) SET s.name = k.name, s.category = k.cat', { skills: SKILLS.map(({ id, name, cat }) => ({ id, name, cat })) });
  await cypher(`UNWIND $roles AS r MERGE (ro:Role {id: r.id}) SET ro.name = r.name
    WITH ro, r UNWIND r.reqs AS q MATCH (k:Skill {id: q.skill}) MERGE (ro)-[x:REQUIRES]->(k) SET x.level = q.level, x.weight = q.w`,
  { roles: ROLES.map((r) => ({ id: r.id, name: r.name, reqs: r.reqs })) });
  await cypher('MATCH (e:Evidence) DETACH DELETE e'); // legacy model cleanup
  for (const t of all('SELECT id FROM tenants')) {
    const ids = all("SELECT id FROM users WHERE tenant_id = ? AND role = 'student'", t.id).map((u) => u.id);
    for (let i = 0; i < ids.length; i += 50) await syncStudents(t.id, ids.slice(i, i + 50));
  }
  const c = await cypher('MATCH (n) RETURN count(n) AS nodes', {}, { write: false });
  const r = await cypher('MATCH ()-[x]->() RETURN count(x) AS rels', {}, { write: false });
  status.nodes = c[0]?.nodes; status.rels = r[0]?.rels; status.synced = new Date().toISOString(); status.degraded = false;
  return status;
}

export async function syncStudents(tenantId, userIds) {
  if (!driver || !userIds.length) return;
  const students = userIds.map((id) => get('SELECT id, tenant_id, name, branch, cgpa, consent FROM users WHERE id = ? AND tenant_id = ?', id, tenantId)).filter(Boolean)
    .map((u) => ({ id: u.id, tenant: u.tenant_id, name: u.name, branch: u.branch, cgpa: u.cgpa, visible: J(u.consent, {}).recruiterVisible !== false }));
  const ph = userIds.map(() => '?').join(',');
  const proofs = {};
  all(`SELECT user_id, skill_id, kind, source FROM evidence WHERE tenant_id = ? AND user_id IN (${ph}) AND kind IN ('proveit','mentor','assessment','leetcode','repo','certificate') ORDER BY observed_at DESC`, tenantId, ...userIds)
    .forEach((e) => { const k = `${e.user_id}|${e.skill_id}`; (proofs[k] ||= []).length < 4 && proofs[k].push(`${KIND_LABEL[e.kind] || e.kind}: ${e.source}`); });
  const skills = all(`SELECT * FROM skill_state WHERE tenant_id = ? AND user_id IN (${ph})`, tenantId, ...userIds)
    .map((s) => ({ user: s.user_id, skill: s.skill_id, state: s.state, level: s.level, confidence: s.confidence, rank: STATE_RANK[s.state] || 0, proofs: proofs[`${s.user_id}|${s.skill_id}`] || [] }));
  await cypher(`UNWIND $students AS st MERGE (s:Student {id: st.id})
    SET s.tenant = st.tenant, s.name = st.name, s.branch = st.branch, s.cgpa = st.cgpa, s.visible = st.visible
    WITH s OPTIONAL MATCH (s)-[h:HAS_SKILL]->() DELETE h`, { students });
  await cypher(`UNWIND $skills AS x MATCH (s:Student {id: x.user}) MATCH (k:Skill {id: x.skill})
    CREATE (s)-[:HAS_SKILL {state: x.state, level: x.level, confidence: x.confidence, rank: x.rank, proofs: x.proofs}]->(k)`, { skills });
}

/**
 * Hedged read: return Neo4j's answer if it arrives within the latency budget, otherwise answer at once from the SQL
 * implementation of the same query (Neo4j keeps running in the background). Users never wait on the graph.
 */
const READ_BUDGET = Number(process.env.NEO4J_READ_BUDGET_MS || 4000);
async function hedged(neoFn, sqlFn) {
  if (!driver) return { engine: 'sql', rows: sqlFn() };
  const neo = neoFn().then((rows) => ({ engine: 'neo4j', rows })).catch((e) => { degrade(e); return null; });
  const budget = new Promise((r) => setTimeout(() => r(null), READ_BUDGET).unref?.());
  return (await Promise.race([neo, budget])) || { engine: 'sql', rows: sqlFn(), note: 'Neo4j slower than the latency budget' };
}

/* ---------- SQL implementations (fallback + parity) ---------- */
function searchTalentSql(tenantId, skillIds, minRank, limit) {
  const ph = skillIds.map(() => '?').join(',');
  const st = all(`SELECT ss.*, u.name, u.branch, u.cgpa, u.consent FROM skill_state ss JOIN users u ON u.id = ss.user_id AND u.tenant_id = ss.tenant_id
    WHERE ss.tenant_id = ? AND ss.skill_id IN (${ph}) AND u.role = 'student'`, tenantId, ...skillIds)
    .filter((r) => (STATE_RANK[r.state] || 0) >= minRank && r.state !== 'expired' && J(r.consent, {}).recruiterVisible !== false);
  const by = {};
  st.forEach((r) => { (by[r.user_id] ||= { id: r.user_id, name: r.name, branch: r.branch, cgpa: r.cgpa, matched: [] }).matched.push({ skill: r.skill_id, state: r.state, level: r.level, confidence: r.confidence }); });
  const rows = Object.values(by).sort((a, b) => b.matched.length - a.matched.length || b.matched.reduce((s, m) => s + m.level, 0) - a.matched.reduce((s, m) => s + m.level, 0)).slice(0, limit);
  rows.forEach((r) => {
    r.proofs = all(`SELECT skill_id, kind, source FROM evidence WHERE tenant_id = ? AND user_id = ? AND skill_id IN (${ph}) AND kind IN ('proveit','mentor','assessment','leetcode','repo','certificate') ORDER BY observed_at DESC LIMIT 6`, tenantId, r.id, ...skillIds)
      .map((e) => ({ skill: e.skill_id, text: `${KIND_LABEL[e.kind]}: ${e.source}` }));
  });
  return rows;
}

/** Recruiter search: students with ≥ minState in the requested skills, with reason codes and proof. */
export async function searchTalent(tenantId, skillIds, { minState = 'verified', limit = 25 } = {}) {
  const minRank = STATE_RANK[minState] || 4;
  return hedged(async () => {
    const rows = await cypher(`MATCH (s:Student {tenant: $t, visible: true})-[h:HAS_SKILL]->(k:Skill)
      WHERE k.id IN $skills AND h.rank >= $minRank AND h.state <> 'expired'
      WITH s, collect({skill: k.id, state: h.state, level: h.level, confidence: h.confidence, proofs: h.proofs}) AS matched
      RETURN s.id AS id, s.name AS name, s.branch AS branch, s.cgpa AS cgpa, matched
      ORDER BY size(matched) DESC, reduce(x = 0.0, m IN matched | x + m.level) DESC LIMIT toInteger($limit)`,
    { t: tenantId, skills: skillIds, minRank, limit }, { write: false });
    rows.forEach((r) => { r.proofs = r.matched.flatMap((m) => (m.proofs || []).slice(0, 2).map((p) => ({ skill: m.skill, text: p }))); });
    return rows;
  }, () => searchTalentSql(tenantId, skillIds, minRank, limit));
}

/** Graph insight: which skills, if trained, unlock the most role requirements for the cohort. */
export async function skillLeverage(tenantId) {
  return hedged(() => cypher(`MATCH (c:Student {tenant: $t}) WITH count(c) AS cohort
      MATCH (r:Role)-[q:REQUIRES]->(k:Skill)
      WITH cohort, k, count(DISTINCT r) AS roles, sum(q.weight) AS weight
      OPTIONAL MATCH (s:Student {tenant: $t})-[h:HAS_SKILL {state: 'verified'}]->(k)
      WITH cohort, k, roles, weight, count(DISTINCT s) AS verified
      RETURN k.id AS skill, k.name AS name, roles, weight, verified, cohort, round(1000.0 * verified / cohort) / 10 AS coverage
      ORDER BY roles * (1 - toFloat(verified) / cohort) DESC LIMIT 10`, { t: tenantId }, { write: false }),
  () => skillLeverageSql(tenantId));
}

function skillLeverageSql(tenantId) {
  const cohort = get("SELECT COUNT(*) AS n FROM users WHERE tenant_id = ? AND role = 'student'", tenantId).n || 1;
  const ver = Object.fromEntries(all("SELECT skill_id, COUNT(*) AS n FROM skill_state WHERE tenant_id = ? AND state = 'verified' GROUP BY skill_id", tenantId).map((r) => [r.skill_id, r.n]));
  const agg = {};
  ROLES.forEach((r) => r.reqs.forEach((q) => { const a = (agg[q.skill] ||= { skill: q.skill, name: SKILL_MAP[q.skill]?.name, roles: 0, weight: 0 }); a.roles++; a.weight += q.w; }));
  const rows = Object.values(agg).map((a) => ({ ...a, verified: ver[a.skill] || 0, cohort, coverage: Math.round(((ver[a.skill] || 0) / cohort) * 1000) / 10 }))
    .sort((a, b) => b.roles * (1 - b.verified / cohort) - a.roles * (1 - a.verified / cohort)).slice(0, 10);
  return rows;
}

/** One student's evidence graph (nodes + edges) for visualisation. */
export async function studentGraph(tenantId, userId) {
  const u = get('SELECT id, name FROM users WHERE id = ? AND tenant_id = ?', userId, tenantId);
  if (!u) return { nodes: [], edges: [] };
  const ss = all('SELECT * FROM skill_state WHERE tenant_id = ? AND user_id = ?', tenantId, userId);
  const evs = all("SELECT id, skill_id, kind, source FROM evidence WHERE tenant_id = ? AND user_id = ? AND kind != 'claim'", tenantId, userId);
  const nodes = [{ id: u.id, label: u.name, type: 'student' }, ...ss.map((s) => ({ id: `k:${s.skill_id}`, label: SKILL_MAP[s.skill_id]?.name || s.skill_id, type: 'skill', state: s.state })), ...evs.map((e) => ({ id: e.id, label: e.source, type: 'evidence', kind: e.kind }))];
  const edges = [...ss.map((s) => ({ from: u.id, to: `k:${s.skill_id}`, type: 'HAS_SKILL', state: s.state })), ...evs.map((e) => ({ from: e.id, to: `k:${e.skill_id}`, type: 'PROVES' }))];
  return { engine: driver && !status.degraded ? 'neo4j' : 'sql', nodes, edges };
}

/** Connect with background retries; once Neo4j is reachable, run a full sync. Never blocks the app. */
export function start({ retryMs = 20000, maxTries = 30, onReady } = {}) {
  if (!process.env.NEO4J_URI) return;
  let tries = 0;
  const attempt = async () => {
    tries++;
    await init();
    if (status.connected) {
      try { await syncAll(); onReady?.(status); } catch (e) { degrade(e); }
    } else if (tries < maxTries) setTimeout(attempt, retryMs).unref?.();
  };
  attempt();
}

export async function close() { await driver?.close(); }
