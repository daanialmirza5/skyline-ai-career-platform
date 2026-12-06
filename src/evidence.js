// Consent-based evidence ingestion: GitHub (read-only, public API or a token), LeetCode public stats,
// certificates and labs. Every network call is read-only; nothing is written back to the source.
import { addEvidence, recompute } from './skills.js';
import { run, get, J } from './db.js';
import { bad, round, clamp } from './util.js';

const GH = 'https://api.github.com';
const ghHeaders = () => ({
  Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'skyline-campus',
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
});

export async function gh(path) {
  let r;
  try { r = await fetch(GH + path, { headers: ghHeaders(), signal: AbortSignal.timeout(20000) }); }
  catch (e) { throw bad(e.name === 'TimeoutError' ? 'GitHub did not respond in time. Please try again in a moment.' : 'Could not reach GitHub. Check the internet connection and try again.'); }
  if (r.status === 404) throw bad('GitHub user or repository not found.');
  if (r.status === 403 || r.status === 429) {
    const reset = r.headers.get('x-ratelimit-reset');
    throw bad(`GitHub rate limit reached${reset ? ` — resets at ${new Date(reset * 1000).toLocaleTimeString()}` : ''}. Add GITHUB_TOKEN in .env for 5,000 requests/hour.`);
  }
  if (!r.ok) throw bad(`GitHub returned ${r.status}.`);
  return r.json();
}

// language → skill
const LANG = {
  Python: 'python', 'Jupyter Notebook': 'python', JavaScript: 'js', TypeScript: 'typescript', HTML: 'html_css', CSS: 'html_css', SCSS: 'html_css',
  Java: 'java', 'C++': 'cpp', C: 'cpp', Dockerfile: 'docker', Shell: 'linux', Dart: 'mobile', Kotlin: 'mobile', Swift: 'mobile',
  HCL: 'cloud', PLpgSQL: 'sql', TSQL: 'sql', Vue: 'js', Svelte: 'js',
};
// topic / name / description keyword → skill
const KEYWORDS = [
  [/\breact|next\.?js\b/i, 'react'], [/\bnode|express|nestjs\b/i, 'node'], [/\bapi|rest|graphql|fastapi|flask|django\b/i, 'apis'],
  [/\bsql|mysql|postgres|sqlite|mongodb|database\b/i, 'sql'], [/\bpandas|numpy|eda|data-analysis|analytics\b/i, 'pandas'],
  [/\bmachine-learning|scikit|sklearn|regression|classification|\bml\b/i, 'ml'], [/\bdeep-learning|pytorch|tensorflow|keras|cnn|transformer\b/i, 'dl'],
  [/\bllm|gpt|langchain|rag|openai|anthropic|claude|gemini\b/i, 'llm'], [/\bdocker|container|kubernetes|k8s\b/i, 'docker'],
  [/\baws|gcp|azure|cloud|terraform|serverless\b/i, 'cloud'], [/\bci|github-actions|jenkins|pipeline\b/i, 'cicd'],
  [/\btest|jest|pytest|cypress|playwright\b/i, 'testing'], [/\bflutter|react-native|android|ios\b/i, 'mobile'],
  [/\bleetcode|dsa|algorithm|data-structures|competitive\b/i, 'dsa'], [/\bsecurity|ctf|pentest|crypto\b/i, 'security'],
  [/\bdashboard|visuali[sz]ation|matplotlib|plotly|power-?bi|tableau\b/i, 'dataviz'], [/\bstatistic|probability|hypothesis\b/i, 'stats'],
];

/** Pure: turn GitHub repo metadata into per-skill evidence candidates (unit-tested). */
export function analyseRepos(repos, langsByRepo) {
  const out = [];
  const ownRepos = repos.filter((r) => !r.fork);
  const totals = {};
  for (const r of ownRepos) {
    const langs = langsByRepo[r.name] || (r.language ? { [r.language]: 1000 } : {});
    const bytes = Object.values(langs).reduce((s, b) => s + b, 0) || 1;
    const skills = new Map();
    for (const [lang, b] of Object.entries(langs)) {
      const sk = LANG[lang];
      if (sk && b / bytes >= 0.05) skills.set(sk, Math.max(skills.get(sk) || 0, b / bytes));
    }
    const text = [r.name, r.description, ...(r.topics || [])].join(' ').replace(/[_-]/g, ' ');
    for (const [re, sk] of KEYWORDS) if (re.test(text) || re.test((r.topics || []).join(' '))) skills.set(sk, Math.max(skills.get(sk) || 0, 0.3));
    for (const [sk, share] of skills) {
      totals[sk] = (totals[sk] || 0) + 1;
      out.push({
        skill_id: sk, kind: 'repo', source: `github.com/${r.full_name}`, ref: r.full_name, url: r.html_url,
        observed_at: r.pushed_at || r.updated_at,
        detail: { repo: r.name, share: round(share), stars: r.stargazers_count, size: r.size, language: r.language, topics: r.topics || [], description: r.description },
      });
    }
  }
  // level hint: breadth across repos + size
  for (const ev of out) {
    const n = totals[ev.skill_id];
    ev.level = clamp(1 + Math.min(2, n * 0.5) + (ev.detail.size > 2000 ? 0.5 : 0) + (ev.detail.share > 0.5 ? 0.5 : 0), 1, 4);
  }
  return out;
}

