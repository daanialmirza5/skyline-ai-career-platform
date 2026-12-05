// "Prove-it" integrity check — verification WITHOUT unreliable AI-code detection.
// 1) pull a real source file from the student's own repo, 2) ask for a small live modification of one function,
// 3) ask walkthrough questions about that code, 4) check commit-history coherence. Pass → "verified" evidence.
import { get, run, insert, J, S } from './db.js';
import { uid, now, rng, bad, notFound, round, clamp, daysBetween } from './util.js';
import { gh } from './evidence.js';
import { addEvidence, recompute, evidenceFor } from './skills.js';
import { structured, withFallback, obj, str, num, arr, int } from './ai.js';
import * as audit from './audit.js';

const EXT = { python: ['.py', '.ipynb'], js: ['.js', '.jsx', '.mjs'], typescript: ['.ts', '.tsx'], java: ['.java'], cpp: ['.cpp', '.cc', '.c', '.h', '.hpp'], html_css: ['.js', '.html'], react: ['.jsx', '.tsx', '.js'], node: ['.js', '.ts', '.mjs'], apis: ['.py', '.js', '.ts', '.java'], sql: ['.sql', '.py', '.js'], ml: ['.py'], dl: ['.py'], pandas: ['.py'], llm: ['.py', '.ts', '.js'] };
const ANY_CODE = ['.py', '.js', '.ts', '.jsx', '.tsx', '.java', '.cpp', '.c', '.go', '.rb', '.kt', '.dart', '.mjs'];
const SKIP = /(node_modules|dist|build|vendor|\.min\.|test|spec|migrations|__init__|setup\.py|config|\.d\.ts)/i;
const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'else', 'new', 'with', 'elif', 'print', 'super', 'main']);

/** Pure: find named functions in source code. */
export function findFunctions(code) {
  const out = [];
  const lines = code.split('\n');
  const patterns = [/^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_]\w*)\s*\(/, /^\s*(?:export\s+)?(?:const|let)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>/, /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/, /^\s*(?:public|private|protected|static|\s)*[\w<>\[\],]+\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*\{?\s*$/];
  lines.forEach((l, i) => {
    for (const re of patterns) {
      const m = l.match(re);
      if (m && !KEYWORDS.has(m[1]) && m[1].length > 2) { out.push({ name: m[1], line: i }); break; }
    }
  });
  return out.map((f, idx) => {
    const end = Math.min(lines.length, (out[idx + 1]?.line ?? lines.length), f.line + 40);
    return { ...f, body: lines.slice(f.line, end).join('\n').trimEnd(), length: end - f.line };
  }).filter((f) => f.length >= 4);
}

/** Pure: commit-history coherence signals. */
export function coherence(commits, repoCreated) {
  const dates = commits.map((c) => new Date(c.commit?.author?.date || c.date)).filter((d) => !isNaN(d)).sort((a, b) => a - b);
  const days = new Set(dates.map((d) => d.toISOString().slice(0, 10))).size;
  const span = dates.length > 1 ? Math.round(daysBetween(dates[0], dates[dates.length - 1])) : 0;
  const signals = [];
  let score = 0;
  if (dates.length >= 8) { score += 0.4; signals.push(`${dates.length} commits by the student`); } else signals.push(`Only ${dates.length} commit(s)`);
  if (days >= 4) { score += 0.35; signals.push(`work spread over ${days} different days`); } else signals.push(`commits on only ${days} day(s)`);
  if (span >= 7) { score += 0.25; signals.push(`developed over ${span} days`); }
  const dump = dates.length <= 2;
  return { score: round(score), commits: dates.length, activeDays: days, spanDays: span, singleDump: dump, signals, first: dates[0]?.toISOString(), last: dates.at(-1)?.toISOString() };
}

