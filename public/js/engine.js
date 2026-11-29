// Skyline local intelligence engine.
// Deterministic, explainable scoring that (1) feeds the AI with grounded numbers and
// (2) keeps every feature working offline when no AI key is configured.
import { SKILLS, SKILL_MAP, ROLES, ROLE_MAP, PROJECTS, QUIZ, INTERVIEW, BEHAVIORAL, INTEREST_MAP, CATEGORIES, LEVELS } from './data.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const r1 = (v) => Math.round(v * 10) / 10;
const names = (ids) => ids.map((id) => SKILL_MAP[id]?.name || id);
export const joinNice = (arr) => (arr.length <= 1 ? arr.join('') : `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`);

/* ---------- 1. Career matching ---------- */
export function matchRoles(profile) {
  const skills = profile.skills || {};
  const interests = new Set(profile.interests || []);
  return ROLES.map((role) => {
    const tw = role.reqs.reduce((s, r) => s + r.w, 0);
    const skillFit = role.reqs.reduce((s, r) => s + r.w * Math.min((skills[r.skill] || 0) / r.level, 1), 0) / tw;
    const hits = role.interests.filter((i) => interests.has(i));
    const interestFit = interests.size ? clamp(hits.length / Math.min(role.interests.length, Math.max(interests.size, 2)), 0, 1) : 0.35;
    const goalBoost = profile.goal === role.id ? 0.18 : 0;
    const score = clamp(0.55 * interestFit + 0.35 * skillFit + 0.1 + goalBoost, 0, 0.98);
    const owned = role.reqs.filter((r) => (skills[r.skill] || 0) > 0).map((r) => r.skill);
    const reasons = [];
    if (hits.length) reasons.push(`Matches your interest in ${joinNice(hits.map((h) => INTEREST_MAP[h].name))}`);
    if (owned.length) reasons.push(`You already bring ${joinNice(names(owned.slice(0, 3)))}`);
    if (profile.goal === role.id) reasons.push('It is the goal you set');
    if (!reasons.length) reasons.push('A new direction — mostly fresh skills to learn');
    return { roleId: role.id, score: r1(score * 100) / 100, pct: Math.round(score * 100), skillFit, interestFit, reasons };
  }).sort((a, b) => b.score - a.score);
}

export function careerInsight(profile, matches) {
  const top = matches.slice(0, 3);
  const [a, b] = top.map((m) => ROLE_MAP[m.roleId]);
  const skills = profile.skills || {};
  const rec = [];
  for (const m of top.slice(0, 2)) {
    ROLE_MAP[m.roleId].reqs.slice().sort((x, y) => y.w - x.w).forEach((r) => {
      if (rec.length < 5 && !rec.includes(r.skill) && (skills[r.skill] || 0) < r.level) rec.push(r.skill);
    });
  }
  const starter = PROJECTS[a.id].find((p) => p.level === 'Starter');
  const unsure = !profile.goal || profile.goal === 'unsure';
  return {
    headline: unsure ? `${a.name} and ${b.name} are your strongest directions.` : `${a.name} fits you — here is how to get there.`,
    picks: top.map((m) => ({ roleId: m.roleId, why: m.reasons.join('. ') + '.' })),
    nextStep: unsure
      ? `Explore both ${a.name} and ${b.name} through introductory learning modules and practical exercises before committing.`
      : `Commit to ${a.name} and start closing its highest-priority skill gaps this week.`,
    recommendedSkills: rec,
    suggestedAction: `Complete a beginner-level project — “${starter.title}” — to test your interest hands-on.`,
  };
}

/* ---------- 2. Skill gap ---------- */
export function analyzeGap(roleId, levels) {
  const role = ROLE_MAP[roleId];
  const rows = role.reqs.map((r) => {
    const have = r1(levels[r.skill] || 0);
    const gap = Math.max(0, r1(r.level - have));
    return { skill: r.skill, name: SKILL_MAP[r.skill].name, cat: SKILL_MAP[r.skill].cat, have, need: r.level, w: r.w, gap, priority: gap * r.w, met: gap <= 0.05 };
  });
  const tw = rows.reduce((s, r) => s + r.w, 0);
  const readiness = Math.round((rows.reduce((s, r) => s + r.w * Math.min(r.have / r.need, 1), 0) / tw) * 100);
  const gaps = rows.filter((r) => !r.met).sort((x, y) => y.priority - x.priority);
  const strengths = rows.filter((r) => r.have > 0).sort((x, y) => y.have / y.need - x.have / x.need);
  const remainingHours = Math.round(gaps.reduce((s, r) => s + r.gap * hoursPerLevel(r.skill), 0));
  return { role, rows, readiness, gaps, strengths, met: rows.filter((r) => r.met), remainingHours };
}

