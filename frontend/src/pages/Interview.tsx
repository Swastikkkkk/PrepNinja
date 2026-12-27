import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Loader2, Mic, RotateCcw, Square } from "lucide-react";
import { AnswerCard } from "@/components/AnswerCard";
import { PageHead } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Segmented } from "@/components/ui/field";
import { api, clock, type Attempt } from "@/lib/api";
import { saveLocalAttempt, startAudioRecorder, startSpeechCapture, toWav16k } from "@/lib/audio";
import { userId } from "@/lib/engine";
import { cn } from "@/lib/utils";

type Question = { id: string; text: string };
type Step = "setup" | "writing" | "check" | "think" | "answer" | "scoring" | "results";

const THINK = 30;
const ANSWER = 120;
const AWAY_LIMIT = 3;

/** Live microphone level, so people can see they are being heard before they start. */
function Level({ stream }: { stream: MediaStream }) {
  const bars = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 64;
    ctx.createMediaStreamSource(stream).connect(an);
    const data = new Uint8Array(an.frequencyBinCount);
    let raf = 0;
    const tick = () => {
      an.getByteFrequencyData(data);
      const kids = bars.current?.children;
      if (kids) for (let i = 0; i < kids.length; i++) (kids[i] as HTMLElement).style.transform = `scaleY(${Math.max(0.12, data[i + 1] / 255)})`;
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); ctx.close(); };
  }, [stream]);
  return <div ref={bars} aria-hidden className="flex h-6 items-center gap-[3px]">{Array.from({ length: 14 }, (_, i) => <span key={i} className="h-full w-[3px] origin-center rounded-full bg-white" />)}</div>;
}

