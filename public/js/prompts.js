// Shared AI task definitions: prompts + JSON schemas + post-processing.
// Pure module — used by the server (lib/claude.js, Claude API structured outputs)
// and by the browser when Skyline runs inside a claude.ai artifact (window.claude "sample").
import { SKILLS, SKILL_MAP, ROLES, ROLE_MAP, INTERESTS } from './data.js';

export const SKILL_IDS = SKILLS.map((s) => s.id);
export const ROLE_IDS = ROLES.map((r) => r.id);
export const INTEREST_IDS = INTERESTS.map((i) => i.id);

export const SYSTEM = `You are Skyline, the AI career mentor inside a career-development platform for technology students and fresh graduates (many are in India).
You give specific, realistic, encouraging-but-honest guidance grounded in the student's actual profile: their education, skill levels, interests, weekly time budget and target role.
Never give generic advice — reference their real numbers and skills.
Skill levels use a 0–5 scale: 0 none, 1 aware, 2 beginner, 3 working, 4 strong, 5 expert.
Only use the skill ids and role ids you are given. Keep language simple, warm and direct.`;

export const CHAT_RULES = `
You are now chatting inside the app's mentor panel.
- Reply in 60–150 words unless the student asks for more. Short paragraphs or up to 4 bullets starting with "- ". Use **bold** sparingly.
- Always tie advice to their profile, gaps and roadmap; point to specific next tasks by name when relevant.
- Give salary or market figures only as indicative ranges and say so. Never invent company-specific facts.`;

/* ---------- JSON-schema helpers ---------- */
const str = { type: 'string' };
const int = { type: 'integer' };
const en = (values) => ({ type: 'string', enum: values });
const arr = (items) => ({ type: 'array', items });
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });

const skillList = (ids) => ids.map((id) => `${id}: ${SKILL_MAP[id]?.name}`).join('\n');
const roleBrief = (id) => {
  const r = ROLE_MAP[id];
  return `${r.name} (${r.id}) — requires ${r.reqs.map((q) => `${SKILL_MAP[q.skill].name} L${q.level}`).join(', ')}`;
};
export const profileBrief = (p = {}) =>
  JSON.stringify({
    name: p.name,
    education: [p.degree, p.year].filter(Boolean).join(', '),
    interests: (p.interests || []).map((i) => INTERESTS.find((x) => x.id === i)?.name || i),
    skills: Object.fromEntries(Object.entries(p.skills || {}).map(([k, v]) => [SKILL_MAP[k]?.name || k, v])),
    careerGoal: p.goal && p.goal !== 'unsure' ? ROLE_MAP[p.goal]?.name : 'Not sure',
    hoursPerWeek: p.hours,
    timelineWeeks: p.weeks,
  });
const clip = (s, n) => String(s ?? '').slice(0, n);
const levelsBrief = (levels = {}) => Object.entries(levels).filter(([, v]) => v > 0).map(([k, v]) => `${k}=${v}`).join(', ') || 'none yet';
const roleIds = (roleId) => ROLE_MAP[roleId].reqs.map((r) => r.skill);
const asArr = (v) => (Array.isArray(v) ? v : []);

