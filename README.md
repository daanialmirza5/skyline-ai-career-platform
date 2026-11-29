# Skyline: build your career skyline

**An AI-powered career development platform that shows a student's skills as a 3D city, measures the gap to their dream tech role, and builds an adaptive week-by-week plan to close it.**

> 🎥 **Demo video:** [Watch the working demo on Google Drive](https://drive.google.com/ADD-YOUR-LINK-HERE)
> 🌐 **Live app:** [skyline.example.app](https://ADD-YOUR-HOSTED-LINK-HERE) *(optional)*

---

## The problem

Students learn from scattered resources, follow generic roadmaps and get unstructured advice. They spend months learning with no clear direction and no way to tell whether they're making real progress.

## Our answer

Skyline turns *"I don't know what to do"* into a visible, structured path:

> **Where you stand → where you want to go → what to do next.**

Each skill is a **tower** in a 3D clay city. Your target role casts **orange ghost towers** at the height it requires. The empty space between the two is your skill gap. Each roadmap task you finish **makes the matching tower taller in real time**, and readiness, milestones and the plan update with it.

---

## The journey (8 steps)

| # | Step | What happens | Hackathon requirement |
|---|------|--------------|-----------------------|
| 01 | **Profile** | 5-card 3D onboarding deck: education, interests, skills (self-rated 1–5), goal, weekly hours and timeline. **Paste a resume and AI extracts the skills.** | User onboarding |
| 02 | **Discover paths** | All 11 tech careers **orbit you in 3D**. The closer and bigger a gem, the better the match. AI explains *why* each path fits you and gives a next step, recommended skills and a suggested action. | Discover career paths · Career exploration |
| 03 | **Skill check** | A 3-minute adaptive quiz on 3D flip cards. Claude writes questions pitched slightly above the student's self-rating, and the result is a **verified level** (40% self-rating + 60% quiz). | Assess skills · Skill assessment |
| 04 | **Skill gap · 3D** | The **3D Skill Skyline**: solid towers show your level and ghost towers show what the role needs. Gaps are ranked by priority (gap × importance), with a readiness score and an AI gap analysis (existing skills, skills to develop, identified gap, next step). | Identify skill gaps · AI skill gap analysis |
| 05 | **Roadmap** | An AI-generated plan that fits the student's exact hours per week and timeline: phases, concrete tasks (learn / practice / build), milestones, free resources and a capstone. Includes a **live mini-skyline**, a **"What if?" time slider** and **"Adapt my plan"** re-planning. | Personalised roadmap |
| 06 | **Projects** | AI-designed Starter / Builder / Showcase projects tagged with the gaps each one closes. "Mark as built" raises your skills; "Add to roadmap" turns the build steps into tasks. | Project recommendations |
| 07 | **Progress** | Readiness over time, skill growth (start → gained → target), streaks, XP and levels, activity heatmap, milestones and the next best action. | Progress tracking |
| 08 | **Interview prep** | An AI mock interviewer asks role-specific technical or behavioral questions, **scores your answer out of 10**, lists strengths and improvements, and shows a model answer. Includes role-specific career guidance and prep resources. | Prepare for opportunities |
| ✦ | **AI mentor** | A streaming chat mentor that can see your profile, gaps, roadmap and progress. "What should I do today?" gets a real, specific answer. | AI integration |

The sample inputs and outputs in the problem statement work end to end. The **"Try a demo student"** button loads Example 1 (B.Tech CSE, 2nd year, interested in AI and problem solving, knows Python and basic maths, unsure of goal). It produces **AI/ML Engineer + Data Scientist** as recommended paths and a 12-week, 10-hours/week roadmap in the same *Timeline · Learning Focus · Suggested Activity* format (click **Table view**).

---

## What's new here

1. **3D Skill Skyline.** The gap analysis is something you *see* in 3D, not a table. Requirements you've met turn the tower ink-black.
2. **The plan reacts as you work.** Each completed task raises its skill level in proportion to the hours invested, re-scores readiness and grows the tower immediately.
3. **Adaptive re-planning.** *"Adapt my plan"* sends your real progress (done vs. expected, the current week) back to Claude, which rebuilds the remaining weeks. The *What if?* slider re-plans the roadmap at a new weekly pace.
4. **Hybrid intelligence.** An explainable scoring engine produces the numbers (match %, gap priority, readiness, hours to close). Claude reasons on top of those numbers to personalise everything. The AI stays grounded in real figures, and the app **keeps working offline** if the AI is unavailable.
5. **Verified, not assumed.** The AI-generated skill check replaces self-reported guesses with verified levels before any plan is made.
6. **Proof over knowledge.** Projects and mock interviews feed back into the same skill model as the roadmap.

---

## How AI is used

All AI calls go through **Anthropic's Claude API** (`claude-opus-5-5`) using **structured outputs**: every response must match a JSON schema whose skill and role fields are limited to valid IDs, so the UI never breaks on a malformed answer.

| Feature | What Claude does | Grounding passed in | Offline fallback |
|---|---|---|---|
| Resume reader | Extracts skills (with levels), interests, degree and year from free text | Allowed skill and interest IDs | Keyword and synonym matcher |
| Career recommendation | Picks 2–3 paths, writes a personal *why*, a next step, recommended skills and an action | Engine match scores for all 11 roles | Rule-based insight |
| Skill check | Writes 8 MCQs pitched above the student's self-rating, with explanations | Top-weighted role skills | Curated 58-question bank |
| Gap analysis | Existing skills, skills to develop, identified gap, next step, honest insight | Per-skill have/need/weight, readiness, hours to close | Category-based analysis |
| Roadmap | 3–5 contiguous phases with tasks tagged to skills, hours that sum to the budget, milestones and a capstone | Gap rows, hours/week, weeks, progress note on re-plans | Priority-weighted planner |
| Projects | 3 original projects (Starter/Builder/Showcase) that close the student's gaps | Levels, gaps, interests | 33-project curated library |
| Mock interview | Asks a level-appropriate question, then scores the answer 0–10 with feedback and a model answer | Role, levels, previously asked questions | Key-point coverage grader |
| Mentor chat | Streaming conversational guidance | Full context: profile, gaps, roadmap, next tasks, projects, interview average | Intent-based local mentor |

Each AI result shows a badge (**Claude Opus 5.5** or **Local engine**) so it's always clear what generated it.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Vanilla JS views + three.js 3D scenes]
    ENG[Explainable engine<br/>matching · gap · planner · grader]
    LS[(localStorage<br/>profile & progress)]
    UI <--> ENG
    UI <--> LS
  end
  subgraph Server [Node.js · Express / Vercel functions]
    API["/api/ai · /api/chat · /api/status"]
  end
  UI -- task + grounded numbers --> API
  API -- structured outputs / streaming --> CLAUDE[(Anthropic Claude API<br/>claude-opus-5-5)]
  ENG -. fallback if AI unavailable .-> UI
```

- **Frontend:** no build step. ES modules, [three.js](https://threejs.org/) (r160) for the clay-style 3D scenes, CSS 3D transforms for the card deck, flip cards, extruded slabs and tilt.
- **Backend:** a small Express server (or Vercel serverless functions) that keeps the API key on the server, validates tasks, rate-limits requests and streams the mentor chat.
- **State:** stored in the student's browser (localStorage). No account needed.

---

## Run it locally

**Requirements:** Node.js 18+

```bash
git clone <your-repo-url>
cd skyline
npm install
cp .env.example .env        # then paste your key into .env
npm start                   # → http://localhost:3000
```

Get an API key at [console.anthropic.com](https://console.anthropic.com/) and set `ANTHROPIC_API_KEY` in `.env`.

> **No key?** The app still runs end to end on the built-in local engine. The rail shows *"Local engine · offline AI"* and every feature still works, so evaluators can always test it.

## Deploy

**Render / Railway (simplest):** create a *Web Service* from the repo with build command `npm install`, start command `npm start`, and environment variable `ANTHROPIC_API_KEY`.

**Vercel:** import the repo and add `ANTHROPIC_API_KEY` in Project → Settings → Environment Variables. `vercel.json` serves `public/` as static files and `api/*.js` as serverless functions.

---

## Project structure

```
skyline/
├── server.js              Express server (static + API)
├── api/                   Vercel serverless entry points
├── lib/
│   ├── claude.js          Claude prompts, JSON schemas, structured outputs, streaming
│   └── handlers.js        Shared HTTP handlers, rate limiting, error mapping
└── public/
    ├── index.html
    ├── css/style.css      Design system: paper, ink and signal orange; extruded 3D UI
    └── js/
        ├── data.js        Knowledge graph: 29 skills, 11 roles, projects, quizzes, interview bank
        ├── engine.js      Explainable engine: matching, gap, planner, adaptivity, grading
        ├── scenes.js      three.js scenes: hero city, career orbit, skill skyline
        ├── ai.js          AI client with automatic fallback
        ├── store.js       Persistent state, streaks, readiness history
        ├── app.js         Router, journey rail, mentor chat
        └── views/         home · onboard · discover · assess · skyline · roadmap · projects · progress · interview
```

---

## Tools, APIs and third-party services

| Tool | Use |
|---|---|
| **Anthropic Claude API**, model `claude-opus-5-5`, via `@anthropic-ai/sdk` | All AI features: structured outputs, streaming chat, server-side refusal fallback |
| **three.js** r160 (loaded from jsDelivr CDN) | 3D scenes |
| **Express**, **dotenv** | Server |
| **Google Fonts**: Instrument Serif, Geist, Geist Mono | Typography |
| **Claude Code** (AI coding assistant) | Used during development |

Learning resources linked in roadmaps (MDN, Kaggle Learn, freeCodeCamp, official docs and so on) are free third-party sites. Salary bands are **indicative entry-level ranges for India** and are labelled that way in the app.

## Privacy

The profile and progress stay in the student's browser. Only the details needed for a request (skills, levels, goals) are sent to the Claude API to generate recommendations. The API key never reaches the browser.

## License

MIT
