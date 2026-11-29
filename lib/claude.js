// Claude integration for Skyline (server side).
// Task prompts + JSON schemas live in public/js/prompts.js (shared with the browser build).
// Every task returns schema-validated JSON via structured outputs; the mentor chat streams.
import Anthropic from "@anthropic-ai/sdk";
import { TASKS, SYSTEM, CHAT_RULES } from "../public/js/prompts.js";

export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client;
function getClient() {
  if (!client) client = new Anthropic({ maxRetries: 2, timeout: 120_000 });
  return client;
}
const clip = (s, n) => String(s ?? "").slice(0, n);

async function callJSON({ prompt, schema, effort }) {
  const c = getClient();
  const params = {
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort, format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: prompt }],
  };
  let res;
  try {
    // Server-side fallback: if a safety classifier declines, the API re-runs the request on a fallback model.
    res = await c.beta.messages.create({ ...params, betas: [FALLBACK_BETA], fallbacks: "default" });
  } catch (err) {
    if (err instanceof Anthropic.BadRequestError) res = await c.messages.create(params);
    else throw err;
  }
  if (res.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (res.stop_reason === "max_tokens") throw new Error("The response was cut off.");
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  return JSON.parse(text);
}

export async function runTask(task, payload) {
  const def = TASKS[task];
  if (!def) throw new Error(`Unknown task: ${task}`);
  const data = await callJSON({ prompt: def.prompt(payload), schema: def.schema(payload), effort: def.effort });
  return def.post ? def.post(data, payload) : data;
}

export async function streamChat({ messages, context }, write) {
  const c = getClient();
  const history = (Array.isArray(messages) ? messages : [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role, content: clip(m.content, 4000) }));
  while (history.length && history[0].role !== "user") history.shift();
  if (!history.length) throw new Error("No user message");

  const params = {
    model: MODEL,
    max_tokens: 4000,
    system: `${SYSTEM}\n${CHAT_RULES}\n\nStudent context (JSON):\n${clip(JSON.stringify(context || {}), 12000)}`,
    output_config: { effort: "low" },
    messages: history,
  };

  let wrote = false;
  const pump = async (stream) => {
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        wrote = true;
        write(event.delta.text);
      }
    }
  };
  try {
    await pump(c.beta.messages.stream({ ...params, betas: [FALLBACK_BETA], fallbacks: "default" }));
  } catch (err) {
    if (wrote || !(err instanceof Anthropic.BadRequestError)) throw err;
    await pump(c.messages.stream(params));
  }
}
