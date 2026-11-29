// Skyline extras: job matching, resume review, career comparison, week planner,
// achievements and exports. Deterministic logic (also the offline fallback for AI features).
import { SKILL_MAP, ROLE_MAP, PROJECTS } from './data.js';
import { SYN, analyzeGap, hoursPerLevel, roadmapStats, currentLevels, r1, clamp, joinNice } from './engine.js';

/* ---------- skills mentioned in free text ---------- */
export function skillsInText(text) {
  const t = ` ${String(text).toLowerCase().replace(/[\n\r,;|•()/]/g, ' ')} `;
  return Object.entries(SYN).map(([id, keys]) => ({ id, hits: keys.reduce((s, k) => s + (t.split(k).length - 1), 0) })).filter((x) => x.hits > 0);
}

/* ---------- job description match ---------- */
export function localJobMatch(jd) {
  const found = skillsInText(jd).sort((a, b) => b.hits - a.hits).slice(0, 10);
  const lines = String(jd).split('\n').map((l) => l.trim()).filter(Boolean);
  const nice = /nice to have|bonus|preferred|plus/i;
  const niceIdx = lines.findIndex((l) => nice.test(l));
  const niceText = niceIdx >= 0 ? lines.slice(niceIdx).join(' ').toLowerCase() : '';
  return {
    title: (lines[0] || 'Job opening').replace(/^(job title|role|position)\s*[:-]\s*/i, '').slice(0, 80),
    company: '',
    required: found.map((f) => {
      const isNice = niceText && SYN[f.id].some((k) => niceText.includes(k.trim()));
      return { id: f.id, level: isNice ? 2 : f.hits >= 2 ? 3 : 3, importance: isNice ? 'nice' : 'must' };
    }),
    summary: found.length ? `This posting asks for ${joinNice(found.slice(0, 4).map((f) => SKILL_MAP[f.id].name))}. Your fit is scored below against your verified levels.` : 'No familiar skills were detected in this text — try pasting the full requirements section.',
    tips: ['Mirror the exact skill keywords from the posting in your resume and project READMEs.', 'Build one small project that uses the top "must-have" skill and link it in your application.', 'Write a 3-line cover note connecting your best project to their main requirement.'],
  };
}

export function jobFit(required, levels) {
  const rows = required.map((r) => {
    const have = r1(levels[r.id] || 0);
    return { ...r, name: SKILL_MAP[r.id]?.name || r.id, have, ok: have >= r.level - 0.05 };
  });
  const w = (r) => (r.importance === 'must' ? 2 : 1);
  const tw = rows.reduce((s, r) => s + w(r), 0) || 1;
  const pct = Math.round((rows.reduce((s, r) => s + w(r) * Math.min(1, r.have / r.level), 0) / tw) * 100);
  return { pct, rows, missing: rows.filter((r) => !r.ok) };
}

export function sampleJD(roleId) {
  const role = ROLE_MAP[roleId];
  const must = role.reqs.filter((r) => r.w >= 2).map((r) => SKILL_MAP[r.skill].name);
  const nice = role.reqs.filter((r) => r.w < 2).map((r) => SKILL_MAP[r.skill].name);
  return `${role.name} Intern — Bengaluru (Hybrid)
About the role: Join our product team as a ${role.name} intern for 6 months. You'll ship real features with mentorship from senior engineers.
Requirements:
${must.map((m) => `- Hands-on experience with ${m}`).join('\n')}
- Strong problem-solving skills and willingness to learn
Nice to have:
${nice.map((m) => `- Exposure to ${m}`).join('\n')}
Stipend: ₹30,000/month. Pre-placement offer for top performers.`;
}

