// Runs code on Judge0 CE. The public server is free and needs no key; set JUDGE0_URL (and JUDGE0_KEY for
// RapidAPI) to use another one. Submits a batch, then polls, because the public server no longer lets a
// request wait for its result.
const LANG = { python: 71, java: 62, cpp: 54, "c++": 54, javascript: 63, c: 50 };
const FIELDS = "token,stdout,stderr,compile_output,message,status,time,memory";

const enc = (s) => Buffer.from(String(s ?? ""), "utf8").toString("base64");
const dec = (s) => (s ? Buffer.from(s, "base64").toString("utf8") : "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function server() {
  const url = (process.env.JUDGE0_URL || "https://ce.judge0.com").replace(/\/+$/, "");
  const headers = { "Content-Type": "application/json" };
  if (process.env.JUDGE0_KEY) {
    headers["X-RapidAPI-Key"] = process.env.JUDGE0_KEY;
    headers["X-RapidAPI-Host"] = new URL(url).host;
  }
  return { url, headers };
}

async function call(path, init = {}) {
  const { url, headers } = server();
  const res = await fetch(url + path, { ...init, headers, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Judge0 error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

function shape(language, j) {
  const stdout = dec(j.stdout), compiled = dec(j.compile_output), id = j.status?.id;
  // A run that was stopped (time limit, crash) may print nothing, so say what happened.
  const stderr = dec(j.stderr) || (id > 4 && !compiled ? dec(j.message) || j.status.description : "");
  return {
    language, engine: "judge0",
    compile: compiled ? { stderr: compiled, code: id === 6 ? 1 : 0 } : undefined,
    run: { stdout, stderr, output: stdout + stderr, code: id === 3 ? 0 : 1 },
    metrics: { status: j.status?.description, timeMs: j.time ? Math.round(parseFloat(j.time) * 1000) : null, memoryKb: j.memory ?? null },
  };
}

/** Runs the same program once per input. Resolves to one result per input, in order. */
export async function runAll(language, code, inputs, { limitMs = 25000, everyMs = 600 } = {}) {
  const id = LANG[String(language).toLowerCase()];
  if (!id) throw new Error(`Unsupported language: ${language}`);
  if (!inputs.length) return [];
  const sent = await call("/submissions/batch?base64_encoded=true", {
    method: "POST",
    body: JSON.stringify({ submissions: inputs.map((stdin) => ({ language_id: id, source_code: enc(code), stdin: enc(stdin), cpu_time_limit: 5, memory_limit: 256000 })) }),
  });
  const tokens = sent.map((s) => s.token);
  if (tokens.some((t) => !t)) throw new Error(`Judge0 refused the program: ${JSON.stringify(sent).slice(0, 200)}`);

  const until = Date.now() + limitMs;
  for (;;) {
    await sleep(everyMs);
    const { submissions } = await call(`/submissions/batch?tokens=${tokens.join(",")}&base64_encoded=true&fields=${FIELDS}`);
    // 1 is queued, 2 is running
    if (submissions.every((s) => s && s.status?.id > 2)) {
      const byToken = new Map(submissions.map((s) => [s.token, s]));
      return tokens.map((t) => shape(language, byToken.get(t)));
    }
    if (Date.now() > until) throw new Error("The code runner took too long to answer");
  }
}

const norm = (x) => String(x).replace(/\r/g, "").trim().split("\n").map((l) => l.trim().replace(/\s+/g, " ")).join("\n");
export const sameOutput = (a, b) => norm(a) === norm(b);
