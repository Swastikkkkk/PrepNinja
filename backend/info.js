// info.js — Nemotron + Compile proxy with Topic-Specific Generation + Code Evaluation
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { pathToFileURL } from "url";
import { llmKeyMiddleware, requireKey, chat, parseModelJson } from "./llm.js";
import { runAll } from "./runner.js";
import { checkProblem } from "./problems.js";
dotenv.config();
// Node 20+ has a global fetch.

const app = express();
app.use(cors());
app.use(llmKeyMiddleware);
app.use(express.json({ limit: "1mb" }));

// ---------- CONFIG ----------


// ----------------------------

const TOPIC_GUIDES = {
  'arrays': 'Focus on array manipulation, searching, sorting, subarray problems (max sum), two-pointer technique, sliding window, prefix sums, matrix problems, and array rotation.',
  'linked-lists': 'Focus on linked list operations, node manipulation, reversal (iterative and recursive), cycle detection (Floyd\'s algorithm), merge operations, deletion, finding middle, and slow-fast pointer technique.',
  'stacks': 'Focus on stack operations, expression evaluation, parentheses matching, next greater element, monotonic stacks, postfix notation, and stack-based DFS problems.',
  'queues': 'Focus on queue operations, BFS algorithms, sliding window maximum, circular queues, deque problems, and level-order traversal.',
  'trees': 'Focus on binary tree traversal (inorder, preorder, postorder), BST operations, tree balancing, LCA (Lowest Common Ancestor), diameter, height problems, and recursive tree manipulation.',
  'graphs': 'Focus on graph algorithms, DFS and BFS, shortest path (Dijkstra, Bellman-Ford), topological sort, cycles detection, connected components, and strongly connected components.',
  'hash-tables': 'Focus on hashing, collision resolution, hash map/dictionary problems, duplicate detection, anagrams, frequency counting, and two-sum variants.',
  'heaps': 'Focus on min/max heaps, heap operations (insert, delete, heapify), heap sort, k largest/smallest elements, median finding, and priority queue problems.',
  'sorting': 'Focus on sorting algorithms (QuickSort, MergeSort, TimSort, HeapSort), time/space complexity analysis, partition schemes, and handling edge cases like duplicates.',
  'recursion': 'Focus on recursive problems, backtracking with pruning, base cases and recursive relations, memoization, permutations, combinations, and N-Queens type problems.',
  'dynamic-programming': 'Focus on DP problems with overlapping subproblems, memoization vs tabulation, optimal substructure identification, coin change, knapsack, and DP on strings.',
  'strings': 'Focus on string manipulation, pattern matching (KMP, Rabin-Karp), anagrams, palindromes, substring problems, string compression, and character frequency problems.'
};

app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});

/**
 * POST /api/generate
 * Body: { role: string, topics?: string }
 */