/* ---------- resume review (offline) ---------- */
const VERBS = ['built', 'developed', 'designed', 'implemented', 'led', 'created', 'improved', 'optimized', 'optimised', 'deployed', 'automated', 'analysed', 'analyzed', 'reduced', 'increased', 'launched', 'won'];
export function localResumeReview(resume, roleId, levels) {
  const text = String(resume);
  const low = text.toLowerCase();
  const role = ROLE_MAP[roleId];
  const found = new Set(skillsInText(text).map((s) => s.id));
  const covered = role.reqs.filter((r) => found.has(r.skill));
  const missing = role.reqs.filter((r) => !found.has(r.skill)).sort((a, b) => b.w - a.w);
  const verbs = VERBS.filter((v) => low.includes(v));
  const numbers = (text.match(/\d+\s?(%|\+|x|users|students|ms|k\b)/gi) || []).length;
  const links = /github\.com|linkedin\.com|https?:\/\//i.test(text);
  const words = text.split(/\s+/).filter(Boolean).length;
  let score = 25 + Math.round((covered.length / role.reqs.length) * 35) + Math.min(15, verbs.length * 3) + Math.min(15, numbers * 5) + (links ? 7 : 0) + (words > 150 && words < 900 ? 5 : 0);
  score = clamp(score, 5, 96);
  const lines = text.split('\n').map((l) => l.trim().replace(/^[-•*]\s*/, '')).filter((l) => l.length > 25 && l.length < 180);
  const weak = lines.filter((l) => !/\d/.test(l)).slice(0, 2);
  return {
    score,
    verdict: score >= 75 ? 'Strong resume for this role — polish the details.' : score >= 55 ? 'Solid base — add impact and the missing keywords.' : 'Needs work — focus on role keywords, projects and measurable impact.',
    strengths: [covered.length ? `Mentions ${joinNice(covered.slice(0, 4).map((r) => SKILL_MAP[r.skill].name))}` : 'Clear starting point to build on', verbs.length ? `Uses action verbs (${verbs.slice(0, 3).join(', ')})` : 'Readable length', links ? 'Includes links recruiters can check' : null].filter(Boolean),
    missingKeywords: missing.slice(0, 7).map((r) => SKILL_MAP[r.skill].name),
    improvements: [
      numbers < 2 ? 'Quantify impact: add numbers (users, % improvement, time saved) to at least 3 bullets.' : 'Keep quantifying — make every project bullet end with an outcome.',
      missing.length ? `Add evidence of ${joinNice(missing.slice(0, 3).map((r) => SKILL_MAP[r.skill].name))} — a project or coursework line.` : 'Order skills by strength and relevance to the role.',
      links ? 'Make sure every project links to a live demo or a README with screenshots.' : 'Add GitHub and LinkedIn links in the header.',
      'Start every bullet with a strong verb: Built, Designed, Automated, Reduced…',
    ],
    rewrites: weak.map((l) => ({ before: l, after: `Built ${l.replace(/^(i |worked on |did |made |responsible for )/i, '').replace(/\.$/, '')}, achieving [X% improvement / Y users] using ${SKILL_MAP[role.reqs[0].skill].name}.` })),
  };
}

/* ---------- resume bullets (offline) ---------- */
export function localBullets(state) {
  const role = ROLE_MAP[state.target];
  const lv = currentLevels(state);
  const built = Object.values(state.built || {});
  const done = (state.roadmap?.phases || []).flatMap((p) => p.tasks.filter((t) => t.done && t.type === 'build').map((t) => t.title));
  const top = Object.entries(lv).filter(([id]) => SKILL_MAP[id]).sort((a, b) => b[1] - a[1]).slice(0, 8);
  return {
    summary: `${state.profile.year} ${state.profile.degree} student targeting ${role.name} roles, with hands-on work in ${joinNice(top.slice(0, 3).map(([id]) => SKILL_MAP[id].name))}. Builds practical projects and learns through a structured, measurable plan.`,
    bullets: [
      ...built.map((b) => `Built ${b.title} using ${joinNice(b.skills.map((s) => SKILL_MAP[s]?.name || s))}, serving [X users] / achieving [Y result].`),
      ...done.slice(0, 3).map((t) => `${t.replace(/\.$/, '')} — documented on GitHub with a README and demo.`),
      `Completed a ${state.roadmap?.weeks || 12}-week structured ${role.name} learning roadmap (${roadmapStats(state.roadmap).doneHours}+ focused hours).`,
    ].slice(0, 6),
    skillsLine: top.map(([id]) => SKILL_MAP[id].name).join(', '),
  };
}

