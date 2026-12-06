// Portable verifiable credentials for VERIFIED skills, aligned with Open Badges 3.0 / W3C VC Data Model 2.0.
// Signed with Ed25519 using the eddsa-jcs-2022 Data Integrity cryptosuite:
//   hashData = SHA-256(JCS(proofConfig)) || SHA-256(JCS(credential));  proofValue = "z" + base58btc(Ed25519(hashData))
// Each college (tenant) has its own key pair; the public key is published at /issuers/:tenantId.
import { createHash, generateKeyPairSync, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { get, all, run, insert, J, S } from './db.js';
import { uid, now, bad, notFound } from './util.js';
import { profile } from './skills.js';
import { SKILL_MAP } from '../public/js/data.js';

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function base58btc(bytes) {
  let n = BigInt('0x' + (Buffer.from(bytes).toString('hex') || '0'));
  let out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b === 0) out = '1' + out; else break; }
  return out;
}
export function base58decode(str) {
  let n = 0n;
  for (const c of str) { const i = B58.indexOf(c); if (i < 0) throw new Error('bad base58'); n = n * 58n + BigInt(i); }
  let hex = n.toString(16); if (hex.length % 2) hex = '0' + hex;
  const lead = str.match(/^1*/)[0].length;
  return Buffer.concat([Buffer.alloc(lead), Buffer.from(n === 0n ? '' : hex, 'hex')]);
}
/** JSON Canonicalization Scheme (RFC 8785) for the JSON shapes we produce. */
export function jcs(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(jcs).join(',')}]`;
  return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${jcs(v[k])}`).join(',')}}`;
}
const sha256 = (s) => createHash('sha256').update(s).digest();
// RENDER_EXTERNAL_URL is set automatically on Render, so issuer IDs use the live https URL there.
const publicBase = () => process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3100';

function tenantKeys(tenantId) {
  const t = get('SELECT id, name, config FROM tenants WHERE id = ?', tenantId);
  if (!t) throw notFound('College not found');
  const cfg = J(t.config, {});
  if (!cfg.signingKey) {
    const { privateKey } = generateKeyPairSync('ed25519');
    cfg.signingKey = privateKey.export({ format: 'pem', type: 'pkcs8' });
    run('UPDATE tenants SET config = ? WHERE id = ?', S(cfg), tenantId);
  }
  const priv = createPrivateKey(cfg.signingKey);
  const pub = createPublicKey(priv);
  const raw = Buffer.from(pub.export({ format: 'jwk' }).x, 'base64url');
  return { tenant: t, priv, pub, publicKeyMultibase: 'z' + base58btc(Buffer.concat([Buffer.from([0xed, 0x01]), raw])) };
}

export function issuerProfile(tenantId) {
  const k = tenantKeys(tenantId);
  const id = `${publicBase()}/issuers/${tenantId}`;
  return {
    '@context': ['https://www.w3.org/ns/credentials/v2', 'https://w3id.org/security/multikey/v1'],
    id, type: ['Profile'], name: k.tenant.name,
    verificationMethod: [{ id: `${id}#key-1`, type: 'Multikey', controller: id, publicKeyMultibase: k.publicKeyMultibase }],
    assertionMethod: [`${id}#key-1`],
  };
}