app.post("/api/generate", requireKey, async (req, res) => {
  const { role = "software engineer", topics = "data structures" } = req.body || {};
  const topicGuide = TOPIC_GUIDES[topics.toLowerCase()] || 'general relevant data structure and algorithm concepts';

  const prompt = `You are an expert technical interview assistant specializing in Data Structures & Algorithms.

TOPIC: ${topics.toUpperCase()}
ROLE: ${role}

Generate 2 DISTINCT and SPECIFIC technical interview questions for a ${role} candidate.

FOCUS AREAS for ${topics.toUpperCase()}:
${topicGuide}

REQUIREMENTS:
- Each question must be UNIQUE and test DIFFERENT concepts within the topic
- Include specific problem statements with clear requirements
- Mention expected Time and Space complexity requirements
- Questions should be progressively harder (Q1 medium, Q2 hard)
- Use realistic coding scenarios
- AVOID generic or vague questions
- Add constraints and edge cases to make questions specific

INPUT/OUTPUT CONTRACT:
- Every question reads ALL input from standard input and prints the answer to standard output.
- Describe the exact input format and output format inside the question text.
- Keep the test cases and the solution out of the question text. They go in their own fields only.
- Provide 4 test cases (stdin and exact expected stdout) including at least one edge case.
- Provide a correct reference solution in Python 3 that reads stdin and prints stdout.

RESPONSE FORMAT (JSON ONLY, NO MARKDOWN):
{
  "questions": [
    {"id": 1, "difficulty": "medium", "text": "Question 1: [problem statement, input format, output format, constraints]",
     "tests": [{"stdin": "...", "expected": "..."}],
     "reference": "python 3 source code"},
    {"id": 2, "difficulty": "hard", "text": "...", "tests": [...], "reference": "..."}
  ]
}

Generate ONLY valid JSON. Do NOT include markdown code blocks or any other text.`;

  try {
    const startedAt = Date.now();
    console.log(`🔍 Generating questions for Topic: ${topics}, Role: ${role}`);
    
    // Models sometimes answer with broken JSON, so ask once more before giving up.
    let parsed = null, problem = "";
    for (const temperature of [0.8, 0.3]) {
      let responseText = "";
      try {
        responseText = await chat(prompt, { temperature, maxTokens: 8192, model: process.env.NVIDIA_FAST_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b" });
      } catch (e) {
        console.error("Nemotron API error:", e.message);
        return res.status(502).json({ error: "The question writer is busy right now. Try again in a minute.", details: e.message });
      }
      try {
        const answer = parseModelJson(responseText);
        if (Array.isArray(answer.questions) && answer.questions.some((q) => q?.text)) { parsed = answer; break; }
        problem = "no questions in the answer";
      } catch (e) { problem = e.message; }
      console.warn("Unusable question set:", problem, responseText.slice(0, 200));
    }
    if (!parsed) {
      return res.status(502).json({ error: "The questions came back garbled. Try again.", details: problem });
    }
    parsed.questions = parsed.questions.filter((q) => q?.text).slice(0, 2);

    // Keep only the tests that the model's own solution passes in the sandbox, so no problem ships with a wrong
    // expected output. A problem left with fewer than two gets new tests, if there is still time to write them.
    const checked = await Promise.all(parsed.questions.map((q) => checkProblem(q, { mayRewrite: () => Date.now() - startedAt < 32000 })));
    console.log(`✅ Generated ${checked.length} questions for ${topics}; validated tests: ${checked.map((q) => `${q.tests.length}/${q.testsGenerated}`).join(", ")}`);
    return res.json({ questions: checked });

  } catch (err) {
    console.error("❌ Nemotron API Error:", err && err.message ? err.message : err);
    return res.status(500).json({ 
      error: "Nemotron API request failed", 
      details: String(err) 
    });
  }
});

/**
 * POST /api/evaluate
 * Body: { question: string, code: string, language: string, topic: string }
 */
app.post("/api/evaluate", requireKey, async (req, res) => {
  const { question, code, language, topic } = req.body || {};

  if (!question || !code || !language) {
    return res.status(400).json({ error: "Missing required fields: question, code, language" });
  }

  const prompt = `You are an expert code reviewer and technical interviewer. Evaluate the following code solution.

QUESTION:
${question}

LANGUAGE: ${language}
TOPIC: ${topic || "Data Structures & Algorithms"}

CODE SOLUTION:
\`\`\`${language}
${code}
\`\`\`

EVALUATION CRITERIA:
1. **Correctness** (2 points): Does the code solve the problem correctly?
2. **Code Quality** (2 points): Is the code clean, readable, and well-structured?
3. **Efficiency** (2 points): Time and space complexity optimization
4. **Edge Cases** (2 points): Does it handle edge cases properly?
5. **Best Practices** (2 points): Follows language conventions and coding standards

Provide a detailed evaluation with:
- Overall score out of 10
- Breakdown of scores for each criterion
- Strengths of the solution
- Areas for improvement
- Suggestions for optimization

RESPONSE FORMAT (JSON ONLY, NO MARKDOWN):
{
  "score": 8.5,
  "breakdown": {
    "correctness": 2,
    "codeQuality": 1.5,
    "efficiency": 2,
    "edgeCases": 1.5,
    "bestPractices": 1.5
  },
  "strengths": ["Strength 1", "Strength 2"],
  "improvements": ["Improvement 1", "Improvement 2"],
  "suggestions": "Detailed suggestions for optimization",
  "summary": "Brief summary of the evaluation"
}

Generate ONLY valid JSON. Do NOT include markdown code blocks.`;

  try {
    console.log(`🔍 Evaluating code for question in ${language}...`);
    
    let responseText = "";
    try {
      responseText = await chat(prompt, { temperature: 0.7 });
    } catch (e) {
      console.error("❌ Nemotron evaluation error:", e.message);
      return res.status(e.status || 502).json({ error: "Nemotron evaluation failed", details: e.message });
    }
    const evaluation = parseModelJson(responseText);

    console.log(`✅ Code evaluated - Score: ${evaluation.score}/10`);
    
    return res.json(evaluation);

  } catch (err) {
    console.error("❌ Evaluation Error:", err && err.message ? err.message : err);
    return res.status(500).json({ 
      error: "Code evaluation failed", 
      details: String(err) 
    });
  }
});

/**
 * POST /api/compile
 * Body: { language: "python"|"java"|"cpp", code, stdin? } for one run,
 * or { language, code, stdins: [...] } for one run per input, answered as { runs: [...] }.
 */
app.post("/api/compile", async (req, res) => {
  const { language, code, stdin, stdins } = req.body || {};
  if (!language || !code) return res.status(400).json({ error: "Missing language or code" });
  const inputs = Array.isArray(stdins) ? stdins.slice(0, 10) : [stdin || ""];
  try {
    const runs = await runAll(language, code, inputs);
    return res.json(Array.isArray(stdins) ? { runs } : runs[0]);
  } catch (err) {
    console.error("Compile error:", err.message);
    return res.status(502).json({ error: "The code runner is not answering. Try again in a moment.", details: err.message });
  }
});

/**
 * GET /api/health
 */
// Runs a one-line program, so a broken sandbox shows up here with its reason.
app.get("/api/health/runner", async (_req, res) => {
  const startedAt = Date.now();
  try {
    const [r] = await runAll("python", "print(int(input()) + 1)", ["1"]);
    const ok = r.run.stdout.trim() === "2";
    res.status(ok ? 200 : 502).json({ ok, engine: r.engine, ms: Date.now() - startedAt, status: r.metrics.status });
  } catch (e) {
    res.status(502).json({ ok: false, ms: Date.now() - startedAt, error: e.message });
  }
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use((err, req, res, next) => {
  console.error("❌ Unhandled error:", err);
  res.status(500).json({ 
    error: "Internal server error", 
    details: err.message 
  });
});

export default app;

// Run standalone with `node info.js`; when imported, server.js mounts it.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Coding server on port ${PORT}`));
}