export default function Interview() {
  const preset = ((useLocation().state || {}) as { role?: string }).role || "";
  const [step, setStep] = useState<Step>("setup");
  const [role, setRole] = useState(preset);
  const [company, setCompany] = useState("");
  const [type, setType] = useState("behavioural");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(THINK);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [error, setError] = useState("");
  const [away, setAway] = useState(0);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const session = useRef("");
  const streamRef = useRef<MediaStream | null>(null);
  const stopAudio = useRef<null | (() => Promise<Blob>)>(null);
  const stopSpeech = useRef<null | (() => string)>(null);
  const sending = useRef(false);
  const auto = useRef(false);
  const live = step === "think" || step === "answer" || step === "scoring";
  const q = questions[index];

  const release = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
  }, []);
  useEffect(() => () => { stopSpeech.current?.(); release(); }, [release]);

  const write = useCallback(async () => {
    if (!role.trim()) return;
    setError("");
    setStep("writing");
    try {
      const d = await api<{ questions: Question[] }>("/api/generate-questions", { rolePrompt: role.trim(), company: company.trim(), interviewType: type, count: 2 });
      if (!d.questions?.length) throw new Error("No questions came back. Try again.");
      session.current = `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      setQuestions(d.questions.slice(0, 2));
      setIndex(0); setAttempts([]); setAway(0);
      setStep("check");
    } catch (e) {
      setError((e as Error).message);
      setStep("setup");
    }
  }, [role, company, type]);

  // coming from the home page with a role already typed
  useEffect(() => { if (preset && !auto.current) { auto.current = true; write(); } }, [preset, write]);

  const allow = useCallback(async () => {
    setError("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: "user", width: { ideal: 1280 } } })
        .catch(() => navigator.mediaDevices.getUserMedia({ audio: true })); // a microphone alone is enough
      streamRef.current = s;
      setStream(s);
    } catch {
      setError("We couldn't reach your microphone. Allow it for this site in your browser, then try again.");
    }
  }, []);

  const show = useCallback((el: HTMLVideoElement | null) => {
    if (el && streamRef.current && el.srcObject !== streamRef.current) { el.srcObject = streamRef.current; el.play().catch(() => {}); }
  }, []);

  const think = (i: number) => { setIndex(i); setLeft(THINK); setStep("think"); };

  const record = useCallback(() => {
    if (!streamRef.current) return;
    try { stopAudio.current = startAudioRecorder(streamRef.current); } catch { stopAudio.current = null; }
    stopSpeech.current = startSpeechCapture();
    sending.current = false;
    setLeft(ANSWER);
    setStep("answer");
  }, []);

  const done = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    setStep("scoring");
    setError("");
    try {
      const spoken = stopSpeech.current?.() || "";
      stopSpeech.current = null;
      const audio = await stopAudio.current?.();
      if (!audio?.size) throw new Error("Nothing was recorded. Check your microphone and answer again.");
      const file = (await toWav16k(audio)) || audio;
      const form = new FormData();
      form.append("sessionId", session.current);
      form.append("questionId", q.id);
      form.append("userId", userId());
      form.append("questionText", q.text);
      form.append("transcript", spoken);
      form.append("file", file, `${q.id}.${file.type.includes("wav") ? "wav" : "webm"}`);
      const d = await api<{ attempt?: Attempt }>("/api/upload-answer", form);
      if (d.attempt) { saveLocalAttempt(d.attempt); setAttempts((a) => [...a, d.attempt!]); }
      if (index < questions.length - 1) think(index + 1);
      else { release(); setStep("results"); window.scrollTo(0, 0); }
    } catch (e) {
      setError((e as Error).message);
      setLeft(THINK);
      setStep("think");
    }
  }, [q, index, questions.length, release]);

  useEffect(() => {
    if (step !== "think" && step !== "answer") return;
    if (left <= 0) { if (step === "think") record(); else done(); return; }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, left, record, done]);

  // leaving the tab is counted; the third time ends the interview
  useEffect(() => {
    if (!live) return;
    const f = () => { if (document.hidden) setAway((n) => n + 1); };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [live]);
  useEffect(() => {
    if (away >= AWAY_LIMIT && live && step !== "scoring") {
      stopSpeech.current?.(); stopSpeech.current = null;
      stopAudio.current?.().catch(() => {}); stopAudio.current = null;
      release();
      setStep("results");
    }
  }, [away, live, step, release]);

  if (step === "results") {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
        <PageHead title={attempts.length ? "Here is how it went" : "The interview ended early"}
          text={away >= AWAY_LIMIT ? "You left the tab three times, which would end a proctored interview, so this one stopped too."
            : `Two answers for ${role}${company ? ` at ${company}` : ""}, scored out of 50 each.${away ? ` You left the tab ${away === 1 ? "once" : "twice"}.` : ""}`} />
        <div className="mt-10 space-y-4">{attempts.map((a, i) => <AnswerCard key={a.attemptId} a={a} heading={`Question ${i + 1}`} />)}</div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={() => setStep("setup")}><RotateCcw /> Practice again</Button>
          <Button variant="outline" asChild><Link to="/results">All your answers</Link></Button>
        </div>
      </div>
    );
  }

  if (live && q) {
    const total = step === "think" ? THINK : ANSWER;
    return (
      <div className="mx-auto flex min-h-[calc(100dvh-3.75rem)] max-w-5xl flex-col px-5 py-8 md:py-12">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Question {index + 1} of {questions.length}</span>
          {away > 0 && <span className="text-warn">Left the tab {away} of {AWAY_LIMIT}</span>}
        </div>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-white transition-[width] duration-1000 ease-linear" style={{ width: `${step === "scoring" ? 100 : (left / total) * 100}%` }} />
        </div>
        <div className="my-auto grid items-center gap-10 py-10 md:grid-cols-[1fr_20rem]">
          <div>
            <h1 className="text-balance text-2xl font-medium leading-snug tracking-tight md:text-[2.1rem]">{q.text}</h1>
            {error && <p role="alert" className="mt-5 text-[15px] text-warn">{error}</p>}
            <div className="mt-9 flex flex-wrap items-center gap-5">
              {step === "think" && <Button size="lg" onClick={record}><Mic /> Answer now</Button>}
              {step === "answer" && <Button size="lg" onClick={done}><Square className="size-3.5 fill-current" /> I'm done</Button>}
              {step === "scoring" ? (
                <span className="flex items-center gap-3 text-[15px]"><Loader2 className="size-5 animate-spin" /> Listening back and scoring your answer</span>
              ) : (
                <span className="text-[15px] text-muted-foreground">
                  {step === "think" ? "Recording starts in " : "Time left "}<span className="font-medium tabular-nums text-foreground">{clock(left)}</span>
                </span>
              )}
            </div>
          </div>
          <div className="mx-auto w-full max-w-xs">
            <div className={cn("relative aspect-[4/3] overflow-hidden rounded-2xl border bg-card", step === "answer" && "border-white/60")}>
              <video ref={show} muted playsInline className="size-full -scale-x-100 object-cover" />
            </div>
            <div className="mt-3 flex h-6 items-center justify-between text-sm text-muted-foreground">
              {step === "answer" ? "Recording your voice" : "Not recording"}
              {stream && step === "answer" && <Level stream={stream} />}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === "check") {
    return (
      <div className="mx-auto max-w-xl px-5 py-12 md:py-16">
        <PageHead title="Check your camera and mic" text="Your two questions are ready. You get 30 seconds to think and up to two minutes to answer each one." />
        <Card className="mt-8 p-3 md:p-3">
          <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-white/[0.04]">
            {stream ? <video ref={show} muted playsInline className="size-full -scale-x-100 object-cover" /> : <Button onClick={allow}><Mic /> Turn on camera and mic</Button>}
          </div>
          {stream && <div className="flex items-center justify-between gap-4 px-2 pb-1 pt-4 text-sm text-muted-foreground">Say something. The bars should move.<Level stream={stream} /></div>}
        </Card>
        {error && <p role="alert" className="mt-4 text-sm text-warn">{error}</p>}
        <Button size="lg" className="mt-6 w-full" disabled={!stream} onClick={() => think(0)}>Show the first question <ArrowRight /></Button>
        <p className="mt-4 text-center text-sm text-muted-foreground">The picture never leaves this browser. Leaving the tab three times ends the interview.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-12 md:py-16">
      <PageHead title="Spoken interview" text="Two questions written for your role. Answer out loud and get each answer scored." />
      <Card className="mt-8">
        <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); write(); }}>
          <Field label="Role"><Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Backend engineer, 2 years of experience" required maxLength={200} /></Field>
          <Field label="Company (optional)" hint="Questions lean towards what this company is known to ask."><Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Any company" maxLength={80} /></Field>
          <div className="space-y-2">
            <span className="block text-sm font-medium">Kind of interview</span>
            <Segmented label="Kind of interview" value={type} onChange={setType} options={[{ value: "behavioural", label: "Behavioural" }, { value: "hr", label: "HR" }, { value: "case", label: "Case" }]} />
          </div>
          {error && <p role="alert" className="text-sm text-warn">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={step === "writing" || !role.trim()}>
            {step === "writing" ? <><Loader2 className="animate-spin" /> Writing your questions</> : <>Write my questions <ArrowRight /></>}
          </Button>
        </form>
      </Card>
      <p className="mt-5 text-center text-sm text-muted-foreground"><Link to="/results" className="hover:text-foreground">See your past answers</Link></p>
    </div>
  );
}
