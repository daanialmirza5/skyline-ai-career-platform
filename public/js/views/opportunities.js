import { state, save, logActivity, readiness } from '../store.js';
import { ROLE_MAP, SKILL_MAP } from '../data.js';
import { currentLevels, analyzeGap, r1 } from '../engine.js';
import { localJobMatch, jobFit, sampleJD, localResumeReview, localBullets, JOB_BOARDS } from '../extras.js';
import { aiTask } from '../ai.js';
import { $, $$, esc, toast, sourceBadge, thinking, ring, lvlBar, skillName, copyText, tilt } from '../ui.js';

const TABS = [['match', 'Job match'], ['review', 'Resume review'], ['builder', 'Resume builder'], ['apply', 'Where to apply']];

export function render(root, { alive, refresh }) {
  const role = ROLE_MAP[state.target];
  const opp = (state.opps ||= { tab: 'match', jd: '', match: null, resume: '', review: null, bullets: null });
  const levels = currentLevels(state);
  const r = readiness();

  root.innerHTML = `
    <div class="page-head"><div>
      <p class="eyebrow">Step 09 · Opportunities</p>
      <h1 class="h2">From ready to <em>hired.</em></h1>
      <p class="lede">Paste a real job post and see exactly how you match. Get your resume reviewed for ${esc(role.name)} roles, generate bullets from the work you’ve done, and find where to apply.</p>
    </div>
    <div class="readiness-gate">${ring(r, 84, 9)}<div><p class="eyebrow" style="display:flex;margin-bottom:4px">Application readiness</p><b style="display:block;max-width:24ch">${r >= 70 ? 'Apply for jobs and internships now' : r >= 40 ? 'Start applying for internships' : 'Build foundations, apply selectively'}</b></div></div></div>
    <div class="tabs" role="tablist">${TABS.map(([id, n]) => `<button class="tab ${opp.tab === id ? 'on' : ''}" role="tab" type="button" data-tab="${id}">${n}</button>`).join('')}</div>
    <div id="tabBody"></div>`;

  $$('[data-tab]', root).forEach((b) => (b.onclick = () => { opp.tab = b.dataset.tab; save(); $$('[data-tab]', root).forEach((x) => x.classList.toggle('on', x === b)); paint(); }));

  function paint() {
    const body = $('#tabBody', root);
    if (opp.tab === 'match') return paintMatch(body);
    if (opp.tab === 'review') return paintReview(body);
    if (opp.tab === 'builder') return paintBuilder(body);
    return paintApply(body);
  }

  /* ---------- job match ---------- */
  function paintMatch(body) {
    body.innerHTML = `<div class="split">
      <div class="card"><div class="card-title"><h3 class="h3">Paste a job or internship post</h3><button class="btn btn-sm" type="button" id="sampleJD">Load a sample post</button></div>
        <textarea class="input" id="jd" rows="12" placeholder="Paste the full job description — title, responsibilities and requirements…">${esc(opp.jd)}</textarea>
        <div class="row" style="margin-top:14px"><button class="btn btn-primary" type="button" id="runMatch">Check my match <span class="arrow">→</span></button><span class="small muted">Skills are compared against your verified levels.</span></div>
      </div>
      <div id="matchOut">${opp.match ? '' : `<div class="card flat" style="background:var(--paper)"><p class="eyebrow">How it works</p><p style="margin:0">AI reads the posting, maps every requirement to a skill and level, then scores you against it — with must-haves weighted double. Missing skills can go straight into your roadmap.</p></div>`}</div>
    </div>`;
    $('#sampleJD', body).onclick = () => { $('#jd', body).value = sampleJD(state.target); };
    $('#runMatch', body).onclick = async () => {
      const jd = $('#jd', body).value.trim();
      if (jd.length < 60) { toast('Paste a longer job description (at least a few lines).', 'orange'); return; }
      opp.jd = jd;
      $('#matchOut', body).innerHTML = `<div class="card">${thinking('Reading the job post…', 'Mapping requirements to skills and levels')}</div>`;
      const res = await aiTask('jobmatch', { jd, levels, profile: state.profile }, () => localJobMatch(jd));
      if (!res.data?.required?.length) { res.data = localJobMatch(jd); res.source = 'local'; }
      opp.match = res; logActivity(1); state.xp += 10; save();
      if (alive()) showMatch(body);
    };
    if (opp.match) showMatch(body);
  }

  function showMatch(body) {
    const { data, source } = opp.match;
    const fit = jobFit(data.required, currentLevels(state));
    $('#matchOut', body).innerHTML = `<div class="card">
      <div class="card-title"><p class="eyebrow" style="margin:0">Your match</p>${sourceBadge(source)}</div>
      <div class="ring-wrap">${ring(fit.pct, 110, 12)}<div><h3 class="h3" style="font-size:26px">${esc(data.title)}${data.company ? ` · ${esc(data.company)}` : ''}</h3><p class="small muted" style="margin:6px 0 0">${fit.rows.length - fit.missing.length}/${fit.rows.length} requirements met</p></div></div>
      <p style="margin:16px 0 8px">${esc(data.summary)}</p>
      <div>${fit.rows.map((x) => `<div class="match-row"><span class="st ${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✕'}</span><span><b>${esc(x.name)}</b> <span class="badge" style="font-size:9.5px;padding:2px 6px">${x.importance === 'must' ? 'must' : 'nice'}</span></span>${lvlBar(x.have, x.level)}<span class="mono small">${x.have}/${x.level}</span></div>`).join('')}</div>
      ${data.tips?.length ? `<p style="margin:16px 0 6px"><span class="label">Before you apply</span></p><ul class="fb-list">${data.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${fit.missing.length ? `<div class="row" style="margin-top:18px"><button class="btn btn-ink" type="button" id="addGaps">+ Add ${fit.missing.length} missing skill${fit.missing.length > 1 ? 's' : ''} to my roadmap</button></div>` : '<p class="badge green" style="margin-top:16px">You meet every requirement — apply now.</p>'}
    </div>`;
    const add = $('#addGaps', body);
    if (add) add.onclick = () => {
      if (!state.roadmap) { toast('Generate your roadmap first.', 'orange'); return; }
      const ph = state.roadmap.phases.find((p) => p.tasks.some((t) => !t.done)) || state.roadmap.phases[state.roadmap.phases.length - 1];
      fit.missing.forEach((m, i) => {
        const tasks = SKILL_MAP[m.id].tasks;
        ph.tasks.push({ id: `j${Date.now().toString(36)}${i}`, title: `For “${data.title}”: ${tasks[m.have < 1 ? 0 : 1]}`, skill: m.id, hours: Math.max(2, Math.round((m.level - m.have) * 3)), type: m.have < 1 ? 'learn' : 'practice', done: false });
      });
      save(); refresh();
      add.disabled = true; add.textContent = 'Added to roadmap ✓';
      toast(`Added ${fit.missing.length} tasks to “${esc(ph.title)}”`, 'ink');
    };
  }

  /* ---------- resume review ---------- */
  function paintReview(body) {
    body.innerHTML = `<div class="split">
      <div class="card"><div class="card-title"><h3 class="h3">Paste your resume</h3><span class="small muted">plain text is fine</span></div>
        <textarea class="input" id="resume" rows="14" placeholder="Copy everything from your resume PDF and paste it here…">${esc(opp.resume)}</textarea>
        <div class="row" style="margin-top:14px"><button class="btn btn-primary" type="button" id="runReview">Review for ${esc(role.name)} <span class="arrow">→</span></button></div>
      </div>
      <div id="reviewOut">${opp.review ? '' : `<div class="card flat" style="background:var(--paper)"><p class="eyebrow">What you get</p><p style="margin:0">A recruiter-style score out of 100, the keywords an ATS will look for, specific fixes, and your weakest lines rewritten as strong, quantified bullets.</p></div>`}</div>
    </div>`;
    $('#runReview', body).onclick = async () => {
      const resume = $('#resume', body).value.trim();
      if (resume.length < 120) { toast('Paste your full resume text (at least a few lines).', 'orange'); return; }
      opp.resume = resume;
      $('#reviewOut', body).innerHTML = `<div class="card">${thinking('Reviewing like a recruiter…', 'Scoring keywords, impact and structure')}</div>`;
      const res = await aiTask('resume_review', { resume, roleId: state.target, levels }, () => localResumeReview(resume, state.target, levels));
      opp.review = res; logActivity(1); state.xp += 15; save();
      if (alive()) showReview(body);
    };
    if (opp.review) showReview(body);
  }

  function showReview(body) {
    const { data: d, source } = opp.review;
    $('#reviewOut', body).innerHTML = `<div class="card">
      <div class="card-title"><p class="eyebrow" style="margin:0">Resume score</p>${sourceBadge(source)}</div>
      <div class="score-dial"><div class="n">${d.score}<small>/100</small></div><p class="h3" style="font-size:24px">${esc(d.verdict)}</p></div>
      <div class="grid-2" style="margin-top:16px">
        <div><span class="label">What works</span><ul class="fb-list">${d.strengths.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
        <div><span class="label">Fix next</span><ul class="fb-list">${d.improvements.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
      </div>
      ${d.missingKeywords.length ? `<p style="margin:16px 0 8px"><span class="label">Missing keywords</span></p><div class="chips">${d.missingKeywords.map((k) => `<span class="chip static sm gap">${esc(k)}</span>`).join('')}</div>` : ''}
      ${d.rewrites.length ? `<p style="margin:18px 0 8px"><span class="label">Rewritten bullets</span></p><div class="stack" style="gap:10px">${d.rewrites.map((w) => `<div class="rewrite"><span class="before">${esc(w.before)}</span><span class="after">→ ${esc(w.after)}</span></div>`).join('')}</div>` : ''}
    </div>`;
  }

  /* ---------- resume builder ---------- */
  function paintBuilder(body) {
    const built = Object.values(state.built || {});
    const doneCount = (state.roadmap?.phases || []).reduce((s, p) => s + p.tasks.filter((t) => t.done).length, 0);
    body.innerHTML = `<div class="split">
      <div class="card"><h3 class="h3">Turn your progress into resume lines</h3>
        <p class="muted" style="margin:8px 0 16px">Skyline writes a summary, bullets and a skills line from what you have actually done — ${built.length} project${built.length === 1 ? '' : 's'} built and ${doneCount} roadmap task${doneCount === 1 ? '' : 's'} completed. Facts are never invented; fill the [X] placeholders with your real numbers.</p>
        ${built.length || doneCount ? '' : '<p class="badge orange" style="margin-bottom:14px">Tip: mark a project as built or tick roadmap tasks first for richer bullets.</p>'}
        <button class="btn btn-primary" type="button" id="runBullets">Generate resume content <span class="arrow">→</span></button>
      </div>
      <div id="bulletOut"></div>
    </div>`;
    $('#runBullets', body).onclick = async () => {
      $('#bulletOut', body).innerHTML = `<div class="card">${thinking('Writing your resume lines…', 'Using only work you have completed')}</div>`;
      const completed = (state.roadmap?.phases || []).flatMap((p) => p.tasks.filter((t) => t.done).map((t) => t.title));
      const res = await aiTask('resume_bullets', { roleId: state.target, profile: state.profile, projects: built, completed, levels }, () => localBullets(state));
      opp.bullets = res; save();
      if (alive()) showBullets(body);
    };
    if (opp.bullets) showBullets(body);
  }

  function showBullets(body) {
    const { data: d, source } = opp.bullets;
    const text = `SUMMARY\n${d.summary}\n\nEXPERIENCE & PROJECTS\n${d.bullets.map((b) => `• ${b}`).join('\n')}\n\nTECHNICAL SKILLS\n${d.skillsLine}`;
    $('#bulletOut', body).innerHTML = `<div class="card">
      <div class="card-title"><p class="eyebrow" style="margin:0">Ready to paste</p>${sourceBadge(source)}</div>
      <pre class="bullet-out" id="bulletText">${esc(text)}</pre>
      <div class="row" style="margin-top:14px"><button class="btn btn-sm btn-ink" type="button" id="copyB">Copy all</button></div></div>`;
    $('#copyB', body).onclick = () => copyText(text, 'Resume content copied');
  }

  /* ---------- where to apply ---------- */
  function paintApply(body) {
    const g = analyzeGap(state.target, levels);
    body.innerHTML = `
      <div class="card" style="margin-bottom:22px"><div class="ring-wrap" style="flex-wrap:wrap">${ring(g.readiness, 96, 10)}<div style="flex:1;min-width:220px"><p class="eyebrow">Your application strategy</p>
        <p style="margin:0">${g.readiness >= 70 ? `You meet most ${esc(role.name)} requirements. Apply to 5–10 roles a week and tailor each application with the Job match tab.` : g.readiness >= 40 ? `Start with internships and hackathons now — they value projects and learning speed. Close ${esc(g.gaps[0]?.name || 'your top gap')} before full-time roles.` : `Focus on your roadmap for now, but join hackathons and open-source — they build proof faster than applications.`}</p></div></div></div>
      <div class="apply-grid">${JOB_BOARDS(role).map((b) => `<a class="card apply" data-tilt href="${b.url}" target="_blank" rel="noopener"><h4>${esc(b.name)}</h4><p>${esc(b.desc)}</p><span class="go">Search ${esc(role.name)} ↗</span></a>`).join('')}</div>`;
    tilt(body);
  }

  paint();
}
