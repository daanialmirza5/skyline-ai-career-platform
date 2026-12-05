// Skill knowledge graph on Neo4j:
//   (:Student {tenant})-[:SUBMITTED]->(:Evidence)-[:PROVES]->(:Skill)<-[:REQUIRES {level, weight}]-(:Role)
//   (:Student)-[:HAS_SKILL {state, level, confidence, rank}]->(:Skill)
// Every Cypher query is parameterised by tenant. If NEO4J_URI is not set (or unreachable) the same queries
// run on the relational store, so the platform never depends on the graph being up.
import neo4j from 'neo4j-driver';
import { all, get, J } from './db.js';
import { bus } from './events.js';
import { STATE_RANK } from './skills.js';
import { ROLES, SKILLS, SKILL_MAP } from '../public/js/data.js';

let driver = null;
export const status = { engine: 'sql', connected: false, uri: null, error: null, nodes: null, synced: null };

export async function init() {
  const uri = process.env.NEO4J_URI;
  if (!uri) return status;
  try {
    driver = neo4j.driver(uri, neo4j.auth.basic(process.env.NEO4J_USER || 'neo4j', process.env.NEO4J_PASSWORD || 'neo4j'), { disableLosslessIntegers: true, connectionTimeout: 5000 });
    await driver.verifyConnectivity();
    Object.assign(status, { engine: 'neo4j', connected: true, uri, error: null });
    await cypher('CREATE CONSTRAINT student_id IF NOT EXISTS FOR (s:Student) REQUIRE s.id IS UNIQUE');
    await cypher('CREATE CONSTRAINT skill_id IF NOT EXISTS FOR (k:Skill) REQUIRE k.id IS UNIQUE');
    await cypher('CREATE CONSTRAINT role_id IF NOT EXISTS FOR (r:Role) REQUIRE r.id IS UNIQUE');
    await cypher('CREATE CONSTRAINT evidence_id IF NOT EXISTS FOR (e:Evidence) REQUIRE e.id IS UNIQUE');
    await cypher('CREATE INDEX student_tenant IF NOT EXISTS FOR (s:Student) ON (s.tenant)');
    bus.on('student.changed', ({ tenantId, userId }) => { syncStudents(tenantId, [userId]).catch((e) => console.warn('[graph] sync failed', e.message)); });
  } catch (e) {
    Object.assign(status, { engine: 'sql', connected: false, uri, error: e.message });
    driver = null;
    console.warn('[graph] Neo4j unavailable, using SQL graph fallback:', e.message);
  }
  return status;
}

async function cypher(q, params = {}) {
  const s = driver.session();
  try { return (await s.run(q, params)).records.map((r) => r.toObject()); } finally { await s.close(); }
}

/** Full sync of taxonomy + all students of every tenant (idempotent MERGEs, batched with UNWIND). */
export async function syncAll() {
  if (!driver) return status;
  await cypher('UNWIND $skills AS k MERGE (s:Skill {id: k.id}) SET s.name = k.name, s.category = k.cat', { skills: SKILLS.map(({ id, name, cat }) => ({ id, name, cat })) });
  await cypher(`UNWIND $roles AS r MERGE (ro:Role {id: r.id}) SET ro.name = r.name
    WITH ro, r UNWIND r.reqs AS q MATCH (k:Skill {id: q.skill}) MERGE (ro)-[x:REQUIRES]->(k) SET x.level = q.level, x.weight = q.w`,
  { roles: ROLES.map((r) => ({ id: r.id, name: r.name, reqs: r.reqs })) });
  for (const t of all('SELECT id FROM tenants')) {
    const ids = all("SELECT id FROM users WHERE tenant_id = ? AND role = 'student'", t.id).map((u) => u.id);
    for (let i = 0; i < ids.length; i += 200) await syncStudents(t.id, ids.slice(i, i + 200));
  }
  const c = await cypher('MATCH (n) RETURN count(n) AS nodes');
  status.nodes = c[0]?.nodes; status.synced = new Date().toISOString();
  return status;
}