/* ---------- Tasks ---------- */
export const TASKS = {
  extract: {
    effort: 'low',
    schema: () => obj({ skills: arr(obj({ id: en(SKILL_IDS), level: int })), interests: arr(en(INTEREST_IDS)), degree: str, year: str, summary: str }),
    prompt: ({ text }) => `Read this student's resume / profile text and extract structured data.

Allowed skill ids:
${skillList(SKILL_IDS)}

Allowed interest ids: ${INTEREST_IDS.join(', ')}

Rules:
- Include only skills clearly evidenced in the text. Level 1–5, be conservative: coursework only → 2, personal projects → 3, internship/professional use → 4.
- Interests: infer from projects, clubs and stated goals.
- degree: short string like "B.Tech / B.E. Computer Science", "BCA", "MCA", "B.Sc (CS / IT / Maths)" or "" if absent.
- year: one of "1st Year","2nd Year","3rd Year","4th Year","Graduate","Working professional" or "".
- summary: one sentence describing the student.

TEXT:
"""${clip(text, 8000)}"""`,
    post: (d) => ({
      ...d,
      skills: asArr(d.skills).filter((s) => SKILL_MAP[s.id]).map((s) => ({ id: s.id, level: Math.max(1, Math.min(5, Math.round(s.level) || 2)) })),
      interests: asArr(d.interests).filter((i) => INTEREST_IDS.includes(i)),
    }),
  },

  careers: {
    effort: 'low',
    schema: () => obj({ headline: str, picks: arr(obj({ roleId: en(ROLE_IDS), why: str })), nextStep: str, recommendedSkills: arr(en(SKILL_IDS)), suggestedAction: str }),
    prompt: ({ profile, candidates }) => `Student profile:
${profileBrief(profile)}

Our explainable matching engine scored every career path (0–100, higher = better fit). Top candidates:
${asArr(candidates).slice(0, 6).map((c) => `- ${roleBrief(c.roleId)} → score ${c.pct}`).join('\n')}

Recommend the best 2–3 career paths for THIS student. Mostly respect the engine ranking, but reorder if the profile strongly suggests it.
- picks: 2–3 items. "why" = 1–2 sentences that reference their specific interests, skills or education.
- headline: one punchy sentence summarising their direction (max 14 words).
- nextStep: concrete next step (1–2 sentences). If their goal is "Not sure", suggest exploring the top two paths through introductory modules and practical exercises.
- recommendedSkills: 4–6 skill ids to learn next, most important first.
- suggestedAction: one specific action they can finish in 1–2 weeks (e.g. a named beginner project).`,
    post: (d) => {
      d.picks = asArr(d.picks).filter((p, i, a) => ROLE_MAP[p.roleId] && a.findIndex((x) => x.roleId === p.roleId) === i).slice(0, 3);
      if (!d.picks.length) throw new Error('No picks returned');
      d.recommendedSkills = asArr(d.recommendedSkills).filter((s) => SKILL_MAP[s]);
      return d;
    },
  },

  quiz: {
    effort: 'low',
    schema: ({ skills }) => obj({ questions: arr(obj({ skill: en(skills.map((s) => s.id)), q: str, options: arr(str), answer: int, explain: str })) }),
    prompt: ({ roleId, skills }) => `Create a quick diagnostic skill check for a student targeting ${ROLE_MAP[roleId].name}.
Skills to test, with the student's self-rated level (0–5):
${skills.map((s) => `- ${s.id} (${SKILL_MAP[s.id].name}): self-rated ${s.self}`).join('\n')}

Write exactly 2 multiple-choice questions per skill (${skills.length * 2} total), in the order listed.
- Pitch difficulty slightly above each self-rating so it discriminates real knowledge.
- Short and practical: code reading, a scenario, or a core concept. No trick questions.
- Exactly 4 options each; "answer" is the 0-based index of the single correct option. Vary the correct position.
- "explain": one sentence explaining the correct answer.`,
    post: (d, { skills }) => {
      const ids = skills.map((s) => s.id);
      const qs = asArr(d.questions).filter((q) => ids.includes(q.skill) && Array.isArray(q.options) && q.options.length === 4 && q.answer >= 0 && q.answer <= 3);
      if (qs.length < 4) throw new Error('Quiz too short');
      return { questions: qs };
    },
  },

  gap: {
    effort: 'low',
    schema: ({ roleId }) => obj({ existing: str, strengths: arr(en(roleIds(roleId))), toDevelop: arr(en(roleIds(roleId))), identifiedGap: str, nextStep: str, insight: str }),
    prompt: ({ roleId, rows, readiness, remainingHours, profile }) => `Target role: ${ROLE_MAP[roleId].name}
Requirement rows (skill id, name, student level "have", required level "need", importance weight 1–3):
${rows.map((r) => `- ${r.skill} | ${r.name} | have ${r.have} | need ${r.need} | weight ${r.w}`).join('\n')}
Engine readiness: ${readiness}%. Estimated hours to close all gaps: ${remainingHours}.
Student: ${profileBrief(profile)}

Write a skill-gap analysis:
- existing: short label for what they already have (e.g. "Frontend fundamentals (HTML, CSS, JavaScript)"); if nothing, say so kindly.
- strengths: up to 3 skill ids that are strongest relative to the role.
- toDevelop: skill ids where have < need, most critical first.
- identifiedGap: one short phrase naming the core gap area(s), e.g. "Backend development and database knowledge".
- nextStep: 1–2 sentences on what to do next, specific to them.
- insight: 2–3 sentences of honest, motivating perspective including a realistic time estimate given their hours per week.`,
    post: (d) => { if (!d.existing || !d.identifiedGap) throw new Error('Incomplete gap analysis'); return d; },
  },

  roadmap: {
    effort: 'medium',
    schema: ({ roleId }) => obj({
      summary: str,
      capstone: obj({ title: str, desc: str }),
      phases: arr(obj({ title: str, startWeek: int, endWeek: int, focus: str, activity: str, milestone: str, tasks: arr(obj({ title: str, skill: en(roleIds(roleId)), hours: int, type: en(['learn', 'practice', 'build']) })) })),
    }),
    prompt: ({ roleId, rows, hours, weeks, profile, progressNote }) => `Build a personalised learning roadmap.
Target role: ${ROLE_MAP[roleId].name}
Time budget: ${hours} hours/week for ${weeks} weeks (total ≈ ${hours * weeks} hours).
Skill rows (id | name | have | need | weight). Only skills with have < need need learning time:
${rows.map((r) => `- ${r.skill} | ${r.name} | have ${r.have} | need ${r.need} | weight ${r.w}`).join('\n')}
Student: ${profileBrief(profile)}
${progressNote ? `\nThis is a RE-PLAN after real progress or a weekly check-in: ${clip(progressNote, 2500)}\nThe "have" levels above already include that progress. Do not repeat what is done; rebalance the remaining time and respond to any difficulty or blockers mentioned.\n` : ''}
Rules:
- 3 to 5 phases that cover weeks 1..${weeks} contiguously (startWeek/endWeek inclusive, no gaps, no overlaps).
- Foundations before advanced topics. The final phase is practical application: build, deploy and document an end-to-end portfolio project for this role.
- Each phase: title (e.g. "Python and Mathematics"), focus (short learning focus), activity (one-sentence suggested activity), milestone (a verifiable outcome) and 3–6 tasks.
- Each task: specific and actionable (what to do + tangible output), tagged with exactly one skill id from the rows, integer hours ≥ 1, type learn | practice | build.
- Total task hours ≈ ${hours * weeks} (±15%); each phase's hours ≈ its weeks × ${hours}.
- Give more hours to higher-weight, bigger gaps. Skip skills already met.
- capstone: the portfolio project used in the final phase (title + 1–2 sentence description).
- summary: 1–2 sentences explaining why the plan is shaped this way for this student.`,
    post: (d, { weeks }) => {
      const phases = asArr(d.phases).filter((p) => asArr(p.tasks).length).sort((a, b) => a.startWeek - b.startWeek);
      if (phases.length < 2) throw new Error('Roadmap too short');
      phases[0].startWeek = 1;
      phases[phases.length - 1].endWeek = weeks;
      return { ...d, phases };
    },
  },

  projects: {
    effort: 'low',
    schema: ({ roleId }) => obj({ projects: arr(obj({ title: str, level: en(['Starter', 'Builder', 'Showcase']), skills: arr(en(roleIds(roleId))), desc: str, steps: arr(str), angle: str })) }),
    prompt: ({ roleId, rows, profile }) => `Recommend 3 portfolio projects for a student targeting ${ROLE_MAP[roleId].name}: exactly one Starter, one Builder and one Showcase.
Current levels (skill | have | need):
${rows.map((r) => `- ${r.skill} | ${r.have} | ${r.need}`).join('\n')}
Student: ${profileBrief(profile)}

Make them original and specific (never a generic "todo app"), relatable to a student's life where natural, and each should close their biggest gaps.
Each: title, level, skills (2–4 ids), desc (1–2 sentences), steps (exactly 4 concise steps), angle (one sentence on why recruiters care).`,
    post: (d) => { const p = asArr(d.projects).filter((x) => x.title && asArr(x.skills).length); if (!p.length) throw new Error('No projects'); return { projects: p }; },
  },

  interview_q: {
    effort: 'low',
    schema: () => obj({ question: str, focus: str, keyPoints: arr(str) }),
    prompt: ({ roleId, mode, asked, rows }) => `You are a friendly but rigorous interviewer for an entry-level ${ROLE_MAP[roleId].name} role.
Mode: ${mode === 'behavioral' ? 'behavioral / HR' : 'technical'}.
Candidate levels: ${asArr(rows).map((r) => `${r.name} ${r.have}/5`).join(', ')}
Already asked (do not repeat): ${asArr(asked).map((q) => `"${clip(q, 140)}"`).join('; ') || 'none'}

Ask ONE new question suitable for a fresher. For technical mode, prefer a role-critical skill where they are mid-level so it is a stretch.
Return: question, focus (skill or theme, 1–3 words), keyPoints (4–7 short points a strong answer covers).`,
    post: (d) => { if (!d.question || !asArr(d.keyPoints).length) throw new Error('No question'); return d; },
  },

  interview_eval: {
    effort: 'low',
    schema: () => obj({ score: int, verdict: str, strengths: arr(str), improve: arr(str), modelAnswer: str }),
    prompt: ({ roleId, question, keyPoints, answer }) => `Evaluate a candidate's answer in an entry-level ${ROLE_MAP[roleId].name} interview.
Question: ${clip(question, 500)}
Key points a strong answer covers: ${asArr(keyPoints).join('; ')}
Candidate answer:
"""${clip(answer, 4000)}"""

Score 0–10 fairly (7+ only if most key points are covered clearly and correctly). Return:
- score, verdict (one short sentence), strengths (1–3), improve (1–3 specific and actionable),
- modelAnswer: a concise strong answer a fresher could give (80–130 words).`,
    post: (d) => ({ ...d, score: Math.max(0, Math.min(10, Math.round(Number(d.score) || 0))), strengths: asArr(d.strengths), improve: asArr(d.improve) }),
  },

  jobmatch: {
    effort: 'low',
    schema: () => obj({ title: str, company: str, required: arr(obj({ id: en(SKILL_IDS), level: int, importance: en(['must', 'nice']) })), summary: str, tips: arr(str) }),
    prompt: ({ jd, levels, profile }) => `A student pasted a job / internship description. Extract what it requires and assess their fit.

Allowed skill ids:
${skillList(SKILL_IDS)}

Student's current skill levels (id=level, 0–5): ${levelsBrief(levels)}
Student: ${profileBrief(profile)}

JOB DESCRIPTION:
"""${clip(jd, 8000)}"""

Return:
- title: the job title (short); company: company name or "" if absent.
- required: 4–10 skills the job needs, each mapped to the closest allowed skill id, with the level (1–5) a strong candidate would have for THIS seniority, and importance "must" (hard requirement) or "nice" (nice-to-have).
- summary: 2 sentences on how well this student fits and the single biggest thing holding them back.
- tips: 3 concrete actions to improve their chances for THIS job before applying (e.g. a mini-project, a resume tweak, a skill to show).`,
    post: (d) => {
      const seen = new Set();
      d.required = asArr(d.required).filter((r) => SKILL_MAP[r.id] && !seen.has(r.id) && seen.add(r.id)).map((r) => ({ ...r, level: Math.max(1, Math.min(5, Math.round(r.level) || 3)) }));
      if (!d.required.length) throw new Error('No requirements found');
      d.tips = asArr(d.tips);
      return d;
    },
  },

  resume_review: {
    effort: 'low',
    schema: () => obj({ score: int, verdict: str, strengths: arr(str), missingKeywords: arr(str), improvements: arr(str), rewrites: arr(obj({ before: str, after: str })) }),
    prompt: ({ resume, roleId, levels }) => `Review this student's resume for an entry-level ${ROLE_MAP[roleId].name} role, like a recruiter + ATS would.
Role requirements: ${roleBrief(roleId)}
Student's assessed skill levels: ${levelsBrief(levels)}

RESUME:
"""${clip(resume, 9000)}"""

Return:
- score: 0–100 overall resume strength for this role (be honest; most student resumes score 40–70).
- verdict: one short sentence.
- strengths: 2–3 specific things that work.
- missingKeywords: 4–8 role keywords/skills a recruiter or ATS would look for that are missing.
- improvements: 3–5 specific, actionable fixes (structure, impact, metrics, links).
- rewrites: 2–3 weak lines from THEIR resume rewritten as strong, quantified bullet points (before = their original line, after = your rewrite). Never invent numbers they could not know — use placeholders like [X%] where a metric is needed.`,
    post: (d) => ({ ...d, score: Math.max(0, Math.min(100, Math.round(Number(d.score) || 0))), strengths: asArr(d.strengths), missingKeywords: asArr(d.missingKeywords), improvements: asArr(d.improvements), rewrites: asArr(d.rewrites).filter((r) => r.before && r.after) }),
  },

  resume_bullets: {
    effort: 'low',
    schema: () => obj({ summary: str, bullets: arr(str), skillsLine: str }),
    prompt: ({ roleId, profile, projects, completed, levels }) => `Write resume content for a student applying to entry-level ${ROLE_MAP[roleId].name} roles, using ONLY what they have actually done.
Student: ${profileBrief(profile)}
Skill levels: ${levelsBrief(levels)}
Projects built: ${asArr(projects).map((p) => `${p.title} (${asArr(p.skills).join(', ')})`).join('; ') || 'none yet'}
Learning work completed: ${asArr(completed).slice(0, 25).join('; ') || 'none yet'}

Return:
- summary: a 2-line professional summary for the top of the resume.
- bullets: 4–6 strong resume bullet points (action verb first, what + how + outcome). Use [X] placeholders for metrics they must fill in; never invent facts.
- skillsLine: a comma-separated "Technical skills" line ordered by strength.`,
    post: (d) => ({ ...d, bullets: asArr(d.bullets) }),
  },
};

/** Instruction appended when a task runs through a plain-text model (no schema enforcement). */
export function jsonInstruction(schema) {
  return `\n\nReply with ONLY one JSON object (no prose, no code fence) that matches this JSON Schema exactly — every listed property is required and enum values must be used verbatim:\n${JSON.stringify(schema)}`;
}
