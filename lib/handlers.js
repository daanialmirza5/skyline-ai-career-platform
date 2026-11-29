// HTTP handlers shared by the Express server (server.js) and Vercel functions (api/*.js).
import Anthropic from "@anthropic-ai/sdk";
import { aiEnabled, MODEL, runTask, streamChat } from "./claude.js";

// Tiny in-memory rate limiter (per instance) to protect a hosted API key.
const hits = new Map();
function limited(req, max = 40) {
  const ip = (req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "local").toString().split(",")[0].trim();
  const now = Date.now();
  const rec = hits.get(ip) || { n: 0, t: now };
  if (now - rec.t > 60_000) { rec.n = 0; rec.t = now; }
  rec.n++;
  hits.set(ip, rec);
  return rec.n > max;
}

function describe(err) {
  if (err instanceof Anthropic.AuthenticationError) return "Invalid Anthropic API key";
  if (err instanceof Anthropic.RateLimitError) return "AI rate limit reached — try again shortly";
  if (err instanceof Anthropic.APIError) return `AI error ${err.status ?? ""}`.trim();
  return err?.message || "AI error";
}

export function handleStatus(req, res) {
  const on = aiEnabled();
  res.status(200).json({ ai: on, model: on ? MODEL : null });
}

export async function handleAI(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST only" });
  if (!aiEnabled()) return res.status(503).json({ ok: false, error: "AI not configured" });
  if (limited(req)) return res.status(429).json({ ok: false, error: "Too many requests" });
  const { task, payload } = req.body || {};
  const started = Date.now();
  try {
    const data = await runTask(task, payload || {});
    console.log(`[ai] ${task} ok in ${Date.now() - started}ms`);
    res.status(200).json({ ok: true, data });
  } catch (err) {
    console.error(`[ai] ${task} failed:`, describe(err));
    res.status(502).json({ ok: false, error: describe(err) });
  }
}

export async function handleChat(req, res) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST only" });
  if (!aiEnabled()) return res.status(503).json({ ok: false, error: "AI not configured" });
  if (limited(req)) return res.status(429).json({ ok: false, error: "Too many requests" });
  let started = false;
  try {
    await streamChat(req.body || {}, (chunk) => {
      if (!started) {
        res.status(200);
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        started = true;
      }
      res.write(chunk);
    });
    if (!started) res.status(200).setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end();
  } catch (err) {
    console.error("[chat] failed:", describe(err));
    if (!started) res.status(502).json({ ok: false, error: describe(err) });
    else res.end();
  }
}