export async function syncStudents(tenantId, userIds) {
  if (!driver || !userIds.length) return;
  const students = userIds.map((id) => get("SELECT id, tenant_id, name, branch, cgpa, consent FROM users WHERE id = ? AND tenant_id = ?", id, tenantId)).filter(Boolean)
    .map((u) => ({ id: u.id, tenant: u.tenant_id, name: u.name, branch: u.branch, cgpa: u.cgpa, visible: J(u.consent, {}).recruiterVisible !== false }));
  const ph = userIds.map(() => '?').join(',');
  const skills = all(`SELECT * FROM skill_state WHERE tenant_id = ? AND user_id IN (${ph})`, tenantId, ...userIds)
    .map((s) => ({ user: s.user_id, skill: s.skill_id, state: s.state, level: s.level, confidence: s.confidence, rank: STATE_RANK[s.state] || 0, verifiedAt: s.verified_at }));
  const evs = all(`SELECT id, user_id, skill_id, kind, source, observed_at FROM evidence WHERE tenant_id = ? AND user_id IN (${ph}) AND kind != 'claim'`, tenantId, ...userIds)
    .map((e) => ({ id: e.id, user: e.user_id, skill: e.skill_id, kind: e.kind, source: e.source, at: e.observed_at }));
  await cypher(`UNWIND $students AS st MERGE (s:Student {id: st.id}) SET s.tenant = st.tenant, s.name = st.name, s.branch = st.branch, s.cgpa = st.cgpa, s.visible = st.visible
    WITH s OPTIONAL MATCH (s)-[h:HAS_SKILL]->() DELETE h`, { students });
  await cypher(`UNWIND $students AS st MATCH (s:Student {id: st.id}) OPTIONAL MATCH (s)-[:SUBMITTED]->(e:Evidence) DETACH DELETE e`, { students });
  await cypher(`UNWIND $skills AS x MATCH (s:Student {id: x.user}) MATCH (k:Skill {id: x.skill})
    MERGE (s)-[h:HAS_SKILL]->(k) SET h.state = x.state, h.level = x.level, h.confidence = x.confidence, h.rank = x.rank, h.verifiedAt = x.verifiedAt`, { skills });
  await cypher(`UNWIND $evs AS x MATCH (s:Student {id: x.user}) MATCH (k:Skill {id: x.skill})
    MERGE (e:Evidence {id: x.id}) SET e.kind = x.kind, e.source = x.source, e.at = x.at, e.tenant = s.tenant
    MERGE (s)-[:SUBMITTED]->(e) MERGE (e)-[:PROVES]->(k)`, { evs });
}

/** Recruiter search: students with ≥ minState in the requested skills, with reason codes (evidence). */
export async function searchTalent(tenantId, skillIds, { minState = 'verified', limit = 25 } = {}) {
  const minRank = STATE_RANK[minState] || 4;
  if (driver) {
    const rows = await cypher(`MATCH (s:Student {tenant: $t, visible: true})-[h:HAS_SKILL]->(k:Skill)
      WHERE k.id IN $skills AND h.rank >= $minRank AND h.state <> 'expired'
      WITH s, collect({skill: k.id, state: h.state, level: h.level, confidence: h.confidence}) AS matched
      OPTIONAL MATCH (s)-[:SUBMITTED]->(e:Evidence)-[:PROVES]->(k2:Skill)
      WHERE k2.id IN $skills AND e.kind IN ['proveit','mentor','assessment','leetcode','repo','certificate']
      WITH s, matched, collect(DISTINCT {skill: k2.id, kind: e.kind, source: e.source, at: e.at}) AS proofs
      RETURN s.id AS id, s.name AS name, s.branch AS branch, s.cgpa AS cgpa, matched, proofs[0..10] AS proofs
      ORDER BY size(matched) DESC, reduce(x = 0.0, m IN matched | x + m.level) DESC LIMIT toInteger($limit)`,
    { t: tenantId, skills: skillIds, minRank, limit });
    return { engine: 'neo4j', rows };
  }
  const ph = skillIds.map(() => '?').join(',');
  const st = all(`SELECT ss.*, u.name, u.branch, u.cgpa, u.consent FROM skill_state ss JOIN users u ON u.id = ss.user_id AND u.tenant_id = ss.tenant_id
    WHERE ss.tenant_id = ? AND ss.skill_id IN (${ph}) AND u.role = 'student'`, tenantId, ...skillIds)
    .filter((r) => (STATE_RANK[r.state] || 0) >= minRank && r.state !== 'expired' && J(r.consent, {}).recruiterVisible !== false);
  const by = {};
  st.forEach((r) => { (by[r.user_id] ||= { id: r.user_id, name: r.name, branch: r.branch, cgpa: r.cgpa, matched: [] }).matched.push({ skill: r.skill_id, state: r.state, level: r.level, confidence: r.confidence }); });
  const rows = Object.values(by).sort((a, b) => b.matched.length - a.matched.length || b.matched.reduce((s, m) => s + m.level, 0) - a.matched.reduce((s, m) => s + m.level, 0)).slice(0, limit);
  rows.forEach((r) => {
    r.proofs = all(`SELECT skill_id AS skill, kind, source, observed_at AS at FROM evidence WHERE tenant_id = ? AND user_id = ? AND skill_id IN (${ph}) AND kind IN ('proveit','mentor','assessment','leetcode','repo','certificate') ORDER BY observed_at DESC LIMIT 10`, tenantId, r.id, ...skillIds);
  });
  return { engine: 'sql', rows };
}

