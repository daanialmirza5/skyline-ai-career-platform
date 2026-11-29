// Skyline AI client. Three modes, chosen automatically:
//   server — our Node/Vercel API holds an Anthropic key (Claude API, structured outputs)
//   viewer — running as a claude.ai artifact: Claude is reached through window.claude "sample"
//   local  — no AI reachable: the explainable local engine answers everything
import { TASKS, SYSTEM, CHAT_RULES, jsonInstruction } from './prompts.js';

export const aiStatus = { ai: false, model: null, mode: 'local', checked: false };
let sample = null;

async function viewerSample() {
  if (!window.claude?.use) return null;
  try {
    return await Promise.race([window.claude.use('sample'), new Promise((r) => setTimeout(() => r(null), 6000))]);
  } catch { return null; }
}

export async function checkStatus() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch('/api/status', { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    if (r.ok) {
      const j = await r.json();
      if (j.ai) Object.assign(aiStatus, { ai: true, model: j.model, mode: 'server' });
    }
  } catch { /* static hosting, artifact sandbox or offline */ }
  if (!aiStatus.ai) {
    sample = await viewerSample();
    if (sample) Object.assign(aiStatus, { ai: true, model: 'claude', mode: 'viewer' });
  }
  aiStatus.checked = true;
  return aiStatus;
}

export function modelLabel() {
  if (aiStatus.mode === 'viewer') return 'Claude';
  if (!aiStatus.ai) return 'Local engine';
  const parts = (aiStatus.model || '').replace(/^claude-/, '').split('-');
  if (!parts[0]) return 'Claude';
  return `Claude ${parts[0][0].toUpperCase()}${parts[0].slice(1)} ${parts.slice(1).join('.')}`.trim();
}

function disableViewer(code) {
  // consent declined / not available: stop asking for the rest of this visit
  if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) {
    Object.assign(aiStatus, { ai: false, mode: 'local' });
    sample = null;
    window.dispatchEvent(new Event('skyline:ai-status'));
  }
}

async function runViewer(task, payload) {
  const def = TASKS[task];
  if (!def) throw new Error(`Unknown task ${task}`);
  const prompt = `${SYSTEM}\n\n${def.prompt(payload)}${jsonInstruction(def.schema(payload))}`;
  try {
    const data = await sample.json(prompt, { modelTier: def.effort === 'medium' ? 'default' : 'quick' });
    return def.post ? def.post(data, payload) : data;
  } catch (e) {
    if (e && e.code) disableViewer(e.code);
    throw new Error(e?.code || e?.message || 'AI error');
  }
}

/** Run an AI task. Always resolves: { data, source: 'ai' | 'local', error? } */
export async function aiTask(task, payload, fallback, { timeout = 120000 } = {}) {
  if (!aiStatus.ai) return { data: fallback(), source: 'local' };
  try {
    if (aiStatus.mode === 'viewer') return { data: await runViewer(task, payload), source: 'ai' };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, payload }), signal: ctrl.signal });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      return { data: j.data, source: 'ai' };
    } finally { clearTimeout(timer); }
  } catch (err) {
    console.warn(`[skyline] AI task "${task}" fell back to the local engine:`, err.message);
    return { data: fallback(), source: 'local', error: err.message };
  }
}

/** Stream a mentor reply. Calls onText(fullTextSoFar). Throws if AI is unavailable. */
export async function aiChat(messages, context, onText) {
  if (aiStatus.mode === 'viewer') {
    const rules = `${SYSTEM}\n${CHAT_RULES}\n\nStudent context (JSON):\n${JSON.stringify(context).slice(0, 12000)}\n\nThe conversation follows. Reply to the student's last message.`;
    const turns = messages.filter((m) => m.content?.trim()).slice(-12).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));
    while (turns.length && turns[0].role !== 'user') turns.shift();
    try {
      const { text } = await sample([{ role: 'user', content: rules }, ...turns], { cache: false, modelTier: 'quick', onText: ({ text: t }) => onText(t) });
      return text;
    } catch (e) {
      if (e?.code) disableViewer(e.code);
      throw new Error(e?.code || 'AI error');
    }
  }
  const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, context }) });
  if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
    onText(text);
  }
  return text;
}