export async function ingestGithub(tenantId, userId, username) {
  username = String(username || '').trim().replace(/^@|https?:\/\/github\.com\//g, '').replace(/\/.*$/, '');
  if (!/^[a-zA-Z0-9-]{1,39}$/.test(username)) throw bad('Enter a valid GitHub username.');
  const user = await gh(`/users/${username}`);
  const repos = (await gh(`/users/${username}/repos?per_page=100&sort=pushed`)).filter((r) => !r.fork && !r.archived);
  const top = repos.slice(0, 8);
  const langsByRepo = {};
  await Promise.all(top.map(async (r) => { try { langsByRepo[r.name] = await gh(`/repos/${r.full_name}/languages`); } catch { /* keep repo.language */ } }));
  const evs = analyseRepos(top, langsByRepo);
  // replace previous GitHub evidence (re-sync), keep everything else
  run("DELETE FROM evidence WHERE tenant_id = ? AND user_id = ? AND kind IN ('repo','commits')", tenantId, userId);
  evs.forEach((e) => addEvidence(tenantId, userId, e));
  // git & github itself is evidenced by an active account with public repos
  if (repos.length) addEvidence(tenantId, userId, { skill_id: 'git', kind: 'repo', source: `github.com/${username}`, ref: `${username}/*`, url: user.html_url, level: clamp(1 + repos.length / 6, 1, 4), observed_at: repos[0]?.pushed_at, detail: { publicRepos: user.public_repos, followers: user.followers } });
  run('UPDATE users SET github = ? WHERE id = ? AND tenant_id = ?', username, userId, tenantId);
  recompute(tenantId, userId);
  return { username, name: user.name, publicRepos: user.public_repos, analysed: top.map((r) => r.full_name), evidence: evs.length + (repos.length ? 1 : 0), skills: [...new Set(evs.map((e) => e.skill_id))] };
}

/** LeetCode public profile stats (GraphQL). Falls back gracefully if LeetCode blocks the request. */
export async function ingestLeetcode(tenantId, userId, username) {
  username = String(username || '').trim();
  if (!/^[a-zA-Z0-9_-]{2,40}$/.test(username)) throw bad('Enter a valid LeetCode username.');
  const query = `query p($u: String!) { matchedUser(username: $u) { username submitStatsGlobal { acSubmissionNum { difficulty count } } } }`;
  let r;
  try {
    r = await fetch('https://leetcode.com/graphql', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com', 'User-Agent': 'Mozilla/5.0 skyline-campus' },
      body: JSON.stringify({ query, variables: { u: username } }), signal: AbortSignal.timeout(12000),
    });
  } catch { throw bad('Could not reach LeetCode right now. Try again, or add your stats as a certificate/competition entry.'); }
  if (!r.ok) throw bad(`LeetCode returned ${r.status}. It sometimes blocks automated requests — try again later.`);
  const j = await r.json();
  const mu = j?.data?.matchedUser;
  if (!mu) throw bad('LeetCode user not found.');
  const counts = Object.fromEntries((mu.submitStatsGlobal?.acSubmissionNum || []).map((x) => [x.difficulty, x.count]));
  const solved = counts.All || 0;
  const level = solved >= 400 ? 4.5 : solved >= 250 ? 4 : solved >= 120 ? 3 : solved >= 40 ? 2 : 1;
  run("DELETE FROM evidence WHERE tenant_id = ? AND user_id = ? AND kind = 'leetcode'", tenantId, userId);
  addEvidence(tenantId, userId, { skill_id: 'dsa', kind: 'leetcode', source: `leetcode.com/u/${username}`, ref: username, url: `https://leetcode.com/u/${username}/`, level, detail: { solved, easy: counts.Easy || 0, medium: counts.Medium || 0, hard: counts.Hard || 0 } });
  run('UPDATE users SET leetcode = ? WHERE id = ? AND tenant_id = ?', username, userId, tenantId);
  recompute(tenantId, userId);
  return { username, solved, easy: counts.Easy || 0, medium: counts.Medium || 0, hard: counts.Hard || 0, level };
}

export function revokeGithub(tenantId, userId) {
  const n = run("DELETE FROM evidence WHERE tenant_id = ? AND user_id = ? AND kind IN ('repo','commits','proveit') AND (source LIKE 'github.com/%' OR kind = 'proveit')", tenantId, userId).changes;
  run('UPDATE users SET github = NULL WHERE id = ? AND tenant_id = ?', userId, tenantId);
  recompute(tenantId, userId);
  return n;
}
