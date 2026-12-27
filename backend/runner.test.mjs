import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { runAll, sameOutput, forgetOutages } from "./runner.js";
import { splitTests } from "./problems.js";

beforeEach(forgetOutages);

const b = (s) => Buffer.from(s).toString("base64");
const json = (o, status = 200) => new Response(JSON.stringify(o), { status });

test("submits a batch, polls until it is done and keeps the order", async (t) => {
  let polls = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.ok(!String(url).includes("wait=true"));
    if (init.method === "POST") {
      assert.equal(JSON.parse(init.body).submissions.length, 2);
      return json([{ token: "a" }, { token: "b" }], 201);
    }
    polls++;
    if (polls === 1) return json({ submissions: [{ token: "a", status: { id: 3 } }, { token: "b", status: { id: 2 } }] });
    return json({ submissions: [
      { token: "b", stdout: null, stderr: null, message: null, status: { id: 5, description: "Time Limit Exceeded" } },
      { token: "a", stdout: b("café\n"), status: { id: 3, description: "Accepted" }, time: "0.02", memory: 3000 },
    ] });
  });
  const [x, y] = await runAll("python", "print(1)", ["1", "2"], { everyMs: 1 });
  assert.equal(x.run.stdout, "café\n");
  assert.equal(x.run.code, 0);
  assert.equal(x.metrics.timeMs, 20);
  assert.equal(y.run.stderr, "Time Limit Exceeded");
  assert.equal(y.run.code, 1);
});

test("a compile error is reported once, as a compile error", async (t) => {
  t.mock.method(globalThis, "fetch", async (_u, init) => init.method === "POST" ? json([{ token: "a" }])
    : json({ submissions: [{ token: "a", compile_output: b("missing ;"), status: { id: 6, description: "Compilation Error" } }] }));
  const [x] = await runAll("java", "x", [""], { everyMs: 1 });
  assert.deepEqual(x.compile, { stderr: "missing ;", code: 1 });
  assert.equal(x.run.stderr, "");
});

test("when both servers refuse, the error carries both reasons", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => json({ error: "no" }, String(url).includes("wandbox") ? 503 : 400));
  await assert.rejects(runAll("python", "x", [""]), /Judge0 error 400.*Wandbox error 503/);
});

test("Wandbox takes over when Judge0 is down, on its newest stable compiler", async (t) => {
  let judge0 = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).includes("judge0")) { judge0++; return new Response("bad gateway", { status: 502 }); }
    if (String(url).endsWith("list.json")) return json([
      { language: "Java", name: "openjdk-jdk-21+35" }, { language: "Java", name: "openjdk-jdk-22+36" },
      { language: "Python", name: "cpython-head" }, { language: "Python", name: "cpython-3.9.25" }, { language: "Python", name: "cpython-3.13.18" },
    ]);
    const body = JSON.parse(init.body);
    if (body.compiler.startsWith("openjdk")) {
      assert.equal(body.code, "class Main { public static void main(String[] a) {} }");
      return json({ status: "1", compiler_error: "missing ;" });
    }
    assert.equal(body.compiler, "cpython-3.13.18");
    return body.stdin === "bad" ? json({ status: "1", program_error: "ValueError" }) : json({ status: "0", program_output: body.stdin + "\n" });
  });
  const runs = await runAll("python", "print(input())", ["1", "bad", "3", "4", "5"]);
  assert.deepEqual(runs.map((r) => r.run.stdout), ["1\n", "", "3\n", "4\n", "5\n"]);
  assert.equal(runs[1].run.stderr, "ValueError");
  const [java] = await runAll("java", "public class Main { public static void main(String[] a) {} }", [""]);
  assert.deepEqual(java.compile, { stderr: "missing ;", code: 1 });
  assert.equal(judge0, 1); // not asked again while it is down
});

test("a run that fails once on Wandbox is tried again", async (t) => {
  let tries = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).includes("judge0")) return new Response("", { status: 502 });
    if (String(url).endsWith("list.json")) return json([{ language: "Python", name: "cpython-3.13.18" }]);
    return ++tries === 1 ? new Response("busy", { status: 500 }) : json({ status: "0", program_output: "ok" });
  });
  const [r] = await runAll("python", "x", [""]);
  assert.equal(r.run.stdout, "ok");
});

test("tests pasted into the problem text are cut out and kept", () => {
  const { text, tests } = splitTests('Question 1: Ratings\nFind the minimum.\n\nTests:\n{"stdin": "3 2\\n5 5 5\\n", "expected": "5 5\\n"}\n{"stdin": "a \\"b\\"", "expected": "c"}');
  assert.equal(text, "Ratings\nFind the minimum.");
  assert.deepEqual(tests, [{ stdin: "3 2\n5 5 5\n", expected: "5 5\n" }, { stdin: 'a "b"', expected: "c" }]);
  assert.deepEqual(splitTests("Count the tests: how many pass?"), { text: "Count the tests: how many pass?", tests: [] });
  assert.equal(splitTests('Sum\nTest cases: [{"stdin":"1","expected":"1"}]').tests.length, 1);
});

test("output is compared without caring about spacing at line ends", () => {
  assert.ok(sameOutput("1 2 \r\n3\n", "1 2\n3"));
  assert.ok(!sameOutput("1 2", "12"));
});
