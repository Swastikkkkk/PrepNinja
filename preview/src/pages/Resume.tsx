import { useRef, useState } from "react";
import { AlertCircle, ArrowRight, FileText, Loader2, Upload } from "lucide-react";
import { Bar, Dial } from "@/components/motion";
import { PageHead } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { api, nice } from "@/lib/api";
import { cn } from "@/lib/utils";

type Report = {
  score: number; breakdown?: Record<string, number>; weights?: Record<string, number>;
  keywordsFound?: string[]; keywordsMissing?: string[]; strengths: string[]; weaknesses: string[]; suggestions: string[];
};
const NAMES: Record<string, string> = {
  keyword_coverage: "Keywords", section_completeness: "Sections", formatting_compliance: "Formatting", achievement_quantification: "Numbers in results", action_verbs: "Action verbs",
};

const Words = ({ title, words, dim }: { title: string; words: string[]; dim?: boolean }) => (
  <div>
    <h3 className="text-sm text-muted-foreground">{title}</h3>
    <div className="mt-2.5 flex flex-wrap gap-1.5">{words.map((w) => <span key={w} className={cn("rounded-full px-3 py-1 text-[13px]", dim ? "border border-dashed border-white/25" : "bg-white/10")}>{w}</span>)}</div>
  </div>
);
const List = ({ title, items }: { title: string; items: string[] }) => (
  <Card><CardTitle>{title}</CardTitle><ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-white/80">{items.map((t, i) => <li key={i}>{t}</li>)}</ul></Card>
);

export default function Resume() {
  const [file, setFile] = useState<File | null>(null);
  const [role, setRole] = useState("");
  const [job, setJob] = useState("");
  const [over, setOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const pick = (f?: File) => {
    if (!f) return;
    if (!/\.(pdf|docx?)$/i.test(f.name)) return setError("That file type can't be read. Use a PDF or a Word file.");
    if (f.size > 4 * 1024 * 1024) return setError("That file is over 4 MB. Export a smaller PDF and try again.");
    setError(""); setFile(f);
  };

  const check = async () => {
    if (!file) return;
    setLoading(true); setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      if (role.trim()) form.append("targetRole", role.trim());
      if (job.trim()) form.append("jobDescription", job.trim());
      const d = await api<Report>("/api/analyze-resume", form);
      if (typeof d.score !== "number") throw new Error("The report came back incomplete. Try again.");
      setReport({ ...d, strengths: d.strengths || [], weaknesses: d.weaknesses || [], suggestions: d.suggestions || [] });
      window.scrollTo(0, 0);
    } catch (e) { setError((e as Error).message); }
    setLoading(false);
  };

  if (report) {
    return (
      <div className="mx-auto max-w-5xl px-5 py-12 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <PageHead title="Your resume report" text={`${file?.name || "Resume"}${role ? `, checked for ${role}` : ""}.`} />
          <Button variant="outline" onClick={() => { setReport(null); setFile(null); }}>Check another</Button>
        </div>
        <div className="mt-10 space-y-4">
          <Card className="flex flex-col items-center gap-8 sm:flex-row sm:gap-12 md:p-8">
            <Dial value={report.score} caption="out of 100" />
            <div className="w-full space-y-3.5">
              {Object.entries(report.weights || {}).map(([k, w]) => (
                <div key={k} className="grid grid-cols-[8.5rem_1fr_3.2rem] items-center gap-3 text-sm">
                  <span className="text-muted-foreground">{NAMES[k] || nice(k)}</span><Bar value={(report.breakdown?.[k] ?? 0) / w} />
                  <span className="text-right tabular-nums">{Math.round(report.breakdown?.[k] ?? 0)}/{w}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <CardTitle>Fix these first</CardTitle>
            <ol className="mt-4 divide-y">
              {report.suggestions.slice(0, 8).map((s, i) => (
                <li key={i} className="flex gap-4 py-3.5 text-[15px] leading-relaxed first:pt-0 last:pb-0"><span className="w-5 shrink-0 tabular-nums text-muted-foreground">{i + 1}</span>{s}</li>
              ))}
            </ol>
          </Card>
          {!!(report.keywordsMissing?.length || report.keywordsFound?.length) && (
            <Card className="grid gap-7 sm:grid-cols-2">
              {!!report.keywordsMissing?.length && <Words title="Missing keywords" words={report.keywordsMissing} dim />}
              {!!report.keywordsFound?.length && <Words title="Found in your resume" words={report.keywordsFound} />}
            </Card>
          )}
          <div className="grid items-start gap-4 md:grid-cols-2">
            {!!report.strengths.length && <List title="What works" items={report.strengths.slice(0, 5)} />}
            {!!report.weaknesses.length && <List title="What holds it back" items={report.weaknesses.slice(0, 5)} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-12 md:py-16">
      <PageHead title="Resume check" text="See your resume the way an applicant tracking system does, and what to change before you send it." />
      <input ref={input} type="file" accept=".pdf,.doc,.docx" className="hidden" aria-label="Resume file" onChange={(e) => pick(e.target.files?.[0])} />
      <div className="mt-10 grid items-stretch gap-4 md:grid-cols-2">
        <button
          type="button" onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
          className={cn("flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-card p-8 text-center transition-colors hover:border-white/50", over && "border-white bg-white/[0.06]")}
        >
          {file ? <FileText className="size-7" /> : <Upload className="size-7 text-muted-foreground" />}
          <span className="mt-4 max-w-full truncate text-[17px] font-medium">{file ? file.name : "Drop your resume here"}</span>
          <span className="mt-1.5 text-sm text-muted-foreground">{file ? "Click to pick another file" : "or click to choose a PDF or Word file, up to 4 MB"}</span>
        </button>
        <Card className="space-y-5">
          <div><CardTitle>What is it for?</CardTitle><CardDescription>Both are optional. A job description makes the keyword check specific.</CardDescription></div>
          <Field label="Target role"><Input value={role} onChange={(e) => setRole(e.target.value)} placeholder="SDE 1, backend" /></Field>
          <Field label="Job description"><Textarea value={job} onChange={(e) => setJob(e.target.value)} placeholder="Paste it here" /></Field>
        </Card>
      </div>
      {error && <p role="alert" className="mt-5 flex items-center gap-2 text-sm text-warn"><AlertCircle className="size-4 shrink-0" /> {error}</p>}
      <Button size="lg" className="mt-6 w-full sm:w-auto" onClick={check} disabled={!file || loading}>
        {loading ? <><Loader2 className="animate-spin" /> Reading your resume</> : <>Check my resume <ArrowRight /></>}
      </Button>
    </div>
  );
}