// rough effort model: hours to gain one level in a skill (deeper skills cost more)
export function hoursPerLevel(skillId) {
  const o = SKILL_MAP[skillId]?.order || 3;
  return 8 + o * 2;
}

export function gapInsight(roleId, levels, profile = {}) {
  const g = analyzeGap(roleId, levels);
  const have = g.rows.filter((r) => r.have > 0);
  const byCat = {};
  have.forEach((r) => { (byCat[r.cat] ||= []).push(r.name); });
  const existing = have.length
    ? Object.entries(byCat).map(([c, n]) => `${c} fundamentals (${n.join(', ')})`).join('; ')
    : 'A fresh start — no role skills yet, which means a clean, structured path.';
  // untouched categories first (what the student has never started), else biggest-priority categories
  const catScore = {};
  g.gaps.forEach((r) => { catScore[r.cat] = (catScore[r.cat] || 0) + r.priority; });
  const touched = new Set(have.map((r) => r.cat));
  let cats = Object.keys(catScore).filter((c) => !touched.has(c)).sort((a, b) => catScore[b] - catScore[a]);
  if (!cats.length) cats = Object.keys(catScore).sort((a, b) => catScore[b] - catScore[a]);
  const phrases = cats.slice(0, 2).map((c) => CATEGORIES[c] || c.toLowerCase());
  const hrs = profile.hours || 10;
  const weeks = Math.max(1, Math.ceil(g.remainingHours / hrs));
  return {
    existing,
    strengths: g.strengths.slice(0, 3).map((r) => r.skill),
    toDevelop: g.gaps.map((r) => r.skill),
    identifiedGap: phrases.length ? `${phrases[0][0].toUpperCase()}${phrases[0].slice(1)}${phrases[1] ? ` and ${phrases[1]}` : ''}` : 'No major gaps — time to polish and prove it.',
    nextStep: g.gaps.length
      ? `Follow a structured roadmap covering ${joinNice(g.gaps.slice(0, 3).map((r) => r.name))}, then prove it with a portfolio project.`
      : 'Build a showcase project and start mock interviews.',
    insight: g.gaps.length
      ? `You are ${g.readiness}% of the way to ${g.role.name}. Closing the remaining gaps takes roughly ${g.remainingHours} focused hours — about ${weeks} weeks at ${hrs} hrs/week.`
      : `You meet every core requirement for ${g.role.name}. Shift focus to proof: projects, open source and interviews.`,
  };
}

