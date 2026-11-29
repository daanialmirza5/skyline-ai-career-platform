import { state, save, logActivity } from '../store.js';
import { ROLE_MAP, PREP_RESOURCES, ROLE_TIPS } from '../data.js';
import { currentLevels, analyzeGap, pickQuestion, gradeAnswer } from '../engine.js';
import { aiTask } from '../ai.js';
import { $, $$, esc, toast, sourceBadge, thinking, lvlBar, fmtDate } from '../ui.js';

export function render(root, { alive, refresh }) {
  const role = ROLE_MAP[state.target];
  const g = analyzeGap(state.target, currentLevels(state));
  const iv = (state.interview ||= { sessions: [] });
  let mode = 'technical';
  let current = null; // { question, focus, keyPoints, source }

  root.innerHTML = `
    <div class="page-head"><div>
      <p class="eyebrow">Step 08 · Interview prep</p>
      <h1 class="h2">Practise until it feels <em>easy.</em></h1>
      <p class="lede">An AI interviewer asks ${esc(role.name)} questions pitched to your level, scores your answer out of 10 and shows you what a strong answer sounds like.</p>
    </div></div>
    <div class="split">
      <div class="stack">
        <div class="row" id="modes">
          <button class="chip on" type="button" data-mode="technical">Technical · ${esc(role.name)}</button>
          <button class="chip" type="button" data-mode="behavioral">Behavioral / HR</button>
        </div>
        <div class="card" id="qCard"></div>
        <div id="fbCard"></div>
      </div>
      <aside class="stack sticky">
        <div class="card"><p class="eyebrow">Topics to revise</p>
          <div class="req-list" style="margin-top:6px">${g.rows.slice().sort((a, b) => b.w - a.w).map((r) => `<div class="req"><span>${esc(r.name)}</span>${lvlBar(r.have, r.need)}<span class="mono small">${r.have.toFixed(1)}/${r.need}</span></div>`).join('')}</div>
        </div>
        <div class="card"><p class="eyebrow">Career guidance</p>
          <ul class="tips">${[...(ROLE_TIPS[state.target] || []), ...ROLE_TIPS.default].map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <div class="res-list">${PREP_RESOURCES.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</div>
        </div>
        <div class="card" id="history"></div>
      </aside>
    </div>`;

  function paintHistory() {
    const list = iv.sessions.slice(-6).reverse();
    const avg = iv.sessions.length ? (iv.sessions.reduce((s, x) => s + x.score, 0) / iv.sessions.length).toFixed(1) : '–';
    $('#history', root).innerHTML = `<div class="card-title"><p class="eyebrow" style="margin:0">Your sessions</p><span class="badge">avg ${avg}/10</span></div>
      ${list.length ? list.map((s) => `<div class="session-row"><span>${esc(s.question.slice(0, 70))}${s.question.length > 70 ? '…' : ''}<br/><span class="small muted">${fmtDate(s.at)}</span></span><b class="mono">${s.score}/10</b></div>`).join('') : '<p class="small muted" style="margin:0">No answers yet — your scores will appear here.</p>'}`;
  }

  async function ask() {
    $('#fbCard', root).innerHTML = '';
    $('#qCard', root).innerHTML = thinking('Your interviewer is thinking…', `${mode === 'technical' ? 'Technical' : 'Behavioral'} question for ${role.name}`);
    const asked = iv.sessions.map((s) => s.question).slice(-12);
    const res = await aiTask('interview_q', { roleId: state.target, mode, asked, rows: g.rows }, () => pickQuestion(state.target, mode, asked));
    if (!alive()) return;
    current = { ...res.data, source: res.source };
    if (!current.question) current = { ...pickQuestion(state.target, mode, asked), source: 'local' };
    $('#qCard', root).innerHTML = `
      <div class="card-title"><span class="badge cobalt">${esc(current.focus || 'General')}</span>${sourceBadge(current.source)}</div>
      <p class="iv-q">${esc(current.question)}</p>
      <div class="field"><label for="ans">Your answer</label><textarea class="input" id="ans" rows="7" placeholder="Answer as you would out loud. Structure helps: what it is → how it works → an example from your projects → trade-offs."></textarea></div>
      <div class="row" style="margin-top:14px;justify-content:space-between"><span class="small muted mono" id="wc">0 words</span>
        <span class="row"><button class="btn btn-sm" type="button" id="skipQ">Different question</button><button class="btn btn-primary" type="button" id="submitA">Get feedback <span class="arrow">→</span></button></span></div>`;
    const ans = $('#ans', root);
    ans.oninput = () => { $('#wc', root).textContent = `${ans.value.trim().split(/\s+/).filter(Boolean).length} words`; };
    $('#skipQ', root).onclick = ask;
    $('#submitA', root).onclick = submit;
  }

  async function submit() {
    const answer = $('#ans', root).value.trim();
    if (answer.split(/\s+/).length < 8) { toast('Write at least a couple of sentences first.', 'orange'); return; }
    const btn = $('#submitA', root);
    btn.disabled = true; btn.textContent = 'Scoring…';
    $('#fbCard', root).innerHTML = `<div class="card">${thinking('Evaluating your answer…', 'Checking coverage, clarity and correctness')}</div>`;
    const res = await aiTask('interview_eval', { roleId: state.target, question: current.question, keyPoints: current.keyPoints, answer }, () => gradeAnswer(current, answer));
    if (!alive()) return;
    const f = res.data;
    iv.sessions.push({ question: current.question, score: f.score, at: Date.now(), mode });
    logActivity(1); state.xp += 15 + f.score * 2; save(); refresh();
    btn.disabled = false; btn.innerHTML = 'Re-submit <span class="arrow">→</span>';
    $('#fbCard', root).innerHTML = `<div class="card">
      <div class="card-title"><p class="eyebrow" style="margin:0">Feedback</p>${sourceBadge(res.source)}</div>
      <div class="score-dial"><div class="n">${f.score}<small>/10</small></div><p class="h3" style="font-size:26px">${esc(f.verdict)}</p></div>
      <div class="grid-2" style="margin-top:18px">
        <div><span class="label">What worked</span><ul class="fb-list">${(f.strengths || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
        <div><span class="label">Improve next time</span><ul class="fb-list">${(f.improve || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
      </div>
      <p style="margin:18px 0 6px"><span class="label">A strong answer sounds like</span></p>
      <div class="model-ans">${esc(f.modelAnswer)}</div>
      <div class="row" style="margin-top:18px"><button class="btn btn-ink" type="button" id="nextQ">Next question <span class="arrow">→</span></button></div>
    </div>`;
    $('#nextQ', root).onclick = ask;
    paintHistory();
    toast(`Scored <b>${f.score}/10</b> · +${15 + f.score * 2} XP`, f.score >= 7 ? 'orange' : 'ink');
  }

  $$('[data-mode]', root).forEach((b) => (b.onclick = () => {
    mode = b.dataset.mode;
    $$('[data-mode]', root).forEach((x) => x.classList.toggle('on', x === b));
    ask();
  }));

  paintHistory();
  ask();
}