/** Graph insight: which skills, if trained, unlock the most role requirements for the cohort. */
export async function skillLeverage(tenantId) {
  if (driver) {
    const rows = await cypher(`MATCH (r:Role)-[q:REQUIRES]->(k:Skill)
      OPTIONAL MATCH (s:Student {tenant: $t})-[h:HAS_SKILL]->(k) WHERE h.state = 'verified'
      WITH k, count(DISTINCT r) AS roles, sum(q.weight) AS weight, count(DISTINCT s) AS verified
      MATCH (c:Student {tenant: $t}) WITH k, roles, weight, verified, count(c) AS cohort
      RETURN k.id AS skill, k.name AS name, roles, weight, verified, cohort, round(100.0 * verified / cohort, 1) AS coverage
      ORDER BY roles * (1 - toFloat(verified) / cohort) DESC LIMIT 10`, { t: tenantId });
    return { engine: 'neo4j', rows };
  }
  const cohort = get("SELECT COUNT(*) AS n FROM users WHERE tenant_id = ? AND role = 'student'", tenantId).n || 1;
  const ver = Object.fromEntries(all("SELECT skill_id, COUNT(*) AS n FROM skill_state WHERE tenant_id = ? AND state = 'verified' GROUP BY skill_id", tenantId).map((r) => [r.skill_id, r.n]));
  const agg = {};
  ROLES.forEach((r) => r.reqs.forEach((q) => { const a = (agg[q.skill] ||= { skill: q.skill, name: SKILL_MAP[q.skill]?.name, roles: 0, weight: 0 }); a.roles++; a.weight += q.w; }));
  const rows = Object.values(agg).map((a) => ({ ...a, verified: ver[a.skill] || 0, cohort, coverage: Math.round(((ver[a.skill] || 0) / cohort) * 1000) / 10 }))
    .sort((a, b) => b.roles * (1 - b.verified / cohort) - a.roles * (1 - a.verified / cohort)).slice(0, 10);
  return { engine: 'sql', rows };
}

/** One student's evidence graph (nodes + edges) for visualisation. */
export async function studentGraph(tenantId, userId) {
  const u = get('SELECT id, name FROM users WHERE id = ? AND tenant_id = ?', userId, tenantId);
  if (!u) return { nodes: [], edges: [] };
  const ss = all('SELECT * FROM skill_state WHERE tenant_id = ? AND user_id = ?', tenantId, userId);
  const evs = all("SELECT id, skill_id, kind, source FROM evidence WHERE tenant_id = ? AND user_id = ? AND kind != 'claim'", tenantId, userId);
  const nodes = [{ id: u.id, label: u.name, type: 'student' }, ...ss.map((s) => ({ id: `k:${s.skill_id}`, label: SKILL_MAP[s.skill_id]?.name || s.skill_id, type: 'skill', state: s.state })), ...evs.map((e) => ({ id: e.id, label: e.source, type: 'evidence', kind: e.kind }))];
  const edges = [...ss.map((s) => ({ from: u.id, to: `k:${s.skill_id}`, type: 'HAS_SKILL', state: s.state })), ...evs.map((e) => ({ from: e.id, to: `k:${e.skill_id}`, type: 'PROVES' }))];
  return { engine: driver ? 'neo4j' : 'sql', nodes, edges };
}

export async function close() { await driver?.close(); }
