# Demo recording script (about 4 minutes)

Before you record:
- Put `ANTHROPIC_API_KEY` in `.env` and run `npm start`. The rail should show the green **Claude Opus 5.5 · live** pill.
- Open http://localhost:3000 in a full-screen browser at 100% zoom.
- If you've used the app before, click **Reset my journey** (bottom of the rail) first.
- AI steps take a few seconds each. Keep talking over the rising-cubes loader.

| Time | On screen | What to say (suggested) |
|---|---|---|
| 0:00 | **Home.** Move the mouse so the 3D city tilts | "Students learn from scattered resources with no clear direction. Skyline gives every student a career companion. Every tower here is a skill." |
| 0:15 | **Start mapping** → onboarding deck. Type a name, pick interests | "Onboarding is a 3D card deck: education, interests, skills, goal, and how much time you actually have." |
| 0:30 | Skills card: paste 2–3 resume lines → **Read it with AI** | "Or just paste your resume. Claude reads it and fills in your skills and levels." |
| 0:45 | Go back to **Home** → **Try a demo student** | "Let's use the exact student from the problem statement: second-year B.Tech, likes AI and problem solving, knows Python and basic maths, not sure of a goal." |
| 0:55 | **Discover.** Drag the orbit, click a gem | "Every career orbits the student. Closer and bigger means a better fit. Our engine scores the match, and Claude explains why: AI/ML Engineer and Data Scientist, with a next step, the skills to learn and a first project." |
| 1:25 | **Choose →** → **Start the check**, answer 2–3 questions | "Self-ratings are guesses, so Claude writes a three-minute skill check pitched just above the student's level. The cards flip to show the answer." |
| 1:50 | Results table → **See my skyline in 3D** | "Now we have verified levels." |
| 2:00 | **Skill Skyline.** Drag to orbit | "This is the skill gap in 3D. Blue towers are your level, orange ghosts are what the role needs, and the space between them is the gap. On the right: readiness, the AI gap analysis, and every gap ranked by priority." |
| 2:30 | **Generate my roadmap** | "Claude builds a plan that fits exactly 10 hours a week for 12 weeks: phases, concrete tasks, milestones and free resources." |
| 2:50 | Click **Table view**, then tick 2–3 tasks and watch the mini skyline | "Here it is in the format from the problem statement. When I complete a task, Python grows live in 3D and readiness goes up." |
| 3:10 | Drag the **What if?** slider, then show **Adapt my plan** | "If life gets busy, the plan adapts: change your weekly hours or hit Adapt, and Claude re-plans the remaining weeks from your real progress." |
| 3:20 | Click **This week** | "Skyline even schedules the next 10 hours across the week, and you can drop it straight into your calendar." |
| 3:30 | **Projects** → **Mark as built** | "Projects are designed around your gaps. Building one raises your skills too." |
| 3:40 | **Progress**: scroll to the **weekly check-in**, pick "Too hard", submit | "Every week the student checks in: hours studied, how it felt, what's blocking them. Claude adapts the plan to that." |
| 3:55 | Show **Achievements** and the **Skyline card** | "Achievements keep motivation up, and the Skyline card is a shareable image for LinkedIn." |
| 4:05 | **Interview prep**: answer, then **Get feedback** | "An AI interviewer asks role-specific questions, scores you out of 10 and shows a model answer." |
| 4:20 | **Opportunities** → **Load a sample post** → **Check my match**, then **Add missing skills to my roadmap** | "Paste any real job post and see exactly how you match. The missing skills go into the roadmap in one click." |
| 4:35 | **Resume review** tab | "Claude reviews your resume like a recruiter: a score, missing keywords and rewritten bullets." |
| 4:45 | **Ask mentor** → "What should I do today?" | "And a mentor that knows your whole journey. From career confusion to a job application." |

> No API key? Record using the **claude.ai build** link (open it, click Share if needed). The AI runs through your Claude account and the badges show **Claude**.

Points worth saying out loud for the judges:
- *Hybrid AI:* explainable scores ground Claude's reasoning, structured outputs keep responses valid, and an offline engine means the app never breaks.
- *Personalised:* every output uses the student's real numbers.
- *Adaptive:* tasks, projects and re-plans all feed the same live skill model.