export async function createChallenge(tenantId, user, skillId) {
  const repoEvs = evidenceFor(tenantId, user.id, skillId).filter((e) => e.kind === 'repo' && e.ref && !e.ref.endsWith('/*'));
  if (!repoEvs.length) throw bad('No GitHub repository is linked to this skill yet. Connect GitHub on your profile first.');
  if (!user.github) throw bad('Connect your GitHub account first.');
  const R = rng(`${user.id}:${skillId}:${Date.now()}`);
  const exts = EXT[skillId] || ANY_CODE;
  let chosen = null;
  for (const ev of R.shuffle(repoEvs).slice(0, 3)) {
    const repo = await gh(`/repos/${ev.ref}`);
    const tree = await gh(`/repos/${ev.ref}/git/trees/${repo.default_branch}?recursive=1`);
    const files = (tree.tree || []).filter((f) => f.type === 'blob' && f.size < 60000 && f.size > 300 && !SKIP.test(f.path) && (exts.some((x) => f.path.endsWith(x)) || ANY_CODE.some((x) => f.path.endsWith(x))));
    for (const f of R.shuffle(files).slice(0, 4)) {
      const blob = await gh(`/repos/${ev.ref}/contents/${encodeURIComponent(f.path).replace(/%2F/g, '/')}?ref=${repo.default_branch}`);
      const code = Buffer.from(blob.content || '', 'base64').toString('utf8');
      const fns = findFunctions(code).filter((x) => x.length >= 5 && x.length <= 40);
      if (fns.length) { chosen = { repo: ev.ref, file: f.path, fn: R.pick(fns), url: blob.html_url, branch: repo.default_branch }; break; }
    }
    if (chosen) break;
  }
  if (!chosen) throw bad('Could not find a suitable function in your linked repositories (we look for 5–40 line functions in source files).');

  const commits = await gh(`/repos/${chosen.repo}/commits?per_page=100&author=${encodeURIComponent(user.github)}`).catch(() => []);
  const coh = coherence(commits);
  const fn = chosen.fn;
  const task = `In ${chosen.file}, modify \`${fn.name}\` so that it validates its input and handles the empty / invalid case explicitly (return early or raise a clear error). Keep the original behaviour for valid input and add a one-line comment explaining your change. Paste the complete modified function.`;
  const questions = [
    { id: 'q1', q: `In your own words, what does \`${fn.name}\` do — what are its inputs and what does it return or change?` },
    { id: 'q2', q: `Which other part of ${chosen.repo.split('/')[1]} calls or depends on \`${fn.name}\`, and what would break if it returned the wrong value?` },
    { id: 'q3', q: `What was the hardest bug or design decision while building ${chosen.file.split('/').pop()}, and how did you resolve it?` },
  ];
  const id = uid('pv_');
  insert('proveit', { id, tenant_id: tenantId, user_id: user.id, skill_id: skillId, repo: chosen.repo, file: chosen.file, fn: fn.name, snippet: fn.body, task, questions: S(questions), coherence: S(coh), status: 'open', created_at: now() });
  audit.append(tenantId, { id: user.id, role: 'student' }, 'proveit.create', id, { skill: skillId, repo: chosen.repo, file: chosen.file, fn: fn.name });
  return { id, skill: skillId, repo: chosen.repo, file: chosen.file, url: chosen.url, fn: fn.name, snippet: fn.body, task, questions, coherence: coh, timeLimitMin: 20 };
}