/* ---------- 3. Roadmap ---------- */
export function buildRoadmap(roleId, levels, hours, weeks) {
  const role = ROLE_MAP[roleId];
  const g = analyzeGap(roleId, levels);
  let learn = g.gaps.slice().sort((a, b) => SKILL_MAP[a.skill].order - SKILL_MAP[b.skill].order || b.priority - a.priority);
  if (!learn.length) learn = g.rows.slice().sort((a, b) => b.w - a.w).slice(0, 3).map((r) => ({ ...r, gap: 0.6, priority: r.w * 0.6 }));
  const total = hours * weeks;
  const capWeeks = weeks >= 3 ? Math.max(1, Math.round(weeks * 0.25)) : 0;
  const learnWeeks = Math.max(1, weeks - capWeeks);
  const learnHours = capWeeks ? total * 0.78 : total;
  const pr = learn.reduce((s, r) => s + Math.max(r.priority, 0.5), 0);
  learn.forEach((r) => { r.alloc = Math.max(3, (learnHours * Math.max(r.priority, 0.5)) / pr); });

  // split ordered skills into up to 3 groups with roughly equal hours
  const k = Math.min(3, learn.length, learnWeeks);
  const groups = [];
  const target = learn.reduce((s, r) => s + r.alloc, 0) / k;
  let cur = [], acc = 0;
  learn.forEach((r, i) => {
    cur.push(r); acc += r.alloc;
    const groupsAfter = k - groups.length - 1;
    const itemsLeft = learn.length - i - 1;
    const nextAlloc = learn[i + 1]?.alloc || 0;
    if (groupsAfter > 0 && (acc + nextAlloc / 2 >= target || itemsLeft === groupsAfter)) { groups.push(cur); cur = []; acc = 0; }
  });
  if (cur.length) groups.push(cur);

  // assign weeks proportionally
  const gh = groups.map((gr) => gr.reduce((s, r) => s + r.alloc, 0));
  const ghTotal = gh.reduce((a, b) => a + b, 0);
  let wk = 1;
  const phases = groups.map((gr, gi) => {
    const remainingGroups = groups.length - gi - 1;
    let span = Math.max(1, Math.round((gh[gi] / ghTotal) * learnWeeks));
    span = Math.min(span, learnWeeks - (wk - 1) - remainingGroups);
    if (gi === groups.length - 1) span = learnWeeks - (wk - 1);
    const start = wk; const end = wk + span - 1; wk = end + 1;
    const tasks = [];
    gr.forEach((r) => {
      const t = SKILL_MAP[r.skill].tasks;
      const split = r.gap < 1 ? [[1, 'practice', 0.55], [2, 'build', 0.45]] : [[0, 'learn', 0.4], [1, 'practice', 0.35], [2, 'build', 0.25]];
      split.forEach(([idx, type, f]) => tasks.push({ title: t[idx], skill: r.skill, hours: Math.max(1, Math.round(r.alloc * f)), type }));
    });
    const nm = gr.map((r) => r.name);
    return {
      title: nm.length > 3 ? `${nm.slice(0, 2).map((n) => n.split(' (')[0]).join(', ')} +${nm.length - 2} more` : joinNice(nm.map((n) => n.split(' (')[0])),
      startWeek: start, endWeek: end,
      focus: joinNice(nm),
      activity: `Learn and practise ${joinNice(nm.map((n) => n.split(' (')[0]))} with hands-on exercises.`,
      milestone: `Ship: ${SKILL_MAP[gr[gr.length - 1].skill].tasks[2].toLowerCase()}`,
      tasks,
    };
  });

  const projects = PROJECTS[roleId];
  const cap = g.readiness > 55 ? projects[2] : projects[1];
  if (capWeeks) {
    const ch = total - learnHours;
    const sk = cap.skills;
    phases.push({
      title: 'Practical Application',
      startWeek: learnWeeks + 1, endWeek: weeks,
      focus: `Portfolio project: ${cap.title}`,
      activity: `Build, deploy and document an end-to-end ${role.name} project.`,
      milestone: 'A deployed project with README, demo video and a mock interview on it',
      tasks: [
        { title: `Scope “${cap.title}”: problem, users, features, success metric`, skill: sk[0], hours: Math.max(1, Math.round(ch * 0.15)), type: 'build' },
        { title: `Build the core of ${cap.title} (${cap.steps[1].toLowerCase()})`, skill: sk[1] || sk[0], hours: Math.max(1, Math.round(ch * 0.4)), type: 'build' },
        { title: cap.steps[2], skill: sk[2] || sk[0], hours: Math.max(1, Math.round(ch * 0.25)), type: 'build' },
        { title: 'Deploy it, write the README and record a 3-minute demo video', skill: role.reqs.find((r) => r.skill === 'git') ? 'git' : sk[0], hours: Math.max(1, Math.round(ch * 0.2)), type: 'build' },
      ],
    });
  }
  return {
    summary: `${weeks} weeks × ${hours} hrs/week. Foundations first (${learn[0].name}), highest-impact gaps get the most time, and the final ${capWeeks || 0} week${capWeeks === 1 ? '' : 's'} turn skills into a portfolio project.`,
    capstone: { title: cap.title, desc: cap.desc },
    phases,
  };
}

