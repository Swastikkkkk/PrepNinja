// Tidies the coding problems a model writes, and keeps only the tests its own solution passes.
import { chat, parseModelJson } from "./llm.js";
import { runAll, sameOutput } from "./runner.js";

const FAST = () => process.env.NVIDIA_FAST_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b";

/** Models sometimes paste the tests under the problem text. Cuts them off and returns them. */
export function splitTests(raw) {
  const text = String(raw || "").replace(/^\s*Question\s*\d+\s*[:.]\s*/i, "").trim();
  const at = text.search(/\n\s*\**(?:sample |example )?(?:tests?|test cases?)\**\s*:?\**\s*\n?\s*(?=[[{]\s*[{"])/i);
  if (at < 0) return { text, tests: [] };
  const tests = [];
  for (const m of text.slice(at).matchAll(/\{\s*"stdin"\s*:\s*"(?:[^"\\]|\\[\s\S])*"\s*,\s*"expected"\s*:\s*"(?:[^"\\]|\\[\s\S])*"\s*\}/g)) {
    try { tests.push(parseModelJson(m[0])); } catch { /* skip a broken one */ }
  }
  return { text: text.slice(0, at).trim(), tests };
}

/** The tests that the reference solution really passes. */
async function passing(reference, tests) {
  if (!reference || !tests.length) return [];
  const runs = await runAll("python", reference, tests.map((t) => String(t.stdin ?? "")));
  return tests
    .map((t) => ({ stdin: String(t.stdin ?? ""), expected: String(t.expected ?? "").trim() }))
    .filter((t, i) => sameOutput(runs[i].run.stdout, t.expected));
}

async function rewriteTests(text) {
  const answer = parseModelJson(await chat(`Here is a coding problem:

${text}

Write a correct Python 3 solution that reads standard input and prints the answer, and 4 small test cases, one of them an edge case. Work out each expected output by hand.
Answer with JSON only: {"reference": "python source", "tests": [{"stdin": "...", "expected": "..."}]}`,
    { temperature: 0.2, maxTokens: 2500, model: FAST() }));
  return { reference: answer.reference, tests: Array.isArray(answer.tests) ? answer.tests.slice(0, 8) : [] };
}

export async function checkProblem(q, { mayRewrite = () => true } = {}) {
  const { text, tests: pasted } = splitTests(q.text);
  let tests = (Array.isArray(q.tests) && q.tests.length ? q.tests : pasted).filter((t) => t && typeof t === "object").slice(0, 8);
  let valid = [];
  try {
    valid = await passing(q.reference, tests);
    if (valid.length < 2 && mayRewrite()) {
      const again = await rewriteTests(text);
      const better = await passing(again.reference, again.tests);
      if (better.length > valid.length) { valid = better; tests = again.tests; }
    }
  } catch (e) { console.warn("Couldn't check a problem:", e.message); }
  return {
    id: q.id, text,
    difficulty: ["easy", "medium", "hard"].includes(q.difficulty) ? q.difficulty : "medium",
    tests: valid, testsGenerated: tests.length, validated: valid.length >= 2,
  };
}
