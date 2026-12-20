<div align="center">

# Skyline Campus

### Placements, built on proof.

**An agentic placement-intelligence platform for colleges. It turns student evidence (repositories, tests, mock drives, mentor reviews) into a verified skill graph, closes skill gaps before hiring season, and runs campus drives with explainable, fair and auditable decisions. Every college is a fully isolated tenant.**

[![CI](https://github.com/daanialmirza5/skyline-ai-career-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/daanialmirza5/skyline-ai-career-platform/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/Node.js-22-3c873a)
![Neo4j](https://img.shields.io/badge/Neo4j-5.26-018bff)
![n8n](https://img.shields.io/badge/n8n-3.x-ea4b71)
![Claude](https://img.shields.io/badge/AI-Anthropic%20Claude-d97757)
![three.js](https://img.shields.io/badge/three.js-r160-6366f1)
![Credentials](https://img.shields.io/badge/Open%20Badges%203.0-Ed25519-14b8a6)
![Tests](https://img.shields.io/badge/tests-12%20unit%20%2B%2059%20API-10b981)
[![License: MIT](https://img.shields.io/badge/License-MIT-0f172a.svg)](LICENSE)

Built for **Quasar 5.0 · PS03 EdTech: Agentic Placement Intelligence Platform** (VPPCOE & VA, Mumbai)

<img src="docs/screenshots/01-login.png" alt="Skyline Campus sign-in with a calm 3D campus" width="900">

</div>

---

## Contents

- [The problem](#the-problem)
- [What Skyline Campus does](#what-skyline-campus-does)
- [Screenshots](#screenshots)
- [Every essential requirement, mapped](#every-essential-requirement-mapped)
- [Architecture](#architecture)
- [How the hard parts work](#how-the-hard-parts-work)
- [Getting started](#getting-started)
- [Deploy](#deploy)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Privacy, security and fairness](#privacy-security-and-fairness)
- [Author](#author)

---

## The problem

Training & Placement cells run placements on static PDF resumes, spreadsheet eligibility filters and reactive training. Skills are **claimed, not proven**. Drives clash. Training starts after the hiring season has begun. Nobody can explain why a student was or wasn't shortlisted. The India Skills Report 2026 puts graduate employability at **56.35%**. The problem is **match, not volume**.

## What Skyline Campus does

| Role | What they get |
|---|---|
| **Student** | <ul><li>A self-filling profile (GitHub, LeetCode, certificates, labs) where every skill carries a state: **Claimed → Observed → Evidence-linked → Verified → Expired**.</li><li>**Best-fit target companies**, each with its own skill gap.</li><li>A **Prove-it** integrity check on their own code.</li><li>A 3-round **Mock Drive** with a personal report.</li><li>A **learning path** whose tasks create new evidence.</li><li>Eligibility with plain-language reasons, and an appeal option.</li><li>**Signed, portable credentials**.</li><li>A one-click resume.</li><li>Full consent control and the right to erasure.</li></ul> |
| **T&P officer** | <ul><li>A cohort dashboard with a **3D Campus Skyline**, the six KPIs from the PS, mock-drive analytics and before/after charts.</li><li>Four **AI agents**: industry skill-gap profiler, placement predictor, drive scheduler that reads recruiter email, and a shortlisting agent.</li><li>A **human-approval queue**.</li><li>**Versioned eligibility rules** with reproducible decisions, plus a clash-free drive calendar.</li><li>**Question-bank management**.</li><li>**n8n** outreach with reply tracking.</li><li>Cohort **reports (Excel/PDF)** and **NAAC/NIRF** export.</li><li>**Four-fifths fairness** monitoring and a **hash-chained audit trail**.</li></ul> |
| **Head of department** | The same views, scoped by the server to one branch: dashboard, students, attestations and report. |
| **University admin** | A cross-college placement-health overview built from **aggregates only**, with no student-level data. |
| **Recruiter** | <ul><li>Officer-approved search by **verified** skill on a **Neo4j** knowledge graph, with reason codes and links to proof.</li><li>Saved requirements, a shortlist with structured feedback, and interview requests that the T&P officer approves.</li></ul> |

---

## Screenshots

### Students: verified skill graph

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/03-student-profile.png" alt="Student skill graph with 3D gap skyline"></td>
    <td width="50%"><img src="docs/screenshots/16b-target-companies.png" alt="Best-fit target companies with per-company skill gap"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Skill graph:</b> five evidence states, the 3D gap to the target role, and connected sources</sub></td>
    <td align="center"><sub><b>Target companies:</b> ranked by proven match, each with its own gap</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/05-proveit-challenge.png" alt="Prove-it challenge from the student's own repository"></td>
    <td width="50%"><img src="docs/screenshots/16c-credentials.png" alt="Signed Open Badges 3.0 credential verified in the browser"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Prove-it:</b> a live change to a real function from the student's own repo</sub></td>
    <td align="center"><sub><b>Portable credentials:</b> Ed25519-signed and verifiable by anyone</sub></td>
  </tr>
</table>

### Students: mock drive → report → learning path

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/08-mock-aptitude.png" alt="Aptitude round, unique per student"></td>
    <td width="50%"><img src="docs/screenshots/09-mock-machine.png" alt="Machine test in a sandbox"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/11-mock-report.png" alt="Personal mock drive report"></td>
    <td width="50%"><img src="docs/screenshots/12-learning-path.png" alt="Learning path that creates new proof"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/14-student-drives.png" alt="Eligibility with reasons and appeal"></td>
    <td width="50%"><img src="docs/screenshots/16-privacy.png" alt="Privacy, consent and erasure"></td>
  </tr>
</table>

### T&P officer

<img src="docs/screenshots/17-officer-dashboard.png" alt="Officer dashboard with KPIs, 3D Campus Skyline and mock-drive analytics" width="100%">

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/19-agent-skillgap.png" alt="Industry skill-gap profiler agent"></td>
    <td width="50%"><img src="docs/screenshots/20-agent-predictor.png" alt="Placement predictor"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/21-agent-email.png" alt="Drive scheduler reading a recruiter email"></td>
    <td width="50%"><img src="docs/screenshots/23-approvals.png" alt="Human-in-the-loop approval queue"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/25-drive-rules.png" alt="Versioned eligibility rules and reproducible decisions"></td>
    <td width="50%"><img src="docs/screenshots/28-mock-setup.png" alt="Question-bank management"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/32-reports.png" alt="Cohort report and NAAC/NIRF export"></td>
    <td width="50%"><img src="docs/screenshots/30-fairness.png" alt="Four-fifths fairness monitor"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/31-audit.png" alt="Hash-chained audit trail"></td>
    <td width="50%"><img src="docs/screenshots/29-outreach.png" alt="n8n outreach and reply tracking"></td>
  </tr>
</table>

### HOD, university and recruiter

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/37-hod-dashboard.png" alt="Department-scoped dashboard"></td>
    <td width="50%"><img src="docs/screenshots/38-university-overview.png" alt="University cross-college overview"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/34-recruiter-search.png" alt="Recruiter verified-talent search"></td>
    <td width="50%"><img src="docs/screenshots/35-recruiter-shortlist.png" alt="Recruiter requirements and shortlist"></td>
  </tr>
</table>

---

## Every essential requirement, mapped

### Students dashboard

| PS requirement | Where it lives |
|---|---|
| Student skill profile that fills itself; resume in one click; no PDF upload | `My skill graph` (GitHub, LeetCode, certificates, labs) · `One-click resume` |
| Safe code import: read-only, withdraw any time, non-repo proof accepted | Read-only GitHub with explicit consent · `Privacy → Withdraw & delete` · certificates, labs, competitions |
| Skill proof check: Claimed → Verified → Expired | `src/skills.js` state machine, 12-month validity |
| **Target companies + skill gap** | `Target companies`: ranked by proven match against each company's drives and job posts, with that company's gap |
| Mock drive (30 aptitude Qs, unique per student; 2 coding Qs × 10 marks; interview) + report | `Mock drive`: seeded generators plus the college's own questions, a sandboxed machine test with hidden tests, and a report |
| Personal learning path that creates new proof, then a retake | `Learning path` |
| My drives + eligibility (which rule failed, appeal) | `Drives & eligibility` |
| My privacy + consent, why every score was given | `Privacy & consent`: toggles, revoke, export, **erase**, access log, plain-language reasons |

### Admin dashboard

| PS requirement | Where it lives |
|---|---|
| Cohort dashboard + reports, **download as PDF/Excel** | `Cohort dashboard` · `Reports`: per-round mock averages, top weak topics, students needing help, Excel (CSV) and print-to-PDF |
| Industry skill-gap profiler agent | `AI agents → Industry skill-gap profiler` |
| Predictive placement analytics agent | `AI agents → Placement predictor` (logistic regression, holdout AUC, explanation for each student) |
| **Mock drive setup: officer manages the question banks** | `Mock drive setup`: switch aptitude topics on/off, add MCQs, add coding problems (gated by a sandbox check of a reference solution), review AI interview questions |
| Bulk mailing with tracked replies | `Outreach (n8n)` |
| Drive management + auto-allocation from recruiter email | `Drives & rules` · `AI agents → Drive scheduler` (also through the n8n inbox) |
| Eligibility rules, versioned and appealable | `Drives & rules` |
| Recruiter candidate search, no secret scores | Recruiter portal · Neo4j Cypher with reason codes |
| AI helps, human decides | `Approvals` queue, with every AI action logged |
| Fairness check | `Fairness & audit` (four-fifths rule) |
| Accreditation reporting suite | `Reports → NAAC / NIRF` |
| **Roles: university, college, department, officer; separate data per college** | Five roles (student, officer, **HOD**, recruiter, **university admin**) · tenant from the signed session · cross-tenant leak tests |

### Also from the PS's business requirements

| Requirement | Implementation |
|---|---|
| Portable verifiable credentials (Open Badges 3.0 / W3C VC) | `Credentials`: `OpenBadgeCredential` signed with Ed25519 (`eddsa-jcs-2022`). Public `/issuers/:college` key and `/api/public/verify-credential`. |
| Integrity without unreliable AI detection | Prove-it: live modification, walkthrough questions, commit coherence, mentor attestation |
| Tamper-evident audit trail | SHA-256 hash chain with one-click verification |
| DPDP Act 2023 | Consent, purpose limits, retention notice, export, **erasure**, access transparency |
| Per-tenant rate limits | API limiter (per user), login limiter (per IP + email), code-run limiter |
| Recruiter requirements, shortlists, feedback | `Requirements & shortlist`; feedback is visible to the T&P officer |

---

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    S[Student]:::c
    O[T&P officer / HOD]:::c
    U[University]:::c
    R[Recruiter]:::c
  end
  subgraph App["Skyline Campus · Node.js 22 / Express 5"]
    AUTH[Auth: scrypt passwords<br/>HMAC sessions · rate limits]
    ENG[Engines<br/>skill state machine · eligibility · fairness · mock drive]
    AG[Agents<br/>skill-gap · predictor · drive scheduler · shortlist]
    Q[(Approval queue)]
    AU[(Hash-chained audit)]
    VC[Credentials<br/>Ed25519 · eddsa-jcs-2022]
    OB[(Transactional outbox)]
    SB[[Sandboxed code runner]]
  end
  DB[(SQLite / PostgreSQL<br/>tenant-scoped rows)]
  NEO[(Neo4j<br/>skill knowledge graph)]
  N8N[n8n<br/>email · inbox · replies]
  GH[GitHub API]
  CL[Claude API]
  S & O & U & R --> AUTH --> ENG & AG
  AG --> Q --> AU
  ENG --> DB
  ENG -. events .-> NEO
  ENG --> VC
  OB --> N8N --> AUTH
  ENG --> SB
  AUTH --> GH
  AG -. optional .-> CL
  classDef c fill:#14b8a6,color:#fff
```

| Layer | Technology |
|---|---|
| Web app | Vanilla ES modules · calm design system (Plus Jakarta Sans, soft glass surfaces, teal→indigo) · **three.js** pastel 3D scenes |
| Auth | scrypt password hashing with per-user salt · HMAC-signed HttpOnly sessions · college join codes · login/API/code-run rate limits |
| API | **Node.js 22**, Express 5; the tenant and role come from the session only |
| Data | `node:sqlite` with `tenant_id` on every table; portable to PostgreSQL + RLS |
| Knowledge graph | **Neo4j 5**: (Student)-[:HAS_SKILL]->(Skill)<-[:REQUIRES]-(Role), Cypher talent search and leverage queries, background reconnect, hedged reads with SQL fallback |
| Automation | **n8n 3.x** workflows: outbox delivery (secret-checked, SMTP-ready), recruiter inbox → drive agent, reply tracker |
| AI | **Claude** (`claude-opus-5-5`) with structured outputs, plus deterministic local agents |
| Credentials | Open Badges 3.0 / W3C VC 2.0, Ed25519, JCS canonicalisation, base58btc multikey |
| Code sandbox | Separate process using Node's permission model, a fresh `vm` context, a 64 MB heap and timeouts |
| ML | L2 logistic regression trained on alumni outcomes, 75/25 holdout, AUC about 0.77 |

---

## How the hard parts work

**Evidence-gated verification** (`src/skills.js`). Only strong, fresh evidence verifies a skill: a Prove-it pass, a mentor or HOD attestation, or an assessment of at least 70%. Proof older than 12 months makes the skill *Expired*.

**Prove-it without AI detection** (`src/proveit.js`). The check picks a real function from the student's repository and asks for a live input-validation change plus three walkthrough questions. It also scores commit-history coherence.

**Unique aptitude papers** (`src/aptitude.js`). There are 15 seeded parametric generators plus the college's own questions, giving a different, reproducible paper per student. A stress test of 12,000 generated questions found no defects.

**Machine test sandbox** (`src/coding.js`). Code runs in a permission-restricted child process. Each attempt keeps a snapshot of its tests, so re-grading stays reproducible. New college problems go live only after a reference solution passes all of their tests.

**Reproducible eligibility** (`src/eligibility.js`). Rules are immutable SHA-256-hashed versions. Each decision stores the rule version, its inputs and `sha256(inputs)`, and `reproduce()` re-runs it.

**Verifiable credentials** (`src/credentials.js`). The process is:
1. Canonicalise the credential with JCS.
2. Compute `SHA-256(proofConfig) ‖ SHA-256(credential)`.
3. Sign with the college's Ed25519 key, and encode the proof value as `z`+base58btc.

Tampering with any field breaks verification.

**Hierarchical roles** (`src/routes/org.js`). A HOD's routes filter by `dept_branch` on the server. University routes compute only aggregates across the university's tenants.

**Graceful degradation**:
- Neo4j connects in the background, reads are hedged against a latency budget, and connection loss drops to SQL with an automatic reconnect.
- The outbox retries until n8n acknowledges a message.
- Every AI agent has a local fallback.

---

## Getting started

**Requirements:** Node.js ≥ 22.5. Docker is optional, for Neo4j and n8n.

```bash
npm install
cp .env.example .env          # all settings optional
docker compose up -d          # optional: Neo4j (7474/7687) + n8n (5678)
npm start                     # → http://localhost:3100  (seeds demo data on first run)
```

### Demo accounts (password `Skyline@2026`)

| Role | Email |
|---|---|
| Student (Horizon) | `rahul.sharma@students.hit.example` |
| T&P officer (Horizon) | `tpo@hit.example` |
| Head of department, CSE (Horizon) | `hod.cse@hit.example` |
| Recruiter, approved (Kestrel Systems) | `talent@kestrelsystems.example` |
| University admin | `registrar@metrotech.example` |
| Student / officer / HOD (Meridian) | `sneha.patil@students.mce.example` · `tpo@mce.example` · `hod.aiml@mce.example` |

New students can also **join their college** with a join code (`HIT-2027` or `MCE-2027` in the demo).

### Optional integrations

| Variable | Effect |
|---|---|
| `ANTHROPIC_API_KEY` | Claude runs the agents, with structured outputs |
| `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` | Neo4j knowledge graph (use `bolt://127.0.0.1:7687` on Windows) |
| `N8N_WEBHOOK_URL`, `N8N_SHARED_SECRET` | Outbox delivery through n8n; n8n posts replies and inbox emails back |
| `GITHUB_TOKEN` | GitHub API limit rises from 60 to 5,000 requests per hour |
| `PUBLIC_URL` | Base URL used in credential issuer IDs |

**n8n setup.** Run `docker compose up -d`, then import and publish the workflows in [`n8n/workflows/`](n8n/workflows). Run the CLI with the n8n container stopped:

```bash
docker compose stop n8n
docker compose run --rm --no-deps --entrypoint n8n n8n import:workflow --separate --input=/workflows
docker compose run --rm --no-deps --entrypoint n8n n8n publish:workflow --id=skyCampusOutbox01
docker compose run --rm --no-deps --entrypoint n8n n8n publish:workflow --id=skyCampusInbox002
docker compose run --rm --no-deps --entrypoint n8n n8n publish:workflow --id=skyCampusReply003
docker compose up -d n8n
# .env → N8N_WEBHOOK_URL=http://127.0.0.1:5678/webhook/skyline-outbox
```

---

## Deploy

The repository ships a production `Dockerfile` (Node 22, non-root user, health check) and a Render Blueprint (`render.yaml`).

**Render (free tier):**

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository.
3. Render builds the image, generates `SESSION_SECRET` and `N8N_SHARED_SECRET`, and serves the app at `https://skyline-campus.onrender.com` (or a similar URL).

On first start with an empty database the app seeds demo data for two colleges, so every demo account works straight away. The free plan has no persistent disk, so data resets on each redeploy or restart. Attach a Render disk at `/app/data` to keep data.

**Any Docker host:**

```bash
docker build -t skyline-campus .
docker run -d -p 3100:3100 -e SESSION_SECRET=<long-random-string> -e TRUST_PROXY=1 skyline-campus
```

Optional settings: `ANTHROPIC_API_KEY` switches the agents to Claude. `NEO4J_URI`, `NEO4J_USER` and `NEO4J_PASSWORD` connect a Neo4j instance such as AuraDB Free. `N8N_WEBHOOK_URL` sends outreach email through n8n.

In production (`NODE_ENV=production`) session cookies are marked `Secure`, and `TRUST_PROXY=1` makes rate limits use the real client IP behind the host's proxy.

---

## Testing

```bash
npm test          # 12 unit tests: state machine, aptitude uniqueness, rules, fairness, audit tampering,
                  # email parser, Prove-it, GitHub analysis, sandbox escapes, credentials, passwords, isolation
npm run test:api  # 59 end-to-end API checks: auth, sign-up, every role, credentials, reports, question banks,
                  # recruiter feedback, HOD/university scoping and cross-tenant leak tests
```

---

## Project structure

```
├── server.js                  Express app: auth, public credential endpoints, n8n webhooks, routers
├── src/
│   ├── db.js                  SQLite schema (tenant_id everywhere) + additive migrations
│   ├── auth.js                scrypt passwords, HMAC sessions, rate limits, role guards
│   ├── skills.js              Evidence-gated skill state machine + readiness
│   ├── evidence.js            GitHub / LeetCode ingestion (read-only)
│   ├── proveit.js             Prove-it integrity check
│   ├── aptitude.js            Seeded aptitude generators (+ college questions)
│   ├── coding.js              Problems, validation, sandboxed grader   (sandbox-runner.mjs)
│   ├── mockdrive.js           Mock drive, report, learning path, skill checks
│   ├── eligibility.js         Versioned rules, reproducible decisions
│   ├── agents.js              Skill-gap profiler, predictor, scheduler, shortlist, target companies
│   ├── approvals.js           Human-in-the-loop queue + executors
│   ├── credentials.js         Open Badges 3.0 / W3C VC issuing + verification (Ed25519)
│   ├── fairness.js            Four-fifths impact ratios
│   ├── audit.js               Hash-chained audit + DPDP access log
│   ├── graph.js               Neo4j sync, Cypher queries, hedged reads, reconnect
│   ├── outbox.js              Transactional outbox → n8n
│   ├── ai.js                  Claude structured outputs + local fallback
│   ├── seed.js                Deterministic demo data (fictional)
│   └── routes/                student · officer · recruiter · org (HOD, university)
├── public/                    SPA: views, three.js scenes, calm design system (css/app.css)
├── n8n/workflows/             Outbox delivery · recruiter inbox · reply tracker
├── tests/                     unit.test.mjs · api.smoke.mjs
└── docker-compose.yml         Neo4j + n8n
```

---

## Privacy, security and fairness

- **DPDP Act 2023:**
  - Explicit, revocable consent and purpose-limited processing.
  - A stated retention policy, data export and **right to erasure**.
  - An access log showing every officer, HOD and recruiter view.
  - Nobody is labelled "at-risk" without human review.
- **Authentication:**
  - scrypt-hashed passwords and HttpOnly SameSite session cookies.
  - Login, API and code-run rate limits.
  - College join codes for sign-up.
- **Tenant isolation:** the tenant comes from the signed session, and every query filters on it. HOD routes add a branch filter, and university routes return aggregates only. Leak tests cover all of these.
- **Least privilege:** GitHub access is read-only. Recruiters see only verified or evidence-linked skills of students who opted in.
- **Explainability:** every score, decision and agent proposal carries evidence, contributing factors and confidence.

---

## Author

**Daanial Baig** · [@daanialmirza5](https://github.com/daanialmirza5)

Built for Quasar 5.0 (VPPCOE & VA, Mumbai), Problem Statement 03 (EdTech). All colleges, students and companies in the demo data are fictional.

## License

[MIT](LICENSE)