// normalise any roadmap (AI or local) into the app's shape
export function normalizeRoadmap(rm, roleId, weeks) {
  const allowed = new Set(ROLE_MAP[roleId].reqs.map((r) => r.skill));
  const phases = (rm.phases || []).filter((p) => p && Array.isArray(p.tasks) && p.tasks.length)
    .sort((a, b) => a.startWeek - b.startWeek)
    .map((p, pi) => ({
      id: `p${pi}`,
      title: String(p.title || `Phase ${pi + 1}`),
      startWeek: clamp(Math.round(p.startWeek) || 1, 1, weeks),
      endWeek: clamp(Math.round(p.endWeek) || weeks, 1, weeks),
      focus: String(p.focus || ''),
      activity: String(p.activity || ''),
      milestone: String(p.milestone || ''),
      tasks: p.tasks.filter((t) => t && t.title).map((t, ti) => ({
        id: `p${pi}t${ti}`,
        title: String(t.title),
        skill: allowed.has(t.skill) || SKILL_MAP[t.skill] ? t.skill : [...allowed][0],
        hours: clamp(Math.round(t.hours) || 2, 1, 80),
        type: ['learn', 'practice', 'build'].includes(t.type) ? t.type : 'practice',
        done: false,
      })),
    }));
  phases.forEach((p) => {
    const s = [...new Set(p.tasks.map((t) => t.skill))];
    p.resources = s.flatMap((id) => (SKILL_MAP[id]?.res || []).slice(0, 1)).slice(0, 4);
    p.skills = s;
  });
  return { summary: rm.summary || '', capstone: rm.capstone || null, phases };
}

/* ---------- 4. Progress → levels (adaptivity) ---------- */
export function currentLevels(state) {
  const base = { ...(state.profile?.skills || {}), ...(state.baseLevels || {}) };
  const lv = { ...base };
  const role = ROLE_MAP[state.target];
  if (state.roadmap && role) {
    const tot = {}, done = {};
    state.roadmap.phases.forEach((p) => p.tasks.forEach((t) => {
      tot[t.skill] = (tot[t.skill] || 0) + t.hours;
      if (t.done) done[t.skill] = (done[t.skill] || 0) + t.hours;
    }));
    Object.keys(tot).forEach((s) => {
      const b = base[s] || 0;
      const need = role.reqs.find((r) => r.skill === s)?.level ?? Math.min(5, b + 1);
      const goal = Math.max(need, b + 0.5);
      lv[s] = r1(Math.min(5, b + (goal - b) * ((done[s] || 0) / tot[s])));
    });
  }
  Object.values(state.built || {}).forEach((p) => {
    (p.skills || []).forEach((s) => { lv[s] = r1(Math.min(5, (lv[s] || 0) + 0.3)); });
  });
  return lv;
}

