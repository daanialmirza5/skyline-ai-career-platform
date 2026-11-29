# Skyline: build your career skyline

**An AI-powered career development platform that shows a student's skills as a 3D city, measures the gap to their dream tech role, builds an adaptive week-by-week plan to close it, and then gets them ready to apply.**

> 🌐 **Live app:** **https://skyline-tan-iota.vercel.app**
> 🎥 **Demo video:** [Watch the working demo on Google Drive](https://drive.google.com/ADD-YOUR-LINK-HERE)
> ✦ **Live-AI build on claude.ai:** https://claude.ai/artifact/6QkGMf7w4rwRvZuATLpDSX (runs Claude through the viewer's own Claude account)

Click **"Try a demo student"** on the home page to walk the whole journey in about a minute.

---

## The problem

Students learn from scattered resources, follow generic roadmaps and get unstructured advice. They spend months learning with no clear direction and no way to tell whether they're making real progress.

## Our answer

Skyline turns *"I don't know what to do"* into a visible, structured path:

> **Where you stand → where you want to go → what to do next → get hired.**

Each skill is a **tower** in a 3D clay city. Your target role casts **orange ghost towers** at the height it requires. The empty space between the two is your skill gap. Each roadmap task you finish **makes the matching tower taller in real time**, and readiness, milestones and the plan update with it.

---

## The journey (9 steps + AI mentor)

| # | Step | What happens | Hackathon requirement |
|---|------|--------------|-----------------------|
| 01 | **Profile** | 5-card 3D onboarding deck: education, interests, skills (self-rated 1–5), goal, weekly hours and timeline. **Paste a resume and AI extracts the skills.** | User onboarding |
| 02 | **Discover paths** | All 11 tech careers **orbit you in 3D**. The closer and bigger a gem, the better the match. AI explains *why* each path fits you. **Compare two paths** side by side (match, readiness, time to job-ready, demand, salary, shared skills). | Discover career paths |
| 03 | **Skill check** | A 3-minute adaptive quiz on 3D flip cards. Claude writes questions pitched slightly above the student's self-rating, and the result is a **verified level** (40% self + 60% quiz). | Assess skills |
| 04 | **Skill gap · 3D** | The **3D Skill Skyline**: solid towers show your level and ghost towers show what the role needs. Gaps are ranked by priority (gap × importance), with readiness, hours to close and an AI gap analysis. | Identify skill gaps |
| 05 | **Roadmap** | An AI plan that fits your exact hours per week and timeline: phases, concrete tasks, milestones, free resources and a capstone. Includes a **This week** schedule (with a calendar `.ics` export), a **live mini-skyline**, a **"What if?" pace slider**, **Adapt my plan**, a table view and a Markdown export. | Personalised roadmap |
| 06 | **Projects** | AI-designed Starter / Builder / Showcase projects tagged with the gaps each one closes. "Mark as built" raises your skills; "Add to roadmap" turns the build steps into tasks. | Project recommendations |
| 07 | **Progress** | Readiness over time, skill growth, streaks, XP and levels, activity heatmap, milestones, **12 achievements**, a **weekly check-in that re-plans your roadmap**, a **shareable Skyline card (PNG)** and **backup / restore**. | Progress tracking |
| 08 | **Interview prep** | An AI mock interviewer asks role-specific technical or behavioral questions, **scores your answer out of 10** and shows a model answer, alongside role-specific career guidance. | Prepare for opportunities |
| 09 | **Opportunities** | **Job match:** paste any job post and see a match % against your verified levels, with missing skills addable to your roadmap in one click. **Resume review:** an ATS-style score, missing keywords and rewritten bullets. **Resume builder:** bullets written from work you've actually done. **Where to apply:** curated boards, with a strategy based on your readiness. | Prepare for opportunities · Career guidance |
| ✦ | **AI mentor** | A streaming chat mentor that can see your profile, gaps, roadmap and progress. | AI integration |

The sample inputs and outputs in the problem statement work end to end. The demo student is Example 1 (B.Tech CSE, 2nd year, interested in AI and problem solving, knows Python and basic maths, unsure of goal). It produces **AI/ML Engineer + Data Scientist** as recommendations and a 12-week, 10-hours/week roadmap in the exact *Timeline · Learning Focus · Suggested Activity* format (click **Table view**).

---

## What's new here

1. **3D Skill Skyline.** The gap analysis is something you *see*, not a table.
2. **The plan reacts as you work.** Each task completed, project built or job-match gap added updates one shared skill model, and the 3D towers grow immediately.
3. **Adaptive by design.** *Adapt my plan*, the *What if?* pace slider and the **weekly check-in** (actual hours, how it felt, blockers) all send real progress back to Claude, which rebuilds the remaining weeks.
4. **Hybrid intelligence.** An explainable engine produces the numbers (match %, gap priority, readiness, hours to close). Claude reasons on top of those numbers. The AI stays grounded in real figures, and **every feature still works offline**.
5. **From learning to hiring.** The journey doesn't stop at a roadmap: job-post matching, resume review and resume building close the loop to a real application.
6. **Verified, not assumed.** An AI-generated skill check replaces self-reported guesses before any plan is made.

---

## How AI is used

Skyline uses **Anthropic Claude** in one of three modes, chosen automatically:

| Mode | When | How |
|---|---|---|
| **Claude API** | The server has `ANTHROPIC_API_KEY` | `claude-opus-5-5` with **structured outputs**: every response must match a JSON schema whose skill and role fields are limited to valid IDs. The mentor chat streams. Server-side refusal fallback is enabled. |
| **Claude via claude.ai** | Opened as a claude.ai artifact | The same prompts run through the viewer's Claude account (`window.claude` *sample* capability) and are parsed and validated in the browser |
| **Local engine** | No AI reachable | Deterministic, explainable algorithms answer every feature |

| Feature | What Claude does | Grounding passed in | Offline fallback |
|---|---|---|---|
| Resume reader (onboarding) | Extracts skills with levels, interests, degree and year | Allowed skill and interest IDs | Keyword and synonym matcher |
| Career recommendation | Picks 2–3 paths, a personal *why*, next step, skills and an action | Engine match scores for all 11 roles | Rule-based insight |
| Skill check | Writes 8 MCQs pitched above the student's self-rating | Top-weighted role skills | Curated 58-question bank |
| Gap analysis | Existing skills, skills to develop, identified gap, next step | Per-skill have/need/weight, readiness, hours | Category-based analysis |
| Roadmap and re-plans | 3–5 contiguous phases, tasks tagged to skills, hours that fit the budget | Gap rows, hours/week, weeks, progress and check-in notes | Priority-weighted planner |
| Projects | 3 original projects that close the student's gaps | Levels, gaps, interests | 33-project curated library |
| Mock interview | Asks a question, then scores the answer 0–10 with feedback and a model answer | Role, levels, questions already asked | Key-point coverage grader |
| Job match | Maps a job post's requirements to skills, levels and must/nice | The student's verified levels | Keyword extraction |
| Resume review | Score out of 100, missing keywords, fixes, rewritten bullets | Role requirements, levels | Keyword, verb and metric heuristics |
| Resume builder | Summary, bullets and a skills line from completed work only | Built projects, completed tasks | Templates |
| Mentor chat | Streaming conversational guidance | Full profile, roadmap and progress context | Intent-based local mentor |

Each AI result shows a badge (**Claude** or **Local engine**) so it's always clear what generated it.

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

- **Frontend:** no build step for the web app. ES modules, [three.js](https://threejs.org/) r160 for the clay-style 3D scenes, CSS 3D transforms for the card deck, flip cards, extruded slabs and tilt, and a 2D canvas for the share card.
- **Backend:** Express (Vercel zero-config). Keeps the API key on the server, validates tasks, rate-limits requests and streams the mentor chat.
- **State:** stored in the student's browser, with JSON backup and restore. No account needed.

---

## Run it locally

**Requirements:** Node.js 18+

```bash
git clone https://github.com/daanialmirza5/skyline-ai-career-platform.git
cd skyline-ai-career-platform
npm install
cp .env.example .env        # optional: add ANTHROPIC_API_KEY for live Claude
npm start                   # → http://localhost:3000
```

Without a key the app still runs end to end on the built-in local engine.

### Deploy

- **Vercel:** `vercel deploy --prod` (Express is auto-detected; `public/` is served from the CDN). Add `ANTHROPIC_API_KEY` under Project → Settings → Environment Variables and redeploy to switch on live Claude.
- **Render / Railway:** create a web service with build command `npm install`, start command `npm start` and env var `ANTHROPIC_API_KEY`.
- **claude.ai artifact build:** `npm run build:artifact` creates `dist/artifact/index.html`, a single self-contained page.

---

## Project structure

```
├── server.js                Express app (local server + Vercel entrypoint)
├── lib/
│   ├── claude.js            Claude API calls: structured outputs, streaming, refusal fallback
│   └── handlers.js          HTTP handlers, rate limiting, error mapping
├── scripts/build-artifact.mjs   Single-file build for claude.ai
└── public/
    ├── index.html, css/style.css
    └── js/
        ├── data.js          Knowledge graph: 29 skills, 11 roles, 33 projects, 58 quiz Qs, interview bank
        ├── engine.js        Matching, gap analysis, planner, adaptivity, grading
        ├── extras.js        Job match, resume review, compare, week planner, achievements, exports
        ├── prompts.js       Shared AI prompts + JSON schemas (server and browser)
        ├── ai.js            AI client: Claude API / claude.ai viewer / local engine
        ├── scenes.js        three.js: hero city, career orbit, skill skyline
        ├── share.js         Shareable Skyline card (canvas)
        ├── store.js, ui.js, app.js
        └── views/           home · onboard · discover · assess · skyline · roadmap · projects · progress · interview · opportunities
```

---

## Tools, APIs and third-party services

| Tool | Use |
|---|---|
| **Anthropic Claude API**, `claude-opus-5-5`, via `@anthropic-ai/sdk` | All AI features (structured outputs, streaming, refusal fallback) |
| **claude.ai artifact runtime** (`sample`, `downloads`) | Live-AI build hosted on claude.ai |
| **three.js** r160 (jsDelivr CDN; bundled for the artifact build) | 3D scenes |
| **Express**, **dotenv**, **esbuild** | Server and single-file build |
| **Vercel** | Hosting |
| **Google Fonts**: Instrument Serif, Geist, Geist Mono | Typography |
| **Claude Code** (AI coding assistant) | Used during development |

Learning resources and job boards are external free sites. Salary bands are **indicative entry-level ranges for India** and are labelled that way in the app.

## Privacy

The profile and progress stay in the student's browser. Only the details needed for a request are sent to Claude. The API key never reaches the browser.

## License

MIT
