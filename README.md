<div align="center">

# Skyline

### Build your career skyline.

**An AI-powered career development platform that maps a student's skills as a 3D city, measures the gap to their dream tech role, builds an adaptive week-by-week plan to close it, and then gets them ready to apply.**

[![Live demo](https://img.shields.io/badge/Live%20demo-skyline--tan--iota.vercel.app-ff5a1f?style=for-the-badge)](https://skyline-tan-iota.vercel.app)
[![CI](https://github.com/daanialmirza5/skyline-ai-career-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/daanialmirza5/skyline-ai-career-platform/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-171614.svg)](LICENSE)
![Node](https://img.shields.io/badge/Node.js-%E2%89%A518-3c873a)
![three.js](https://img.shields.io/badge/three.js-r160-3048e8)
![Claude](https://img.shields.io/badge/AI-Anthropic%20Claude-d97757)

[**Live app**](https://skyline-tan-iota.vercel.app) ·
[**Demo video**](https://drive.google.com/ADD-YOUR-LINK-HERE) ·
[**Live-AI build on claude.ai**](https://claude.ai/artifact/6QkGMf7w4rwRvZuATLpDSX) ·
[**Screenshots**](#screenshots)

<img src="docs/screenshots/01-home.png" alt="Skyline home page with a 3D clay city where every tower is a skill" width="900">

</div>

> **Try it in one minute:** open the [live app](https://skyline-tan-iota.vercel.app) and click **Try a demo student** to walk the whole journey with the example student from the problem statement.

---

## Contents

- [The problem](#the-problem)
- [Our answer](#our-answer)
- [Screenshots](#screenshots)
- [The journey](#the-journey-9-steps--ai-mentor)
- [What makes it different](#what-makes-it-different)
- [How AI is used](#how-ai-is-used)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [Project structure](#project-structure)
- [Tools, APIs and services](#tools-apis-and-services)
- [Privacy](#privacy)
- [Author](#author)
- [License](#license)

---

## The problem

Students learn from scattered resources, follow generic roadmaps and get unstructured advice. They spend months learning with no clear direction and no way to tell whether they're making real progress toward a job.

## Our answer

Skyline turns *"I don't know what to do"* into a visible, structured path:

> **Where you stand → where you want to go → what to do next → get hired.**

Each skill is a **tower** in a 3D clay city. The target role casts **orange ghost towers** at the height it requires, and the empty space between the two is the skill gap. Every roadmap task a student finishes **makes the matching tower taller in real time**, and readiness, milestones and the plan update with it.

---

## Screenshots

### 3D skill gap: your skyline vs. the role

<img src="docs/screenshots/06-skill-skyline.png" alt="3D skill skyline: blue towers show the student's level, orange ghost towers show what the role needs" width="100%">

### Discover and compare careers

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/03-discover.png" alt="Career orbit: 11 tech careers orbit the student, sized by match"></td>
    <td width="50%"><img src="docs/screenshots/04-compare.png" alt="Side-by-side comparison of two career paths"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Career orbit:</b> the closer and bigger a gem, the better the fit, with an AI explanation of why</sub></td>
    <td align="center"><sub><b>Compare two paths:</b> match, readiness, time to job-ready, demand, salary and shared skills</sub></td>
  </tr>
</table>

### Onboarding and skill check

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/02-onboarding.png" alt="Onboarding card deck with resume skill extraction"></td>
    <td width="50%"><img src="docs/screenshots/05-skill-check.png" alt="Adaptive skill check on 3D flip cards"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Onboarding deck:</b> paste a resume and AI extracts skills and levels</sub></td>
    <td align="center"><sub><b>Skill check:</b> an adaptive quiz turns self-ratings into verified levels</sub></td>
  </tr>
</table>

### Personalised, adaptive roadmap

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/07-roadmap.png" alt="Roadmap phases with tasks and a live mini skyline"></td>
    <td width="50%"><img src="docs/screenshots/08-roadmap-table.png" alt="Roadmap table view: timeline, learning focus, suggested activity, milestone"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Roadmap:</b> ticking a task grows the matching tower live</sub></td>
    <td align="center"><sub><b>Table view:</b> the exact format from the problem statement</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/09-this-week.png" alt="This week planner with calendar export"></td>
    <td width="50%"><img src="docs/screenshots/10-projects.png" alt="Starter, Builder and Showcase project recommendations"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>This week:</b> the next 10 hours scheduled, exportable to a calendar</sub></td>
    <td align="center"><sub><b>Projects:</b> tagged with the gaps each one closes</sub></td>
  </tr>
</table>

### Progress, interview prep and opportunities

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/11-progress.png" alt="Progress dashboard: readiness, tasks, streak, XP and readiness over time"></td>
    <td width="50%"><img src="docs/screenshots/12-checkin-achievements.png" alt="Weekly check-in, achievements and shareable Skyline card"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Progress:</b> readiness over time, skill growth, streaks and milestones</sub></td>
    <td align="center"><sub><b>Weekly check-in</b> that re-plans the roadmap, plus 12 achievements and a share card</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/13-interview.png" alt="AI mock interview with a score out of 10"></td>
    <td width="50%"><img src="docs/screenshots/14-job-match.png" alt="Job post match against verified skill levels"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Mock interview:</b> role-specific questions scored out of 10</sub></td>
    <td align="center"><sub><b>Job match:</b> paste any post and see exactly how you match</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/15-resume-review.png" alt="Resume review with score, strengths and fixes"></td>
    <td width="50%"><img src="docs/screenshots/16-mentor.png" alt="AI mentor chat that knows the student's journey"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Resume review:</b> an ATS-style score with concrete fixes</sub></td>
    <td align="center"><sub><b>AI mentor:</b> a chat that can see the profile, gaps and plan</sub></td>
  </tr>
</table>

### Works on phones

<p align="center">
  <img src="docs/screenshots/17-mobile-skyline.png" alt="Skill skyline on a phone" width="260">
  &nbsp;&nbsp;
  <img src="docs/screenshots/18-mobile-roadmap.png" alt="Roadmap on a phone" width="260">
</p>

---

## The journey (9 steps + AI mentor)

| # | Step | What happens | Hackathon requirement |
|---|------|--------------|-----------------------|
| 01 | **Profile** | A five-card 3D onboarding deck: education, interests, skills (self-rated 1–5), goal, weekly hours and timeline. **Paste a resume and AI extracts the skills.** | User onboarding |
| 02 | **Discover paths** | All 11 tech careers **orbit the student in 3D**. The closer and bigger a gem, the better the match. AI explains *why* each path fits. **Compare two paths** side by side (match, readiness, time to job-ready, demand, salary, shared skills). | Discover career paths |
| 03 | **Skill check** | A three-minute adaptive quiz on 3D flip cards. Claude writes questions pitched slightly above the student's self-rating, and the result is a **verified level** (40% self-rating + 60% quiz). | Assess skills |
| 04 | **Skill gap · 3D** | The **3D Skill Skyline**: solid towers show the student's level and ghost towers show what the role needs. Gaps are ranked by priority (gap × importance), with readiness, hours to close and an AI gap analysis. | Identify skill gaps |
| 05 | **Roadmap** | An AI plan that fits the student's exact hours per week and timeline: phases, concrete tasks, milestones, free resources and a capstone. Includes a **This week** schedule (with `.ics` calendar export), a **live mini-skyline**, a **"What if?" pace slider**, **Adapt my plan**, a table view and Markdown export. | Personalised roadmap |
| 06 | **Projects** | AI-designed Starter / Builder / Showcase projects tagged with the gaps each one closes. "Mark as built" raises skill levels; "Add to roadmap" turns build steps into tasks. | Project recommendations |
| 07 | **Progress** | Readiness over time, skill growth, streaks, XP and levels, activity heatmap, milestones, **12 achievements**, a **weekly check-in that re-plans the roadmap**, a **shareable Skyline card (PNG)** and **backup / restore**. | Progress tracking |
| 08 | **Interview prep** | An AI mock interviewer asks role-specific technical or behavioural questions, **scores each answer out of 10** and shows a model answer, alongside role-specific career guidance. | Prepare for opportunities |
| 09 | **Opportunities** | **Job match:** paste any job post and see a match % against verified levels, with missing skills addable to the roadmap in one click. **Resume review:** an ATS-style score, missing keywords and rewritten bullets. **Resume builder:** bullets written only from completed work. **Where to apply:** curated job boards and a strategy based on readiness. | Prepare for opportunities · Career guidance |
| ✦ | **AI mentor** | A streaming chat mentor that can see the student's profile, gaps, roadmap and progress. | AI integration |

The sample inputs and outputs in the problem statement work end to end. The demo student is Example 1 (B.Tech CSE, 2nd year, interested in AI and problem solving, knows Python and basic maths, unsure of goal). It produces **AI/ML Engineer + Data Scientist** as recommendations and a 12-week, 10-hours-per-week roadmap in the exact *Timeline · Learning Focus · Suggested Activity* format (click **Table view**).

---

## What makes it different

1. **The skill gap is something you see.** The 3D Skill Skyline replaces a table of numbers.
2. **The plan reacts as you work.** Every task completed, project built or job-match gap added updates one shared skill model, and the 3D towers grow immediately.
3. **Adaptive by design.** *Adapt my plan*, the *What if?* pace slider and the **weekly check-in** (actual hours, how it felt, blockers) send real progress back to Claude, which rebuilds the remaining weeks.
4. **Hybrid intelligence.** An explainable engine computes the numbers (match %, gap priority, readiness, hours to close) and Claude reasons on top of them. The AI stays grounded in real figures, and **every feature still works offline**.
5. **From learning to hiring.** Job-post matching, resume review and resume building close the loop to a real application.
6. **Verified, not assumed.** An AI-generated skill check replaces self-reported guesses before any plan is made.

---

## How AI is used

Skyline uses **Anthropic Claude** in one of three modes, chosen automatically:

| Mode | When | How |
|---|---|---|
| **Claude API** | The server has `ANTHROPIC_API_KEY` | `claude-opus-5-5` with **structured outputs**: every response must match a JSON schema whose skill and role fields are restricted to valid IDs. The mentor chat streams. Server-side refusal fallback is enabled. |
| **Claude via claude.ai** | Opened as a claude.ai artifact | The same prompts run through the viewer's own Claude account (`window.claude` *sample* capability) and are parsed and validated in the browser. |
| **Local engine** | No AI reachable | Deterministic, explainable algorithms answer every feature. |

| Feature | What Claude does | Grounding passed in | Offline fallback |
|---|---|---|---|
| Resume reader | Extracts skills with levels, interests, degree and year | Allowed skill and interest IDs | Keyword and synonym matcher |
| Career recommendation | Picks 2–3 paths with a personal *why*, next step, skills and an action | Engine match scores for all 11 roles | Rule-based insight |
| Skill check | Writes 8 MCQs pitched above the student's self-rating | Top-weighted role skills | Curated 58-question bank |
| Gap analysis | Existing skills, skills to develop, the main gap and next step | Per-skill have / need / weight, readiness, hours | Category-based analysis |
| Roadmap and re-plans | 3–5 contiguous phases, tasks tagged to skills, hours that fit the budget | Gap rows, hours per week, weeks, progress and check-in notes | Priority-weighted planner |
| Projects | Three original projects that close the student's gaps | Levels, gaps, interests | 33-project curated library |
| Mock interview | Asks a question, then scores the answer 0–10 with feedback and a model answer | Role, levels, questions already asked | Key-point coverage grader |
| Job match | Maps a job post's requirements to skills, levels and must-have / nice-to-have | The student's verified levels | Keyword extraction |
| Resume review | Score out of 100, missing keywords, fixes, rewritten bullets | Role requirements, levels | Keyword, verb and metric heuristics |
| Resume builder | Summary, bullets and a skills line from completed work only | Built projects, completed tasks | Templates |
| Mentor chat | Streaming conversational guidance | Full profile, roadmap and progress | Intent-based local mentor |

Every AI result carries a badge (**Claude** or **Local engine**) so it is always clear what produced it.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Vanilla JS views + three.js 3D scenes]
    ENG[Explainable engine<br/>matching · gap · planner · grader · job match]
    P[Shared prompts + JSON schemas]
    LS[(localStorage<br/>profile & progress)]
    UI <--> ENG
    UI <--> LS
  end
  subgraph Server [Node.js · Express on Vercel]
    API["/api/ai · /api/chat · /api/status"]
  end
  UI -- task + grounded numbers --> API
  API -- structured outputs / streaming --> CLAUDE[(Anthropic Claude API<br/>claude-opus-5-5)]
  P -. claude.ai artifact mode .-> VIEWER[(Claude via viewer account)]
  ENG -. fallback .-> UI
```

- **Frontend:** no build step. ES modules, [three.js](https://threejs.org/) r160 for the clay-style 3D scenes, CSS 3D transforms for the card deck, flip cards, extruded slabs and tilt, and a 2D canvas for the share card.
- **Backend:** Express (Vercel zero-config). Keeps the API key on the server, validates tasks, rate-limits requests (40/min per IP) and streams the mentor chat.
- **State:** stored in the student's browser with JSON backup and restore. No account needed.

---

## Getting started

**Requirements:** Node.js 18 or later.

```bash
git clone https://github.com/daanialmirza5/skyline-ai-career-platform.git
cd skyline-ai-career-platform
npm install
cp .env.example .env        # optional: add ANTHROPIC_API_KEY for live Claude
npm start                   # → http://localhost:3000
```

Without a key, the app runs end to end on the built-in local engine.

| Script | What it does |
|---|---|
| `npm start` | Starts the Express server on `PORT` (default 3000) |
| `npm run dev` | Same, restarting on file changes |
| `npm run build:artifact` | Builds `dist/artifact/index.html`, a single self-contained page for claude.ai |

| Environment variable | Required | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | No | Enables live Claude. Without it, the local engine answers. |
| `CLAUDE_MODEL` | No | Overrides the model (default `claude-opus-5-5`) |
| `PORT` | No | Server port (default `3000`) |

---

## Deployment

- **Vercel:** `vercel deploy --prod`. Express is auto-detected and `public/` is served from the CDN. Add `ANTHROPIC_API_KEY` under *Project → Settings → Environment Variables* and redeploy to switch on live Claude.
- **Render / Railway:** create a web service with build command `npm install`, start command `npm start` and the `ANTHROPIC_API_KEY` environment variable.
- **claude.ai artifact:** `npm run build:artifact`, then publish `dist/artifact/index.html`.

Continuous integration runs on every push: dependency install, a syntax check of every module, the artifact build and a server smoke test.

---

## Project structure

```
├── server.js                    Express app (local server + Vercel entrypoint)
├── lib/
│   ├── claude.js                Claude API calls: structured outputs, streaming, refusal fallback
│   └── handlers.js              HTTP handlers, rate limiting, error mapping
├── scripts/
│   └── build-artifact.mjs       Single-file build for claude.ai
├── public/
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── data.js              Knowledge graph: 29 skills, 11 roles, 33 projects, 58 quiz Qs, interview bank
│       ├── engine.js            Matching, gap analysis, planner, adaptivity, grading
│       ├── extras.js            Job match, resume review, compare, week planner, achievements, exports
│       ├── prompts.js           Shared AI prompts + JSON schemas (server and browser)
│       ├── ai.js                AI client: Claude API / claude.ai viewer / local engine
│       ├── scenes.js            three.js: hero city, career orbit, skill skyline
│       ├── share.js             Shareable Skyline card (canvas)
│       ├── store.js, ui.js, app.js
│       └── views/               home · onboard · discover · assess · skyline · roadmap
│                                projects · progress · interview · opportunities
├── docs/
│   ├── screenshots/             Product screenshots used in this README
│   └── DEMO_SCRIPT.md           Timed walkthrough for the demo video
└── .github/workflows/ci.yml     Build check
```

---

## Tools, APIs and services

| Tool | Use |
|---|---|
| **Anthropic Claude API** (`claude-opus-5-5`, via `@anthropic-ai/sdk`) | All AI features: structured outputs, streaming, refusal fallback |
| **claude.ai artifact runtime** (`sample`, `downloads`) | Live-AI build hosted on claude.ai |
| **three.js** r160 (jsDelivr CDN; bundled for the artifact build) | 3D scenes |
| **Express**, **dotenv**, **esbuild** | Server and single-file build |
| **Vercel** | Hosting |
| **GitHub Actions** | Continuous integration |
| **Google Fonts**: Instrument Serif, Geist, Geist Mono | Typography |
| **Claude Code** (AI coding assistant) | Used during development |

Learning resources and job boards link to external free sites. Salary bands are **indicative entry-level ranges for India** and are labelled that way in the app.

## Privacy

The profile and progress stay in the student's browser. Only the details needed for a request are sent to Claude, and the API key never reaches the browser.

---

## Author

**Daanial Baig** · [@daanialmirza5](https://github.com/daanialmirza5)

Designed and built for the UnsaidTalks *AI-Powered Career Development Platform* hackathon.

## License

Released under the [MIT License](LICENSE).
