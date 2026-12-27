// Runs code on Judge0 CE, or on Wandbox when Judge0 is down. Both public servers are free and need no key;
// set JUDGE0_URL (and JUDGE0_KEY for RapidAPI) to use another Judge0. Judge0 gets a batch and is then polled,
// because its public server no longer lets a request wait for the result.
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

async function onJudge0(language, code, inputs, { limitMs = 15000, everyMs = 600 } = {}) {
  const id = LANG[language];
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

const WANDBOX = "https://wandbox.org/api";
const WANDBOX_NAME = { python: /^cpython-3\.\d+\.\d+$/, java: /^openjdk-/, cpp: /^gcc-\d+\.\d+\.\d+$/, "c++": /^gcc-\d+\.\d+\.\d+$/, javascript: /^nodejs-\d/ };
const WANDBOX_LANG = { python: "Python", java: "Java", cpp: "C++", "c++": "C++", javascript: "JavaScript" };
let compilers; // the list changes when Wandbox updates its versions, so it is read once per server start

async function wandboxCompiler(language) {
  compilers ||= fetch(`${WANDBOX}/list.json`, { signal: AbortSignal.timeout(10000) })
    .then((r) => { if (!r.ok) throw new Error(`Wandbox error ${r.status}`); return r.json(); })
    .catch((e) => { compilers = undefined; throw e; });
  const names = (await compilers).filter((c) => c.language === WANDBOX_LANG[language] && WANDBOX_NAME[language]?.test(c.name)).map((c) => c.name);
  if (!names.length) throw new Error(`Wandbox has no compiler for ${language}`);
  return names.sort((a, b) => b.localeCompare(a, "en", { numeric: true }))[0];
}

async function onWandbox(language, code, inputs) {
  const compiler = await wandboxCompiler(language);
  // Wandbox saves Java as prog.java, where a public class called Main isn't allowed.
  const source = language === "java" ? code.replace(/\bpublic\s+(?=(?:final\s+)?class\b)/g, "") : code;
  const ask = async (stdin) => {
    const r = await fetch(`${WANDBOX}/compile.json`, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(12000),
      body: JSON.stringify({ compiler, code: source, stdin: String(stdin ?? ""), save: false }),
    });
    if (!r.ok) throw new Error(`Wandbox error ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    const plain = (t) => (t || "").replace(/\/home\/wandbox\//g, "");
    const stdout = j.program_output || "", failed = String(j.status ?? "") !== "0";
    const stderr = plain(j.program_error) || (j.signal ? `Stopped: ${j.signal}` : "");
    const compiled = plain(j.compiler_error);
    return {
      language, engine: "wandbox",
      compile: compiled ? { stderr: compiled, code: failed && !stdout && !stderr ? 1 : 0 } : undefined,
      run: { stdout, stderr, output: stdout + stderr, code: failed ? 1 : 0 },
      metrics: { status: failed ? "Failed" : "Accepted", timeMs: null, memoryKb: null },
    };
  };
  // A run now and then gets stuck in Wandbox's queue, and a second try goes straight through.
  const one = (stdin) => ask(stdin).catch(() => ask(stdin));
  // A few at a time, to go easy on a free service.
  const out = [];
  for (let i = 0; i < inputs.length; i += 4) out.push(...await Promise.all(inputs.slice(i, i + 4).map(one)));
  return out;
}

const SKIP_MS = 5 * 60 * 1000;
let judge0DownUntil = 0;

/** Runs the same program once per input. Resolves to one result per input, in order. */
export async function runAll(lang, code, inputs, options) {
  const language = String(lang).toLowerCase();
  if (!LANG[language]) throw new Error(`Unsupported language: ${lang}`);
  if (!inputs.length) return [];
  let first;
  if (Date.now() >= judge0DownUntil) {
    try { return await onJudge0(language, code, inputs, options); }
    catch (e) {
      first = e.message;
      judge0DownUntil = Date.now() + SKIP_MS;
      console.warn("Judge0 is down, using Wandbox:", first.slice(0, 120));
    }
  }
  try { return await onWandbox(language, code, inputs); }
  catch (e) { throw new Error(first ? `${first.slice(0, 200)}; ${e.message}` : e.message); }
}

export const forgetOutages = () => { judge0DownUntil = 0; compilers = undefined; };

const norm = (x) => String(x).replace(/\r/g, "").trim().split("\n").map((l) => l.trim().replace(/\s+/g, " ")).join("\n");
export const sameOutput = (a, b) => norm(a) === norm(b);
