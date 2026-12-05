// Claude integration. Every agent call returns schema-validated JSON (structured outputs) and every
// agent has a deterministic local fallback, so the platform works — and stays explainable — without a key.
import Anthropic from '@anthropic-ai/sdk';

export const MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

const SYSTEM = `You are an agent inside Skyline Campus, a placement-intelligence platform used by an Indian college's
Training & Placement (T&P) cell. Rules: be accurate and conservative; never invent facts about a student; base every
judgement on the evidence provided; give short plain-language reasons a student or officer can understand. Your
output is a PROPOSAL — a human officer approves anything that affects a student's candidacy.`;

let client;
const getClient = () => (client ||= new Anthropic({ maxRetries: 2, timeout: 90_000 }));

/** Structured-output call. Throws if AI is unavailable so callers fall back to the local engine. */
export async function structured({ prompt, schema, effort = 'low', maxTokens = 4000 }) {
  if (!aiEnabled()) throw new Error('AI disabled');
  const c = getClient();
  const params = {
    model: MODEL, max_tokens: maxTokens, system: SYSTEM,
    output_config: { effort, format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content: prompt }],
  };
  let res;
  try { res = await c.beta.messages.create({ ...params, betas: [FALLBACK_BETA], fallbacks: 'default' }); }
  catch (err) { if (err instanceof Anthropic.BadRequestError) res = await c.messages.create(params); else throw err; }
  if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') throw new Error(`AI stop: ${res.stop_reason}`);
  return JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
}

/** Run `ai()` if a key is configured, else (or on any failure) `local()`. Returns { data, source }. */
export async function withFallback(ai, local) {
  if (aiEnabled()) {
    try { return { data: await ai(), source: 'claude' }; }
    catch (e) { console.warn('[ai] falling back to local engine:', e.message); }
  }
  return { data: await local(), source: 'local' };
}

// schema helpers
export const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const str = { type: 'string' };
export const num = { type: 'number' };
export const int = { type: 'integer' };
export const arr = (items) => ({ type: 'array', items });
export const enm = (values) => ({ type: 'string', enum: values });
