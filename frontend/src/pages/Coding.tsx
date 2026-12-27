import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import { ArrowRight, Camera, CameraOff, Check, ChevronDown, Clock, Loader2, Play, RotateCcw, Send, Volume2, VolumeX, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, clock, nice } from "@/lib/api";
import { engine } from "@/lib/engine";
import { watchFace, type FaceState } from "@/lib/face";
import { cn } from "@/lib/utils";

type Question = { id?: string; text: string; difficulty?: string; tests?: { stdin: string; expected: string }[] };
type Result = { passed: boolean; input: string; expected: string; actual: string };
type Run = { run?: { stdout?: string; stderr?: string; code?: number }; compile?: { stderr?: string; output?: string; code?: number } };
type NavState = { role?: string; language?: string; topic?: string; perQuestionSeconds?: number };

const STARTER: Record<string, string> = {
  python: "import sys\n\ndef solve(data):\n    # data holds every value from standard input\n    pass\n\nprint(solve(sys.stdin.read().split()))\n",
  java: "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        // read the input, print the answer\n    }\n}\n",
  cpp: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    // read from cin, print the answer\n    return 0;\n}\n",
};
const LANG: Record<string, string> = { python: "Python", java: "Java", cpp: "C++" };
const FACE: Record<FaceState, string> = {
  loading: "Starting camera check", ok: "Facing the screen", away: "Looking away", missing: "No face in view", crowd: "More than one face", off: "Camera check off",
};
const tidy = (s: string) => s.replace(/\r/g, "").trim().split("\n").map((l) => l.trim().replace(/\s+/g, " ")).join("\n");
const outputOf = (r: Run) => ({
  out: r.run?.stdout || "",
  err: r.run?.stderr || r.compile?.stderr || (r.compile?.code ? r.compile?.output : "") || (r.run?.code ? `The program ended with exit code ${r.run.code}.` : ""),
});

/** The first line of a problem is its name when it is short enough to be one. */
const split = (text: string) => {
  const [first, ...rest] = text.replace(/^\s*Question\s*\d+\s*[:.]\s*/i, "").trim().split("\n");
  return first.length <= 80 && rest.length && !/[.?]$/.test(first.trim()) ? { title: first.trim(), body: rest.join("\n").trim() } : { title: "", body: [first, ...rest].join("\n") };
};