const idents = (code) => [...new Set((code.match(/[A-Za-z_][A-Za-z0-9_]{2,}/g) || []).filter((w) => !KEYWORDS.has(w) && !/^(const|let|var|def|self|this|None|True|False|null|true|false|async|await|public|private|static|void|int|str|import|from)$/.test(w)))];
const normCode = (s) => String(s).replace(/\s+/g, '').replace(/\/\/.*|#.*/g, '');

/** Pure local grader (unit-tested). */
export function gradeLocal(ch, submission) {
  const code = String(submission.code || '');
  const reasons = [];
  let s = 0;
  const hasFn = code.includes(ch.fn);
  const changed = normCode(code) !== normCode(ch.snippet) && code.trim().length > 20;
  const guard = /\bif\b|\braise\b|\bthrow\b|\breturn\s+(None|null|\[\]|-1|false|0)|\btry\b|assert/.test(code) && (code.match(/\bif\b|\braise\b|\bthrow\b|assert/g) || []).length > (ch.snippet.match(/\bif\b|\braise\b|\bthrow\b|assert/g) || []).length;
  const comment = /\/\/|#|\/\*/.test(code);
  if (hasFn && changed && guard) { s += 0.45; reasons.push('Modification adds an explicit guard for invalid input'); }
  else reasons.push(!hasFn ? `Modified code must keep the function \`${ch.fn}\`` : !changed ? 'Code is unchanged from the original' : 'No new input validation found');
  if (comment) { s += 0.05; reasons.push('Change is documented'); }
  const ids = idents(ch.snippet);
  ch.questions.forEach((q, i) => {
    const a = String(submission.answers?.[q.id] || '');
    const words = a.split(/\s+/).filter(Boolean).length;
    const hits = ids.filter((w) => a.toLowerCase().includes(w.toLowerCase())).length;
    const ok = words >= 15 && (i === 2 ? words >= 20 : hits >= 1);
    if (ok) s += 0.13;
    reasons.push(`Walkthrough ${i + 1}: ${ok ? 'specific to your code' : words < 15 ? 'too short' : 'does not reference identifiers from your code'}`);
  });
  const coh = ch.coherence;
  s += 0.11 * (coh?.score || 0);
  if (coh?.singleDump) reasons.push('History is a single upload — a mentor attestation can also verify this skill');
  const score = round(clamp(s, 0, 1));
  return { score, pass: score >= 0.7, reasons };
}

export async function submit(tenantId, user, id, submission) {
  const row = get('SELECT * FROM proveit WHERE id = ? AND tenant_id = ? AND user_id = ?', id, tenantId, user.id);
  if (!row) throw notFound('Challenge not found');
  if (row.status !== 'open') throw bad('This challenge was already graded.');
  const ch = { ...row, questions: J(row.questions, []), coherence: J(row.coherence, {}) };
  const { data, source } = await withFallback(
    () => structured({
      effort: 'medium',
      schema: obj({ score: num, pass: { type: 'boolean' }, reasons: arr(str) }),
      prompt: `Integrity check for a student's claimed skill. Decide if the student genuinely understands THEIR OWN code.\nOriginal function \`${ch.fn}\` from ${ch.repo}/${ch.file}:\n\`\`\`\n${ch.snippet}\n\`\`\`\nTask given: ${ch.task}\nStudent's modified function:\n\`\`\`\n${String(submission.code || '').slice(0, 6000)}\n\`\`\`\nWalkthrough answers:\n${ch.questions.map((q) => `${q.q}\n→ ${String(submission.answers?.[q.id] || '').slice(0, 1500)}`).join('\n')}\nCommit coherence: ${JSON.stringify(ch.coherence)}\nScore 0–1 (pass ≥ 0.7). The modification must be correct and preserve behaviour; answers must be specific to this code. Never use "looks AI-generated" as a reason. Give 3–6 short reasons.`,
    }),
    () => gradeLocal(ch, submission),
  );
  const result = { ...data, score: round(clamp(data.score, 0, 1)), pass: data.score >= 0.7, source };
  run('UPDATE proveit SET status = ?, result = ?, graded_at = ? WHERE id = ?', result.pass ? 'passed' : 'failed', S({ ...result, submission }), now(), id);
  if (result.pass) {
    const lvl = Math.max(3, ...evidenceFor(tenantId, user.id, ch.skill_id).map((e) => e.level || 0));
    addEvidence(tenantId, user.id, { skill_id: ch.skill_id, kind: 'proveit', source: `Prove-it · ${ch.repo}/${ch.file}`, ref: id, url: `https://github.com/${ch.repo}`, score: result.score, level: Math.min(5, lvl), detail: { fn: ch.fn, reasons: result.reasons, coherence: ch.coherence } });
    recompute(tenantId, user.id);
  }
  audit.append(tenantId, { id: user.id, role: 'student' }, 'proveit.grade', id, { skill: ch.skill_id, pass: result.pass, score: result.score, source });
  return result;
}
