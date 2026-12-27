// LLM layer: NVIDIA Nemotron through NVIDIA's OpenAI-compatible endpoint.
// Uses the server's NVIDIA_API_KEY.
import { AsyncLocalStorage } from "node:async_hooks";

const store = new AsyncLocalStorage();
const BASE_URL = process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1";
export const LLM_MODEL = process.env.NVIDIA_MODEL || "nvidia/nemotron-3-ultra-550b-a55b";

// Tried in order when the main model is down (NVIDIA takes hosted models offline without notice).
const BACKUP_MODELS = (process.env.NVIDIA_BACKUP_MODELS ||
  "nvidia/nemotron-3.5-super-vl-120b-a12b,nvidia/nemotron-3.5-lightning-30b-a3b").split(",").map((m) => m.trim()).filter(Boolean);
const SKIP_MS = 10 * 60 * 1000;
const downUntil = new Map(); // model -> time until which it is skipped

export function llmKeyMiddleware(req, _res, next) {
  const key = (process.env.NVIDIA_API_KEY || "").trim();
  store.run({ key }, next);
}

export const llmKey = () => store.getStore()?.key || process.env.NVIDIA_API_KEY || "";

export function requireKey(_req, res, next) {
  if (llmKey()) return next();
  return res.status(401).json({ code: "NEED_KEY", error: "AI is not configured on the server." });
}

/** Models to try for a request: the wanted one first, then the backups, leaving out any that just failed. */
export function modelOrder(model, now = Date.now()) {
  const all = [...new Set([model, ...BACKUP_MODELS])];
  const up = all.filter((m) => (downUntil.get(m) || 0) <= now);
  return up.length ? up : all;
}

async function ask(model, messages, { temperature, maxTokens, json }) {
  const body = {
    model,
    messages,
    temperature,
    top_p: 0.95,
    max_tokens: maxTokens,
    chat_template_kwargs: { enable_thinking: false },
  };
  if (json) body.response_format = { type: "json_object" };

  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${llmKey()}` },
    body: JSON.stringify(body),
    // Short enough that a backup still fits in the 60 s a request may take on Vercel.
    signal: AbortSignal.timeout(Number(process.env.NVIDIA_TIMEOUT_MS) || (maxTokens > 4096 ? 45000 : 25000)),
  });
  if (!res.ok) {
    const txt = await res.text();
    const err = new Error(`Nemotron error ${res.status}: ${txt.slice(0, 500)}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const text = (data?.choices?.[0]?.message?.content || "")
    // Strip markdown fences if the model added them.
    .replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  if (!text) throw new Error("Nemotron returned an empty answer");
  return text;
}

/** Single-turn chat completion. Returns the assistant text. Moves on to the next Nemotron model when one is down. */
export async function chat(prompt, { system, temperature = 0.6, maxTokens = 4096, json = false, model = LLM_MODEL } = {}) {
  if (!llmKey()) throw new Error("NEED_KEY");
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: prompt });

  let last;
  for (const m of modelOrder(model)) {
    try {
      // Not every model takes response_format, so only the wanted one gets it; the prompts ask for JSON anyway.
      const text = await ask(m, messages, { temperature, maxTokens, json: json && m === model });
      downUntil.delete(m);
      return text;
    } catch (err) {
      if (err.status === 401 || err.status === 403) throw err; // the key is refused, no model will answer
      console.warn(`${m} failed: ${err.message}`);
      downUntil.set(m, Date.now() + SKIP_MS);
      last = err;
    }
  }
  throw last;
}

/** Reads the JSON object in a model's answer, repairing what models get wrong: raw line breaks and tabs
 *  inside strings, backslashes that aren't escapes, and trailing commas. Throws when it still isn't JSON. */
export function parseModelJson(text) {
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON in the answer");
  const raw = text.slice(start, end + 1);
  try { return JSON.parse(raw); } catch { /* repair below */ }
  let out = "", inString = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (!inString) {
      if (c === '"') inString = true;
      if (c === "," && /^\s*[}\]]/.test(raw.slice(i + 1, i + 200))) continue;
      out += c;
    } else if (c === "\\") {
      const next = raw[i + 1] ?? "";
      const valid = /["\\/bfnrt]/.test(next) || (next === "u" && /^[0-9a-fA-F]{4}$/.test(raw.slice(i + 2, i + 6)));
      out += valid ? c + next : "\\\\";
      if (valid) i++;
    } else if (c === "\n") out += "\\n";
    else if (c === "\r") out += "\\r";
    else if (c === "\t") out += "\\t";
    else { if (c === '"') inString = false; out += c; }
  }
  return JSON.parse(out);
}

/** Speech-to-text for a WAV buffer with Nemotron omni (accepts audio input). */
export async function transcribeWav(buffer) {
  if (!llmKey()) throw new Error("NEED_KEY");
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${llmKey()}` },
    body: JSON.stringify({
      model: process.env.NVIDIA_ASR_MODEL || "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
      messages: [{ role: "user", content: [
        { type: "input_audio", input_audio: { data: buffer.toString("base64"), format: "wav" } },
        { type: "text", text: "Transcribe exactly what the speaker says, word for word, including filler words like um and uh. Output only the transcript. If nobody speaks, output nothing." },
      ] }],
      temperature: 0,
      max_tokens: 2048,
      chat_template_kwargs: { enable_thinking: false },
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`Nemotron ASR ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return (data?.choices?.[0]?.message?.content || "").trim();
}
