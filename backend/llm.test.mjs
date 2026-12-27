import test from "node:test";
import assert from "node:assert/strict";

process.env.NVIDIA_API_KEY = "test";
process.env.NVIDIA_MODEL = "main";
process.env.NVIDIA_BACKUP_MODELS = "second,third";
const { chat, modelOrder, parseModelJson } = await import("./llm.js");

let calls, answers;
const reply = (status, text) => new Response(status === 200 ? JSON.stringify({ choices: [{ message: { content: text } }] }) : text, { status });
globalThis.fetch = async (_url, init) => {
  const body = JSON.parse(init.body);
  calls.push(body);
  return answers[body.model]();
};

test("moves to the next model when the main one is down, then skips it", async () => {
  calls = [];
  answers = { main: () => reply(400, "DEGRADED function cannot be invoked"), second: () => reply(200, "```json\n{\"a\":1}\n```") };
  assert.equal(await chat("hi", { json: true }), "{\"a\":1}");
  assert.deepEqual(calls.map((c) => c.model), ["main", "second"]);
  assert.ok(calls[0].response_format && !calls[1].response_format);
  assert.deepEqual(modelOrder("main"), ["second", "third"]);
  assert.equal(modelOrder("main", Date.now() + 11 * 60 * 1000)[0], "main");
});

test("stops at once when the key is refused", async () => {
  calls = [];
  answers = { second: () => reply(401, "no"), third: () => reply(200, "never") };
  await assert.rejects(chat("hi"), /401/);
  assert.equal(calls.length, 1);
});

test("reads JSON with the mistakes models make", () => {
  const broken = 'Here you go: {"questions": [{"text": "Line one\nline two", "reference": "print(\\"a\\\\n\\")\n\tre.match(\'\\d+\')", "tests": [{"stdin": "1 2",},],}]} done';
  const q = parseModelJson(broken).questions[0];
  assert.equal(q.text, "Line one\nline two");
  assert.ok(q.reference.includes("\\d+") && q.reference.includes('"a\\n"'));
  assert.equal(q.tests[0].stdin, "1 2");
  assert.throws(() => parseModelJson("sorry"));
});