export default function Coding() {
  const state = (useLocation().state || {}) as NavState;
  const navigate = useNavigate();
  const topic = state.topic || "arrays";
  const role = state.role || "Software engineer";
  const language = STARTER[state.language || ""] ? state.language! : "python";
  const seconds = state.perQuestionSeconds || 1200;

  const [questions, setQuestions] = useState<Question[]>([]);
  const [error, setError] = useState("");
  const [attemptNo, setAttemptNo] = useState(0);
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(seconds);
  // The editor owns its text. Passing it back on every render (the clock renders each second) can drop keys typed fast.
  const code = useRef(STARTER[language]);
  const [sheet, setSheet] = useState(0); // a new number gives a fresh editor
  const clean = useCallback(() => { code.current = STARTER[language]; setSheet((n) => n + 1); }, [language]);
  const [output, setOutput] = useState<{ out: string; err: string } | null>(null);
  const [results, setResults] = useState<Result[] | null>(null);
  const [best, setBest] = useState<Record<number, { passed: number; total: number }>>({});
  const [busy, setBusy] = useState<"" | "run" | "test">("");
  const [notes, setNotes] = useState<string[]>([]);
  const [toast, setToast] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [face, setFace] = useState<FaceState>("off");
  const [camera, setCamera] = useState(false);

  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const shownAt = useRef(Date.now());
  const q = questions[index];
  const last = index >= questions.length - 1;
  const solved = !!results?.length && results.every((r) => r.passed);

  const say = useCallback((m: string) => setToast(m), []);
  const note = useCallback((m: string) => {
    setNotes((n) => [...n, `${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ${m}`]);
    setToast(m);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    let live = true;
    setError("");
    api<{ questions: Question[] }>("/api/generate", { role, topics: topic })
      .then((d) => { if (!live) return; if (d.questions?.length) setQuestions(d.questions); else setError("No problems came back. Try again."); })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [role, topic, attemptNo]);

  // camera and face check, only if the person turned it on
  useEffect(() => {
    if (!camera || !started || finished) return;
    let live = true;
    let stop = () => {};
    setFace("loading");
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 } } })
      .then((s) => {
        if (!live || !video.current) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        video.current.srcObject = s;
        video.current.play().catch(() => {});
        stop = watchFace(video.current, (f) => {
          setFace(f);
          if (f === "away" || f === "missing" || f === "crowd") note(FACE[f]);
        });
      })
      .catch(() => { if (live) { setCamera(false); setFace("off"); say("The camera isn't available, so the check is off."); } });
    return () => { live = false; stop(); stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setFace("off"); };
  }, [camera, started, finished, note, say]);

  useEffect(() => {
    if (!started || finished) return;
    let was = !!document.fullscreenElement;
    const vis = () => { if (document.hidden) note("Left the tab"); };
    const full = () => { const now = !!document.fullscreenElement; if (was && !now) note("Left full screen"); was = now; };
    document.addEventListener("visibilitychange", vis);
    document.addEventListener("fullscreenchange", full);
    return () => { document.removeEventListener("visibilitychange", vis); document.removeEventListener("fullscreenchange", full); };
  }, [started, finished, note]);

  const quiet = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }, []);
  useEffect(() => quiet, [quiet]);

  const finish = useCallback(() => {
    quiet();
    setFinished(true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    window.scrollTo(0, 0);
  }, [quiet]);

  const next = useCallback(() => {
    if (last) return finish();
    quiet();
    setIndex((i) => i + 1);
    clean();
    setOutput(null);
    setResults(null);
    setLeft(seconds);
    shownAt.current = Date.now();
  }, [last, finish, quiet, clean, seconds]);

  useEffect(() => {
    if (!started || finished) return;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [started, finished, index]);
  useEffect(() => {
    if (started && !finished && left <= 0) { say(last ? "Time's up." : "Time's up. Here is the next problem."); next(); }
  }, [left, started, finished, last, next, say]);

  const begin = () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
    shownAt.current = Date.now();
    setLeft(seconds);
    setStarted(true);
  };

  const execute = (stdin = "") => api<Run>("/api/compile", { language: language === "cpp" ? "c++" : language, code: code.current, stdin }).then(outputOf);

  const run = async () => {
    setBusy("run");
    setResults(null);
    try { setOutput(await execute(q.tests?.[0]?.stdin || "")); }
    catch (e) { setOutput({ out: "", err: (e as Error).message }); }
    setBusy("");
  };

  const test = async () => {
    if (!q.tests?.length) return say("This problem came without tests. Run your code and check the output yourself.");
    setBusy("test");
    setOutput(null);
    const tests = q.tests;
    let done: Result[];
    try {
      const { runs } = await api<{ runs: Run[] }>("/api/compile", { language: language === "cpp" ? "c++" : language, code: code.current, stdins: tests.map((t) => t.stdin) });
      done = tests.map((t, i) => {
        const { out, err } = outputOf(runs[i]);
        return { input: t.stdin, expected: t.expected, actual: out.trim() || err.trim() || "(nothing printed)", passed: tidy(out) === tidy(t.expected) };
      });
    } catch (e) {
      // The runner failed, not the code, so this doesn't count as an attempt.
      setOutput({ out: "", err: (e as Error).message });
      return setBusy("");
    }
    setResults(done);
    const passed = done.filter((r) => r.passed).length;
    setBest((b) => ({ ...b, [index]: { passed: Math.max(passed, b[index]?.passed || 0), total: done.length } }));
    engine.logAttempt({ topic, difficulty: q.difficulty || "medium", testsPassed: passed, testsTotal: done.length, timeMs: Date.now() - shownAt.current, source: "coding-round" })
      .catch((e) => console.warn("Couldn't save the attempt:", e));
    setBusy("");
  };

  const read = async () => {
    if (speaking) return quiet();
    setSpeaking(true);
    try {
      const d = await api<{ audioUrl?: string; audioFile?: string }>("/api/tts", { text: q.text });
      const src = d.audioUrl || d.audioFile;
      if (!src) throw new Error("no audio");
      const a = new Audio(src);
      audio.current = a;
      a.onended = quiet;
      await a.play();
    } catch {
      if (!window.speechSynthesis) return setSpeaking(false);
      const u = new SpeechSynthesisUtterance(q.text);
      u.lang = "en-US";
      u.onend = u.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
    }
  };

  if (error || !questions.length) {
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center px-5 text-center">
        {error ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">The problems didn't load</h1>
            <p className="mt-3 text-muted-foreground">{error}</p>
            <div className="mt-7 flex gap-3">
              <Button onClick={() => setAttemptNo((n) => n + 1)}><RotateCcw /> Try again</Button>
              <Button variant="outline" onClick={() => navigate("/coding")}>Change topic</Button>
            </div>
          </>
        ) : (
          <>
            <Loader2 className="size-7 animate-spin text-muted-foreground" />
            <h1 className="mt-6 text-2xl font-semibold tracking-tight">Writing two problems on {nice(topic).toLowerCase()}</h1>
            <p className="mt-3 text-muted-foreground">Each one is solved and tested before you see it, so this can take up to a minute.</p>
          </>
        )}
      </div>
    );
  }

  if (!started) {
    return (
      <div className="mx-auto max-w-lg px-5 py-16 md:py-24">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Your round is ready</h1>
        <p className="mt-3 text-muted-foreground">{questions.length} problems on {nice(topic).toLowerCase()} in {LANG[language]}, {Math.round(seconds / 60)} minutes each.</p>
        <Card className="mt-8">
          <button type="button" role="switch" aria-checked={camera} onClick={() => setCamera(!camera)} className="flex w-full items-center justify-between gap-4 text-left">
            <span>
              <span className="block text-[15px] font-medium">Camera check</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">Notes when you look away from the screen, like a proctored test would. Runs in your browser only.</span>
            </span>
            <span className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", camera ? "bg-white" : "bg-white/15")}>
              <span className={cn("absolute top-1 size-5 rounded-full transition-all", camera ? "left-6 bg-black" : "left-1 bg-white")} />
            </span>
          </button>
        </Card>
        <Button size="lg" className="mt-6 w-full" onClick={begin}>Start the clock <ArrowRight /></Button>
      </div>
    );
  }

  if (finished) {
    const total = questions.filter((_, i) => best[i] && best[i].passed === best[i].total).length;
    return (
      <div className="mx-auto max-w-2xl px-5 py-14 md:py-20">
        <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">You solved {total} of {questions.length}</h1>
        <p className="mt-3 text-muted-foreground">{nice(topic)} in {LANG[language]}.</p>
        <div className="mt-8 space-y-3">
          {questions.map((x, i) => (
            <Card key={i} className="flex items-start justify-between gap-4">
              <p className="line-clamp-2 text-[15px] leading-relaxed">{split(x.text).title || x.text}</p>
              {best[i] ? <Badge tone={best[i].passed === best[i].total ? "good" : "warn"} className="shrink-0 tabular-nums">{best[i].passed}/{best[i].total} tests</Badge> : <Badge className="shrink-0">Not tested</Badge>}
            </Card>
          ))}
        </div>
        {notes.length > 0 && (
          <Card className="mt-3">
            <h2 className="text-[15px] font-medium">Noted during the round</h2>
            <ul className="mt-3 space-y-1.5 text-sm tabular-nums text-muted-foreground">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </Card>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild><Link to="/progress">See your progress</Link></Button>
          <Button variant="outline" onClick={() => navigate("/coding")}>Another round</Button>
        </div>
      </div>
    );
  }

  const { title, body } = split(q.text);
  return (
    <div className="mx-auto max-w-[90rem] px-4 py-4 md:px-6">
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4">
        {toast && <p className="rounded-full border border-white/15 bg-neutral-900 px-5 py-2.5 text-sm shadow-xl">{toast}</p>}
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-[15px] font-semibold">Problem {index + 1} of {questions.length}</span>
          <Badge>{nice(topic)}</Badge>
          {q.difficulty && <Badge className="hidden sm:inline-flex">{nice(q.difficulty)}</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <span className={cn("flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium tabular-nums", left <= 60 && "border-warn/40 text-warn")}><Clock className="size-4" /> {clock(left)}</span>
          <Button variant="outline" size="sm" className="h-9.5" onClick={next}>{last ? "Finish" : "Skip"} <ArrowRight /></Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-4">
          <Card>
            {title && <h1 className="mb-3 text-lg font-semibold tracking-tight">{title}</h1>}
            <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{body}</p>
            {q.tests?.[0] && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[["Input", q.tests[0].stdin], ["Expected output", q.tests[0].expected]].map(([k, v]) => (
                  <div key={k}>
                    <p className="mb-1.5 text-xs text-muted-foreground">{k}</p>
                    <pre className="max-h-40 overflow-auto rounded-xl bg-white/[0.05] p-3 font-mono text-[13px]">{v || "(empty)"}</pre>
                  </div>
                ))}
              </div>
            )}
            <Button variant="ghost" size="sm" className="-ml-2 mt-4" onClick={read}>{speaking ? <><VolumeX /> Stop</> : <><Volume2 /> Read it to me</>}</Button>
          </Card>
          <Card className="flex items-center gap-4 p-4 md:p-4">
            <div className={cn("relative aspect-video w-32 shrink-0 overflow-hidden rounded-xl bg-white/[0.05]", !camera && "flex items-center justify-center")}>
              <video ref={video} muted playsInline className={cn("size-full -scale-x-100 object-cover", !camera && "hidden")} />
              {!camera && <CameraOff className="size-5 text-white/30" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-medium", (face === "away" || face === "missing" || face === "crowd") && "text-warn")}>{FACE[face]}</p>
              <button className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" onClick={() => setCamera(!camera)}>
                {camera ? <><CameraOff className="size-4" /> Turn off</> : <><Camera className="size-4" /> Turn on</>}
              </button>
            </div>
            {notes.length > 0 && <Badge tone="warn" className="tabular-nums">{notes.length} noted</Badge>}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden p-0 md:p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <span className="text-sm font-medium">{LANG[language]}</span>
              <div className="flex gap-2">
                <Button variant="ghost" size="icon" className="size-9" aria-label="Reset the code" onClick={() => { clean(); setOutput(null); setResults(null); }}><RotateCcw /></Button>
                <Button variant="outline" className="h-9 px-4" onClick={run} disabled={!!busy}>{busy === "run" ? <Loader2 className="animate-spin" /> : <Play />} Run</Button>
                <Button className="h-9 px-4" onClick={test} disabled={!!busy}>{busy === "test" ? <Loader2 className="animate-spin" /> : <Send />} Test</Button>
              </div>
            </div>
            <div className="h-[22rem] lg:h-[28rem]">
              <Editor
                key={sheet} height="100%" language={language} defaultValue={STARTER[language]} onChange={(v) => { code.current = v ?? ""; }} theme="ninja"
                beforeMount={(m) => m.editor.defineTheme("ninja", { base: "vs-dark", inherit: true, rules: [], colors: { "editor.background": "#0d0d0e", "editorGutter.background": "#0d0d0e", "editor.lineHighlightBorder": "#1c1c1f" } })}
                options={{ fontSize: 14, minimap: { enabled: false }, scrollBeyondLastLine: false, automaticLayout: true, tabSize: 4, padding: { top: 14 }, overviewRulerLanes: 0 }}
                loading={<Loader2 className="size-5 animate-spin text-muted-foreground" />}
              />
            </div>
          </Card>

          {output && (
            <Card>
              <h2 className="text-sm font-medium">{output.err ? "Error" : "Output for the first test"}</h2>
              <pre className={cn("mt-3 max-h-60 overflow-auto whitespace-pre-wrap font-mono text-[13px]", output.err ? "text-destructive" : "text-foreground")}>{output.err || output.out || "(nothing printed)"}</pre>
            </Card>
          )}

          {results && (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-medium tabular-nums">{results.filter((r) => r.passed).length} of {q.tests?.length} tests pass</h2>
                {solved && !busy && <Button size="sm" onClick={next}>{last ? "Finish the round" : "Next problem"} <ArrowRight /></Button>}
              </div>
              <div className="mt-4 space-y-2">
                {results.map((r, i) => (
                  <details key={i} className="group rounded-xl bg-white/[0.04]" open={!r.passed && results.findIndex((x) => !x.passed) === i}>
                    <summary className="flex list-none items-center gap-2.5 px-4 py-3 text-sm">
                      {r.passed ? <Check className="size-4 text-good" /> : <X className="size-4 text-destructive" />} Test {i + 1}
                      <ChevronDown className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                    </summary>
                    <dl className="grid gap-3 px-4 pb-4 font-mono text-[13px] sm:grid-cols-3">
                      {[["Input", r.input], ["Expected", r.expected], ["Yours", r.actual]].map(([k, v]) => (
                        <div key={k} className="min-w-0"><dt className="mb-1 font-sans text-xs text-muted-foreground">{k}</dt><dd className="max-h-32 overflow-auto whitespace-pre-wrap break-words">{v}</dd></div>
                      ))}
                    </dl>
                  </details>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
