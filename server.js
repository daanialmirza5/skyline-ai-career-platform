import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleStatus, handleAI, handleChat } from "./lib/handlers.js";
import { aiEnabled, MODEL } from "./lib/claude.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "200kb" }));
app.get("/api/status", handleStatus);
app.post("/api/ai", handleAI);
app.post("/api/chat", handleChat);
app.use(express.static(path.join(here, "public"), { extensions: ["html"] }));

// On Vercel the exported app runs as a serverless function (static files come from /public via the CDN).
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`\n  Skyline running → http://localhost:${PORT}`);
    console.log(aiEnabled() ? `  AI: Claude (${MODEL}) connected\n` : "  AI: no ANTHROPIC_API_KEY found — running on the local engine\n");
  });
}

export default app;