export function issue(tenantId, userId, skillId) {
  const skill = profile(tenantId, userId).find((s) => s.skill === skillId);
  if (!skill) throw notFound('Skill not found');
  if (skill.state !== 'verified') throw bad('Only VERIFIED skills can be issued as credentials. Verify it first with Prove-it or a skill check.');
  const user = get('SELECT id, name, email FROM users WHERE id = ? AND tenant_id = ?', userId, tenantId);
  const k = tenantKeys(tenantId);
  const issuerId = `${publicBase()}/issuers/${tenantId}`;
  const credId = `urn:uuid:${crypto.randomUUID()}`;
  const subjectHash = 'sha256$' + createHash('sha256').update(`${user.email}|${tenantId}`).digest('hex');
  const credential = {
    '@context': ['https://www.w3.org/ns/credentials/v2', 'https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json'],
    id: credId, type: ['VerifiableCredential', 'OpenBadgeCredential'],
    issuer: { id: issuerId, type: ['Profile'], name: k.tenant.name },
    validFrom: skill.verified_at || now(), validUntil: skill.expires_at || undefined,
    name: `Verified skill: ${skill.name}`,
    credentialSubject: {
      type: ['AchievementSubject'],
      identifier: [{ type: 'IdentityObject', identityHash: subjectHash, identityType: 'emailAddress', hashed: true }],
      name: user.name,
      achievement: {
        id: `${issuerId}/achievements/${skillId}`, type: ['Achievement'], achievementType: 'Competency',
        name: skill.name, description: `${skill.name} verified with evidence on Skyline Campus (level ${Number(skill.level).toFixed(1)}/5).`,
        criteria: { narrative: skill.reason },
      },
    },
    evidence: skill.evidence.filter((e) => e.kind !== 'claim').slice(0, 6).map((e) => ({ type: ['Evidence'], name: e.kindLabel, description: e.source || '', ...(e.url ? { id: e.url } : {}) })),
  };
  const proofConfig = { '@context': credential['@context'], type: 'DataIntegrityProof', cryptosuite: 'eddsa-jcs-2022', created: now(), verificationMethod: `${issuerId}#key-1`, proofPurpose: 'assertionMethod' };
  const hashData = Buffer.concat([sha256(jcs(proofConfig)), sha256(jcs(credential))]);
  const proofValue = 'z' + base58btc(sign(null, hashData, k.priv));
  const { '@context': _ctx, ...proofRest } = proofConfig;
  const signed = { ...credential, proof: { ...proofRest, proofValue } };
  insert('credentials', { id: uid('vc_'), tenant_id: tenantId, user_id: userId, skill_id: skillId, credential: S(signed), issued_at: now() });
  return signed;
}

/** Verify any credential issued by any Skyline Campus tenant (public, no login). */
export function verifyCredential(cred) {
  try {
    if (!cred?.proof || cred.proof.cryptosuite !== 'eddsa-jcs-2022') return { valid: false, reason: 'Missing or unsupported proof' };
    const m = String(cred.proof.verificationMethod || '').match(/\/issuers\/([^/#]+)#key-1$/);
    if (!m) return { valid: false, reason: 'Unknown issuer' };
    const k = tenantKeys(m[1]);
    const { proof, ...unsecured } = cred;
    const { proofValue, ...cfg } = proof;
    const proofConfig = { '@context': unsecured['@context'], ...cfg };
    const hashData = Buffer.concat([sha256(jcs(proofConfig)), sha256(jcs(unsecured))]);
    const ok = verify(null, hashData, k.pub, base58decode(String(proofValue).slice(1)));
    const expired = cred.validUntil && new Date(cred.validUntil) < new Date();
    const revoked = !!get('SELECT revoked FROM credentials WHERE tenant_id = ? AND credential LIKE ? AND revoked = 1', m[1], `%${cred.id}%`);
    return { valid: ok && !expired && !revoked, signature: ok ? 'valid' : 'invalid', expired: !!expired, revoked, issuer: k.tenant.name, skill: cred.credentialSubject?.achievement?.name, subject: cred.credentialSubject?.name };
  } catch (e) { return { valid: false, reason: e.message }; }
}

export const listFor = (tenantId, userId) =>
  all('SELECT id, skill_id, issued_at, revoked FROM credentials WHERE tenant_id = ? AND user_id = ? ORDER BY issued_at DESC', tenantId, userId)
    .map((c) => ({ ...c, skillName: SKILL_MAP[c.skill_id]?.name }));
export const getCredential = (tenantId, userId, id) => {
  const c = get('SELECT credential FROM credentials WHERE id = ? AND tenant_id = ? AND user_id = ?', id, tenantId, userId);
  return c ? J(c.credential) : null;
};