/* ---------- compare two careers ---------- */
export function compareRoles(a, b, levels, hours) {
  const info = (id) => {
    const g = analyzeGap(id, levels);
    const have = g.rows.filter((r) => r.have > 0).length;
    return { role: ROLE_MAP[id], readiness: g.readiness, have, total: g.rows.length, hoursLeft: g.remainingHours, weeks: Math.ceil(g.remainingHours / Math.max(1, hours)), skills: new Set(g.rows.map((r) => r.skill)) };
  };
  const A = info(a), B = info(b);
  const shared = [...A.skills].filter((s) => B.skills.has(s));
  return { A, B, shared, onlyA: [...A.skills].filter((s) => !B.skills.has(s)), onlyB: [...B.skills].filter((s) => !A.skills.has(s)) };
}

/* ---------- this-week planner ---------- */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function weekPlan(roadmap, hours) {
  const share = [1, 1, 1, 1, 1, 1.75, 1.75];
  const tot = share.reduce((a, b) => a + b, 0);
  const caps = share.map((s) => Math.round(((hours * s) / tot) * 2) / 2);
  const queue = [];
  (roadmap?.phases || []).forEach((p) => p.tasks.forEach((t) => { if (!t.done) queue.push({ ...t, left: t.hours }); }));
  const days = DAYS.map((name, i) => ({ name, cap: caps[i], slots: [] }));
  let qi = 0;
  for (const d of days) {
    let room = d.cap;
    while (room > 0.01 && qi < queue.length) {
      const t = queue[qi];
      const h = Math.min(room, t.left);
      d.slots.push({ id: t.id, title: t.title, skill: t.skill, type: t.type, hours: Math.round(h * 2) / 2 });
      t.left -= h; room -= h;
      if (t.left <= 0.01) qi++;
    }
  }
  return days;
}

