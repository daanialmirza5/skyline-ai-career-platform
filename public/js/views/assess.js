import { state, save, resetFrom, recordReadiness, logActivity } from '../store.js';
import { ROLE_MAP, SKILL_MAP } from '../data.js';
import { quizSkillsFor, localQuiz, scoreAssessment, levelName } from '../engine.js';
import { aiTask } from '../ai.js';
import { $, $$, esc, toast, sourceBadge, thinking, skillName } from '../ui.js';

export function render(root, { go, alive, refresh }) {
  const role = ROLE_MAP[state.target];
  const self = state.profile.skills || {};
  const skills = quizSkillsFor(state.target, self, 4);
  let questions = [], answers = [], idx = 0, source = 'local';

  const head = `<div class="page-head"><div>
      <p class="eyebrow">Step 03 · Skill check</p>
      <h1 class="h2">Prove it in <em>three minutes.</em></h1>
      <p class="lede">Self-ratings are a start. A quick check on the skills that matter most for ${role.name} turns guesses into verified levels — so your gap analysis is honest.</p>
    </div></div>`;

  function intro() {
    root.innerHTML = `${head}
      <div class="quiz-wrap"><div class="card" data-tilt>
        <div class="card-title"><span class="badge orange">${role.glyph} ${role.name}</span><span class="badge">${skills.length * 2} questions · ~3 min</span></div>
        <h2 class="h3">We’ll test the four skills that weigh most for this role:</h2>
        <div class="chips" style="margin:16px 0 22px">${skills.map((s) => `<span class="chip static ${self[s] ? 'have' : ''}">${skillName(s)} <span class="mono small">· you said ${self[s] || 0}/5</span></span>`).join('')}</div>
        <p class="muted small" style="margin:0 0 22px">Questions are generated for your level. No penalty for “I don’t know” — honesty gives you a better plan.</p>
        <div class="row"><button class="btn btn-primary" id="startQ" type="button">Start the check <span class="arrow">→</span></button><button class="btn" id="skipQ" type="button">Skip — trust my self-ratings</button></div>
      </div></div>`;
    $('#startQ', root).onclick = start;
    $('#skipQ', root).onclick = () => {
      state.assessment = { results: {}, skipped: true, date: Date.now(), source: 'self' };
      state.baseLevels = { ...self };
      resetFrom('assessment'); state.gapAI = null;
      recordReadiness(); save(); refresh();
      go('skyline');
    };
  }

  async function start() {
    root.innerHTML = `${head}<div class="quiz-wrap"><div class="card">${thinking('Writing your questions…', `Pitched to your level in ${skills.map(skillName).join(', ')}`)}</div></div>`;
    const res = await aiTask('quiz', { roleId: state.target, skills: skills.map((s) => ({ id: s, self: self[s] || 0 })) }, () => localQuiz(skills).length ? { questions: localQuiz(skills) } : { questions: [] });
    if (!alive()) return;
    let qs = (res.data?.questions || []).filter((q) => skills.includes(q.skill) && q.options?.length === 4);
    source = res.source;
    if (qs.length < 4) { qs = localQuiz(skills); source = 'local'; }
    questions = qs; answers = []; idx = 0;
    showQ();
  }

  function progressBar() {
    return `<div class="quiz-progress">${questions.map((q, i) => `<i class="${i < idx ? (answers[i] === q.answer ? 'ok' : 'bad') : i === idx ? 'cur' : ''}"></i>`).join('')}</div>`;
  }

  function showQ() {
    const q = questions[idx];
    root.innerHTML = `${head}
      <div class="quiz-wrap">
        ${progressBar()}
        <div class="flip" id="flip"><div class="flip-inner">
          <div class="face front card">
            <div class="card-title"><span class="badge cobalt">${esc(skillName(q.skill))}</span><span class="row" style="gap:8px">${sourceBadge(source)}<span class="badge">${idx + 1} / ${questions.length}</span></span></div>
            <p class="q-text">${esc(q.q)}</p>
            <div class="opts">${q.options.map((o, i) => `<button class="opt" type="button" data-i="${i}"><span class="k">${'ABCD'[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>
            <div class="row" style="margin-top:14px"><button class="link-btn" type="button" data-i="-1">I don’t know this yet</button></div>
          </div>
          <div class="face back card" id="backFace"></div>
        </div></div>
      </div>`;
    $$('[data-i]', root).forEach((b) => (b.onclick = () => answer(+b.dataset.i)));
  }

  function answer(choice) {
    const q = questions[idx];
    answers[idx] = choice;
    const ok = choice === q.answer;
    $('#backFace', root).innerHTML = `
      <div class="card-title"><span class="badge cobalt">${esc(skillName(q.skill))}</span><span class="badge ${ok ? 'green' : 'orange'}">${ok ? 'Correct' : choice === -1 ? 'Skipped' : 'Not quite'}</span></div>
      <div class="verdict-big">${ok ? 'Nailed <em style="color:var(--orange)">it.</em>' : 'Good to <em style="color:var(--orange)">know.</em>'}</div>
      <p style="margin:18px 0 6px"><span class="label">Correct answer</span></p>
      <p class="h3" style="font-size:24px">${'ABCD'[q.answer]} — ${esc(q.options[q.answer])}</p>
      ${!ok && choice >= 0 ? `<p class="small" style="margin:10px 0 0"><span class="label">You chose</span> ${'ABCD'[choice]} — ${esc(q.options[choice])}</p>` : ''}
      <p class="muted" style="margin:12px 0 0">${q.explain ? esc(q.explain) : ok ? `That counts toward your verified ${esc(skillName(q.skill))} level.` : `Noted — ${esc(skillName(q.skill))} will get extra time in your roadmap.`}</p>
      <div class="row" style="margin-top:26px"><button class="btn btn-primary" id="nextQ" type="button">${idx === questions.length - 1 ? 'See my results' : 'Next question'} <span class="arrow">→</span></button></div>`;
    $('#flip', root).classList.add('flipped');
    $('#nextQ', root).onclick = () => { idx++; if (idx >= questions.length) finish(); else showQ(); };
    $('#nextQ', root).focus({ preventScroll: true });
  }

  function finish() {
    const results = scoreAssessment(questions, answers, self);
    state.assessment = { results, date: Date.now(), source, correct: questions.filter((q, i) => answers[i] === q.answer).length, total: questions.length };
    const base = { ...self };
    Object.entries(results).forEach(([s, r]) => { base[s] = r.verified; });
    state.baseLevels = base;
    resetFrom('assessment'); state.gapAI = null;
    logActivity(1); state.xp += 30;
    recordReadiness(); save(); refresh();
    toast(`Skill check complete · <b>+30 XP</b>`, 'orange');
    results_();
  }

  function results_() {
    const a = state.assessment;
    const rows = Object.entries(a.results || {});
    root.innerHTML = `${head}
      <div class="quiz-wrap"><div class="card">
        <div class="card-title"><h2 class="h3">Your verified levels</h2>${a.source === 'self' ? '<span class="badge">Self-rated</span>' : sourceBadge(a.source)}</div>
        ${a.skipped ? '<p class="muted">You skipped the check — Skyline will use your self-ratings. You can take it anytime.</p>' : `
        <p class="muted" style="margin-top:0">${a.correct} of ${a.total} correct. Verified level blends your self-rating (40%) with your quiz performance (60%).</p>
        <table class="results-table"><thead><tr><th>Skill</th><th>You said</th><th>Quiz</th><th>Verified</th></tr></thead><tbody>
        ${rows.map(([s, r]) => {
          const d = r.verified - r.self;
          return `<tr><td><b>${skillName(s)}</b></td><td class="mono">${r.self}/5</td><td class="mono">${r.right}/${r.n}</td><td><b class="mono">${r.verified}/5</b> <span class="${d >= 0 ? 'delta-up' : 'delta-down'} small">${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}</span> <span class="small muted">${levelName(r.verified)}</span></td></tr>`;
        }).join('')}</tbody></table>`}
        <div class="row" style="margin-top:24px"><a class="btn btn-primary" href="#/skyline">See my skyline in 3D <span class="arrow">→</span></a><button class="btn" id="retake" type="button">Retake check</button></div>
      </div></div>`;
    $('#retake', root).onclick = intro;
  }

  if (state.assessment) results_(); else intro();
}
