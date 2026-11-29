// Client for the Skyline AI API, with graceful fallback to the local engine.
export const aiStatus = { ai: false, model: null, checked: false };

export async function checkStatus() {
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    if (r.ok) Object.assign(aiStatus, await r.json());
  } catch { /* static hosting or offline */ }
  aiStatus.checked = true;
  return aiStatus;
}

export function modelLabel() {
  if (!aiStatus.ai) return 'Local engine';
  const m = aiStatus.model || '';
  const pretty = m.replace(/^claude-/, '').split('-');
  if (!pretty.length) return 'Claude';
  const fam = pretty[0][0].toUpperCase() + pretty[0].slice(1);
  return `Claude ${fam} ${pretty.slice(1).join('.')}`.trim();
}

/**
 * Run an AI task. Always resolves: { data, source: 'ai' | 'local', error? }
 */
export async function aiTask(task, payload, fallback, { timeout = 90000 } = {}) {
  if (!aiStatus.ai) return { data: fallback(), source: 'local' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, payload }),
      signal: ctrl.signal,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return { data: j.data, source: 'ai' };
  } catch (err) {
    console.warn(`[skyline] AI task "${task}" fell back to local engine:`, err.message);
    return { data: fallback(), source: 'local', error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

/** Stream a mentor reply. Calls onText(fullTextSoFar). Throws if AI is unavailable. */
export async function aiChat(messages, context, onText) {
  const r = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, context }),
  });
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