export function buildICS(days, startDate = new Date()) {
  const monday = new Date(startDate);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const ev = [];
  days.forEach((d, i) => {
    let start = new Date(monday); start.setDate(monday.getDate() + i); start.setHours(i >= 5 ? 10 : 19, 0, 0, 0);
    d.slots.forEach((s, k) => {
      const end = new Date(start.getTime() + s.hours * 3600000);
      ev.push(['BEGIN:VEVENT', `UID:skyline-${Date.now()}-${i}-${k}@skyline`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`,
        `SUMMARY:${('Skyline · ' + (SKILL_MAP[s.skill]?.name || '') + ': ' + s.title).replace(/[,;]/g, ' ').slice(0, 140)}`, 'END:VEVENT'].join('\r\n'));
      start = end;
    });
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Skyline//Career Roadmap//EN', ...ev, 'END:VCALENDAR'].join('\r\n');
}

/* ---------- achievements ---------- */
export function badges(state, readiness) {
  const st = roadmapStats(state.roadmap);
  const phasesDone = (state.roadmap?.phases || []).filter((p) => p.tasks.every((t) => t.done)).length;
  const ses = state.interview?.sessions || [];
  const days = Object.keys(state.activity || {}).length;
  return [
    { ic: '◎', name: 'First step', desc: 'Built your profile', got: !!state.profile },
    { ic: '✦', name: 'Pathfinder', desc: 'Chose a target career', got: !!state.target },
    { ic: '✓', name: 'Verified', desc: 'Took the skill check', got: !!state.assessment && !state.assessment.skipped },
    { ic: '▦', name: 'Planner', desc: 'Generated a roadmap', got: !!state.roadmap },
    { ic: '▲', name: 'Momentum', desc: 'Completed 5 tasks', got: st.done + (state.archivedDone || 0) >= 5 },
    { ic: '⚑', name: 'Milestone', desc: 'Finished a phase', got: phasesDone >= 1 },
    { ic: '■', name: 'Builder', desc: 'Built a project', got: Object.keys(state.built || {}).length >= 1 },
    { ic: '◆', name: 'Interview-ready', desc: 'Scored 7+ in a mock', got: ses.some((s) => s.score >= 7) },
    { ic: '↻', name: 'Adaptive', desc: 'Re-planned or checked in', got: (state.roadmap?.replans || 0) > 0 || (state.checkins || []).length > 0 },
    { ic: '☀', name: 'Consistent', desc: 'Active on 3 days', got: days >= 3 },
    { ic: '½', name: 'Halfway', desc: 'Readiness 50%+', got: readiness >= 50 },
    { ic: '★', name: 'Job-ready', desc: 'Readiness 85%+', got: readiness >= 85 },
  ];
}

/* ---------- exports ---------- */
export function roadmapMarkdown(state) {
  const rm = state.roadmap;
  const role = ROLE_MAP[state.target];
  const out = [`# ${state.profile.name}'s roadmap to ${role.name}`, '', `${rm.weeks} weeks · ${rm.hours} hrs/week · generated by Skyline`, '', rm.summary || '', ''];
  out.push('| Timeline | Learning focus | Suggested activity |', '|---|---|---|');
  rm.phases.forEach((p) => out.push(`| Weeks ${p.startWeek}–${p.endWeek} | ${p.title} | ${p.activity} |`));
  rm.phases.forEach((p, i) => {
    out.push('', `## Phase ${i + 1}: ${p.title} (weeks ${p.startWeek}–${p.endWeek})`, '', `**Milestone:** ${p.milestone}`, '');
    p.tasks.forEach((t) => out.push(`- [${t.done ? 'x' : ' '}] ${t.title} — *${SKILL_MAP[t.skill]?.name}, ${t.hours}h, ${t.type}*`));
    if (p.resources?.length) out.push('', 'Resources: ' + p.resources.map(([n, u]) => `[${n}](${u})`).join(' · '));
  });
  if (rm.capstone) out.push('', `## Capstone: ${rm.capstone.title}`, '', rm.capstone.desc);
  return out.join('\n');
}

export const JOB_BOARDS = (role) => {
  const q = encodeURIComponent(role.name.replace(/\s*\(.*\)/, ''));
  const slug = role.name.replace(/\s*\(.*\)/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return [
    { name: 'LinkedIn Jobs', desc: 'Internships and entry-level roles across India.', url: `https://www.linkedin.com/jobs/search/?keywords=${q}%20intern&location=India` },
    { name: 'Internshala', desc: 'Student internships with stipends, many remote.', url: `https://internshala.com/internships/keywords-${slug}/` },
    { name: 'Unstop', desc: 'Hackathons, competitions and campus hiring challenges.', url: 'https://unstop.com/internships' },
    { name: 'Naukri', desc: 'Fresher jobs from Indian companies.', url: `https://www.naukri.com/${slug}-jobs` },
    { name: 'Wellfound', desc: 'Startup jobs — great for owning real features early.', url: 'https://wellfound.com/jobs' },
    { name: 'Indeed India', desc: 'Broad job search with salary filters.', url: `https://in.indeed.com/jobs?q=${q}` },
    { name: 'Google Summer of Code', desc: 'Paid open-source mentorship — a standout on any resume.', url: 'https://summerofcode.withgoogle.com/' },
    { name: 'MLH Hackathons', desc: 'Build fast, meet engineers and get noticed.', url: 'https://mlh.io/' },
  ];
};

export const roleProjects = (id) => PROJECTS[id] || [];
export { hoursPerLevel };