export function roadmapStats(rm) {
  if (!rm) return { total: 0, done: 0, hours: 0, doneHours: 0, pct: 0 };
  let total = 0, done = 0, hours = 0, doneHours = 0;
  rm.phases.forEach((p) => p.tasks.forEach((t) => { total++; hours += t.hours; if (t.done) { done++; doneHours += t.hours; } }));
  return { total, done, hours, doneHours, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function nextTask(rm) {
  if (!rm) return null;
  for (const p of rm.phases) for (const t of p.tasks) if (!t.done) return { ...t, phase: p };
  return null;
}

/* ---------- 5. Assessment ---------- */
export function quizSkillsFor(roleId, selfLevels, n = 4) {
  return ROLE_MAP[roleId].reqs.slice()
    .sort((a, b) => b.w - a.w || (b.level - (selfLevels[b.skill] || 0)) - (a.level - (selfLevels[a.skill] || 0)))
    .slice(0, n).map((r) => r.skill);
}
export function localQuiz(skills) {
  return skills.flatMap((s) => (QUIZ[s] || []).map((q) => ({ skill: s, q: q.q, options: q.options, answer: q.a, explain: '' })));
}
export function scoreAssessment(questions, answers, selfLevels) {
  const per = {};
  questions.forEach((q, i) => {
    (per[q.skill] ||= { right: 0, n: 0 });
    per[q.skill].n++;
    if (answers[i] === q.answer) per[q.skill].right++;
  });
  const out = {};
  Object.entries(per).forEach(([s, { right, n }]) => {
    const c = right / n;
    const self = selfLevels[s] || 0;
    const quizLevel = 1 + c * 3;
    out[s] = { self, verified: self > 0 ? r1(clamp(0.4 * self + 0.6 * quizLevel, 0, 5)) : r1(c * 2.5), right, n };
  });
  return out;
}

/* ---------- 6. Projects ---------- */
export function recommendProjects(roleId, levels) {
  const g = analyzeGap(roleId, levels);
  const gapSet = new Set(g.gaps.slice(0, 5).map((r) => r.skill));
  const tier = g.readiness < 40 ? 'Starter' : g.readiness < 70 ? 'Builder' : 'Showcase';
  return PROJECTS[roleId].map((p, i) => ({ ...p, key: `${roleId}-${i}`, closes: p.skills.filter((s) => gapSet.has(s)), recommended: p.level === tier }));
}

/* ---------- 7. Interview ---------- */
export function pickQuestion(roleId, mode, askedQs = []) {
  const bank = mode === 'behavioral' ? BEHAVIORAL : INTERVIEW[roleId] || BEHAVIORAL;
  const fresh = bank.filter((q) => !askedQs.includes(q.q));
  const q = (fresh.length ? fresh : bank)[Math.floor(Math.random() * (fresh.length || bank.length))];
  return { question: q.q, focus: SKILL_MAP[q.focus]?.name || q.focus, keyPoints: q.keyPoints };
}
export function gradeAnswer(q, answer) {
  const text = ` ${String(answer || '').toLowerCase()} `;
  const words = text.split(/\s+/).filter(Boolean).length;
  const covered = q.keyPoints.filter((k) => k.toLowerCase().split(/\s+/).every((w) => text.includes(w.replace(/[()]/g, '').slice(0, 6))));
  const missed = q.keyPoints.filter((k) => !covered.includes(k));
  const cov = covered.length / q.keyPoints.length;
  const lengthFactor = words < 25 ? 0.6 : words < 60 ? 0.85 : 1;
  const score = clamp(Math.round((cov * 9 + (words > 40 ? 1 : 0)) * lengthFactor), 0, 10);
  return {
    score,
    verdict: score >= 8 ? 'Strong answer — clear and well covered.' : score >= 5 ? 'Solid start — a few key ideas are missing.' : 'Needs more depth — structure it around the key points.',
    strengths: covered.length ? [`You covered: ${covered.slice(0, 5).join(', ')}`] : ['You attempted the question — that is the first step.'],
    improve: [missed.length ? `Mention: ${missed.slice(0, 4).join(', ')}` : 'Add a concrete example from your own project.', words < 60 ? 'Go deeper — aim for 80–150 words with an example.' : 'Use a clear structure: definition → how it works → example → trade-offs.'],
    modelAnswer: `A strong answer would define the concept clearly, then walk through ${joinNice(q.keyPoints.slice(0, 5))}, and finish with a short example from a real project plus the trade-offs involved.`,
  };
}

/* ---------- 8. Resume extraction (offline) ---------- */
export const SYN = {
  python: ['python'], js: ['javascript', ' js ', 'es6'], typescript: ['typescript'], react: ['react'], node: ['node', 'express'],
  sql: ['sql', 'mysql', 'postgres', 'database', 'mongodb'], html_css: ['html', 'css', 'tailwind', 'bootstrap'], git: ['git'],
  dsa: ['dsa', 'data structures', 'algorithm', 'leetcode', 'competitive programming', 'codeforces', 'codechef'],
  math: ['linear algebra', 'calculus', 'mathematics', 'maths'], stats: ['statistic', 'probability'], pandas: ['pandas', 'numpy', 'data analysis'],
  dataviz: ['tableau', 'power bi', 'matplotlib', 'seaborn', 'visuali', 'dashboard'], ml: ['machine learning', 'scikit', 'sklearn', ' ml '],
  dl: ['deep learning', 'pytorch', 'tensorflow', 'keras', 'cnn', 'neural'], llm: ['llm', 'langchain', 'genai', 'generative ai', 'gpt', 'rag', 'prompt'],
  docker: ['docker', 'container'], linux: ['linux', 'bash', 'shell'], cloud: ['aws', 'azure', 'gcp', 'cloud'], cicd: ['ci/cd', 'github actions', 'jenkins'],
  networking: ['network', 'tcp', 'dns'], security: ['security', 'owasp', 'pentest', 'ctf'], testing: ['testing', 'jest', 'pytest', 'selenium', 'cypress'],
  systemdesign: ['system design', 'microservice', 'scalab'], mobile: ['flutter', 'react native', 'android', 'kotlin', 'swift', 'ios'],
  figma: ['figma', 'adobe xd', 'ui design'], ux_research: ['user research', 'usability', 'persona', ' ux '], communication: ['communication', 'presentation', 'public speaking', 'leadership'],
  apis: ['api', 'rest', 'graphql'],
};
const SKILL_INTEREST = { python: 'problem', ml: 'ai', dl: 'ai', llm: 'ai', pandas: 'data', dataviz: 'data', stats: 'data', react: 'web', html_css: 'web', node: 'web', figma: 'design', ux_research: 'design', security: 'security', cloud: 'cloud', docker: 'cloud', mobile: 'mobile', dsa: 'problem', math: 'math', cicd: 'automation' };
export function extractFromText(text) {
  const t = ` ${String(text).toLowerCase().replace(/[\n\r,;|•]/g, ' ')} `;
  const skills = [];
  Object.entries(SYN).forEach(([id, keys]) => {
    const hits = keys.reduce((s, k) => s + (t.split(k).length - 1), 0);
    if (hits) skills.push({ id, level: hits >= 3 ? 3 : 2 });
  });
  const interests = [...new Set(skills.map((s) => SKILL_INTEREST[s.id]).filter(Boolean))];
  const deg = /b\.?\s?tech|b\.?e\b/.test(t) ? 'B.Tech / B.E. Computer Science' : /\bbca\b/.test(t) ? 'BCA' : /\bmca\b/.test(t) ? 'MCA' : /b\.?sc/.test(t) ? 'B.Sc (CS / IT / Maths)' : '';
  const ym = t.match(/\b(1st|2nd|3rd|4th|first|second|third|final|fourth)\s+year/);
  const yearMap = { '1st': '1st Year', first: '1st Year', '2nd': '2nd Year', second: '2nd Year', '3rd': '3rd Year', third: '3rd Year', '4th': '4th Year', fourth: '4th Year', final: '4th Year' };
  return { skills, interests, degree: deg, year: ym ? yearMap[ym[1]] : '', summary: skills.length ? `Detected ${skills.length} skills from your text.` : 'No known skills detected — add them manually below.' };
}

/* ---------- 9. Offline mentor ---------- */
export function mentorReply(state, msg) {
  const m = msg.toLowerCase();
  const role = ROLE_MAP[state.target];
  if (!state.profile) return 'Start by building your profile — I need to know your skills and interests before I can guide you.';
  if (!role) return 'Pick a target career on the Discover page first. Based on your interests, start with the top recommendation there.';
  const lv = currentLevels(state);
  const g = analyzeGap(state.target, lv);
  const nt = nextTask(state.roadmap);
  const st = roadmapStats(state.roadmap);
  const gap = g.gaps[0];
  if (/today|next|start|what should|do now/.test(m)) {
    return nt ? `Your next best move: **${nt.title}** (${nt.hours} hrs, ${SKILL_MAP[nt.skill].name}). It is part of “${nt.phase.title}”. Finish it and your ${SKILL_MAP[nt.skill].name} tower grows.` : 'Generate your roadmap first — then I can tell you exactly what to do each day.';
  }
  if (/track|progress|behind|ahead|on track/.test(m)) {
    return `You have completed ${st.done}/${st.total} tasks (${st.doneHours} of ${st.hours} hrs) and you are ${g.readiness}% ready for ${role.name}. ${st.pct < 30 ? 'Small daily wins compound — aim for one task a day.' : 'Great momentum — keep the streak alive.'}`;
  }
  if (/gap|weak|missing|improve/.test(m)) {
    return gap ? `Your biggest gap is **${gap.name}** — you are at ${gap.have}/5 and ${role.name} needs ${gap.need}. It carries high weight for this role, so closing it moves your readiness the most.` : `No gaps left for ${role.name}! Focus on a showcase project and mock interviews.`;
  }
  if (/project|portfolio|build/.test(m)) {
    const p = recommendProjects(state.target, lv).find((x) => x.recommended) || PROJECTS[state.target][0];
    return `Build **${p.title}** next — ${p.desc} It practises ${joinNice(names(p.skills))}.`;
  }
  if (/interview|prepare|placement|job/.test(m)) {
    return `For ${role.name} interviews: revise ${joinNice(g.rows.sort((a, b) => b.w - a.w).slice(0, 3).map((r) => r.name))}, prepare 2 STAR stories about your projects, and practise in the Interview room — I will score your answers.`;
  }
  return `You are aiming for ${role.name} and you are ${g.readiness}% there. ${gap ? `Focus on ${gap.name} first.` : ''} Ask me “what should I do today?”, “am I on track?” or “which project should I build?”.`;
}

export const levelName = (v) => LEVELS[Math.round(clamp(v, 0, 5))];
export { SKILLS };
