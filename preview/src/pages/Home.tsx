import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Code2, FileText, LineChart, Mic } from "lucide-react";
import { Reveal, SplitHeading } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ROLES = ["Backend engineer", "Data analyst", "Product manager", "iOS developer"];

const AXES = ["Fluency", "Correctness", "Grammar", "Hesitation", "Content"];
const CHECKS: [string, number][] = [["Keywords", 35], ["Sections", 20], ["Formatting", 20], ["Numbers in results", 15], ["Action verbs", 10]];

const FAQ = [
  ["Is it free?", "Yes. There is no account to make and nothing to pay for."],
  ["Is my camera recorded?", "No. The picture stays in your browser. For spoken interviews, only the audio of your answer is sent, so it can be turned into text and scored."],
  ["Who writes the questions?", "NVIDIA Nemotron, for the role you type in. Coding tests are run against a reference solution first, and only the ones that pass are kept."],
  ["Where are my results?", "In this browser, so there is nothing to log in to. The server also keeps each answer's transcript and score under a random id, never your name."],
];

function Tile({ to, icon: Icon, title, text, children, className }: {
  to: string; icon: typeof Mic; title: string; text: string; children: React.ReactNode; className?: string
}) {
  return (
    <Link to={to} className={cn("group flex flex-col rounded-2xl border bg-card p-6 transition-colors hover:border-white/25 md:p-7", className)}>
      <div className="flex items-start justify-between">
        <Icon className="size-5 text-muted-foreground" />
        <ArrowUpRight className="size-5 text-white/30 transition-colors group-hover:text-foreground" />
      </div>
      <h3 className="mt-5 text-xl font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted-foreground">{text}</p>
      <div className="mt-auto pt-7">{children}</div>
    </Link>
  );
}

export default function Home() {
  const [role, setRole] = useState("");
  const navigate = useNavigate();
  const start = (r: string) => navigate("/interview", { state: { role: r.trim() } });

  return (
    <>
      <section className="mx-auto max-w-4xl px-5 pb-20 pt-20 text-center md:pb-28 md:pt-32">
        <SplitHeading text="Practice the interview before the interview." className="text-balance text-[2.6rem] font-semibold leading-[1.06] tracking-tight md:text-7xl" />
        <Reveal delay={0.35}>
          <p className="mx-auto mt-6 max-w-xl text-balance text-base leading-relaxed text-muted-foreground md:text-lg">
            Type a role. Get questions written for it, answer out loud, and see where the answer was weak.
          </p>
          <form
            onSubmit={(e) => { e.preventDefault(); if (role.trim()) start(role); }}
            className="mx-auto mt-9 flex max-w-xl items-center gap-2 rounded-full border bg-card p-1.5 pl-5 transition-colors focus-within:border-white/40"
          >
            <input
              value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role you are preparing for" placeholder="Which role are you going for?"
              className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-white/40"
            />
            <Button type="submit" className="h-11" disabled={!role.trim()}>Start <ArrowRight /></Button>
          </form>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {ROLES.map((r) => (
              <button key={r} onClick={() => start(r)} className="rounded-full border px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:border-white/30 hover:text-foreground">{r}</button>
            ))}
          </div>
        </Reveal>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <Reveal className="grid gap-4 md:grid-cols-6">
          <Tile to="/interview" icon={Mic} title="Spoken interview" className="md:col-span-3"
            text="Two questions on camera, with time to think before each. Your answer is transcribed and scored on five things.">
            <div className="flex flex-wrap gap-2">
              {AXES.map((a) => <span key={a} className="rounded-full bg-white/[0.07] px-3 py-1.5 text-[13px]">{a}</span>)}
            </div>
          </Tile>
          <Tile to="/coding" icon={Code2} title="Coding round" className="md:col-span-3"
            text="Pick a topic, write Python, Java or C++, and run it against real test cases in a sandbox.">
            <div className="flex flex-wrap gap-2 font-mono text-[13px]">
              {["Python", "Java", "C++"].map((l) => <span key={l} className="rounded-full bg-white/[0.07] px-3 py-1.5">{l}</span>)}
              <span className="rounded-full bg-white/[0.07] px-3 py-1.5">16 topics</span>
            </div>
          </Tile>
          <Tile to="/resume" icon={FileText} title="Resume check" className="md:col-span-4"
            text="Upload a PDF or Word file and get a score with its breakdown, the keywords you are missing and what to fix first.">
            <div className="space-y-2.5">
              {CHECKS.map(([n, w]) => (
                <div key={n} className="grid grid-cols-[9.5rem_1fr_2rem] items-center gap-3 text-[13px]">
                  <span className="text-muted-foreground">{n}</span>
                  <span className="h-1.5 rounded-full bg-white/10"><span className="block h-full rounded-full bg-white/80" style={{ width: `${(w / 35) * 100}%` }} /></span>
                  <span className="text-right tabular-nums">{w}</span>
                </div>
              ))}
            </div>
          </Tile>
          <Tile to="/progress" icon={LineChart} title="Progress" className="md:col-span-2"
            text="Each coding attempt updates a score per topic and a week by week study plan for the company you want.">
            <ul className="space-y-2 text-[13px] text-muted-foreground">
              {["Accuracy, speed and recency", "Weighted by company", "Prerequisites first"].map((t) => (
                <li key={t} className="flex items-center gap-2"><Check className="size-4 text-foreground" /> {t}</li>
              ))}
            </ul>
          </Tile>
        </Reveal>
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-28">
        <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Questions</h2>
        <div className="mt-6 divide-y border-y">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex list-none items-center justify-between gap-4 text-[15px] font-medium md:text-base">
                {q}<ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
