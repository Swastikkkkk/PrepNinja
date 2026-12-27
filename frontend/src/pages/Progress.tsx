import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Award, Flame, Loader2 } from "lucide-react";
import { Bar, Dial } from "@/components/motion";
import { PageHead } from "@/components/Shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { nice } from "@/lib/api";
import { engine, type EngineState } from "@/lib/engine";

export default function Progress() {
  const [state, setState] = useState<EngineState | null>(null);
  const [companies, setCompanies] = useState<string[]>([]);
  const [source, setSource] = useState("");
  const [form, setForm] = useState({ targetCompany: "", targetRole: "SDE-1", weeksTotal: 12, dailyHours: 2 });
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([engine.state(), engine.companies()]);
      setState(s); setCompanies(c.companies); setSource(c.source);
      setForm({ targetCompany: s.profile.targetCompany || "", targetRole: s.profile.targetRole || "SDE-1", weeksTotal: s.profile.weeksTotal || 12, dailyHours: s.profile.dailyHours || 2 });
      setError("");
    } catch (e) {
      console.error(e);
      setError("Your progress didn't load. Try again in a minute.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (f: () => Promise<unknown>) => {
    setSaving(true);
    try { await f(); await load(); } catch (e) { console.error(e); setError("That didn't save. Try again."); }
    setSaving(false); setAsking(false);
  };

  const topics = useMemo(() => state ? Object.entries(state.topics).sort((a, b) => (state.companyWeights[b[0]] ?? 0) - (state.companyWeights[a[0]] ?? 0)) : [], [state]);

  if (!state) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-5 px-5 text-center">
        {error ? <><p>{error}</p><Button variant="outline" onClick={load}>Try again</Button></> : <Loader2 className="size-7 animate-spin text-muted-foreground" />}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <PageHead title="Progress" text="Updates after every coding round. Scores fade if you leave a topic alone for a while." />
        <Button asChild><Link to="/coding">Practice <ArrowRight /></Link></Button>
      </div>
      {error && <p role="alert" className="mt-6 text-sm text-warn">{error}</p>}

      <div className="mt-10 grid gap-4 lg:grid-cols-[20rem_1fr]">
        <Card className="flex flex-col items-center justify-center text-center">
          <Dial value={state.successProbability * 100} caption="readiness" />
          <p className="mt-5 text-sm leading-relaxed text-muted-foreground">Your topic scores, weighted by what {state.profile.targetCompany || "companies"} ask{state.profile.targetCompany ? "s" : ""}. A guide, not a prediction.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Badge>{state.attempts} attempt{state.attempts === 1 ? "" : "s"}</Badge>
            <Badge><Flame /> {state.streak.current} day streak</Badge>
          </div>
        </Card>
        <Card>
          <CardTitle>Your target</CardTitle>
          <CardDescription>Topic weights come from {source ? <a className="underline underline-offset-4 hover:text-foreground" href={source} target="_blank" rel="noreferrer">company-tagged interview problems</a> : "company-tagged interview problems"}.</CardDescription>
          <form className="mt-6 grid gap-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); act(() => engine.saveProfile(form)); }}>
            <Field label="Company">
              <Select value={form.targetCompany} onChange={(e) => setForm({ ...form, targetCompany: e.target.value })}>
                <option value="">Any company</option>
                {companies.map((c) => <option key={c} value={c}>{nice(c)}</option>)}
              </Select>
            </Field>
            <Field label="Role"><Input value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} /></Field>
            <Field label="Weeks until the interview"><Input type="number" min={1} max={52} value={form.weeksTotal} onChange={(e) => setForm({ ...form, weeksTotal: Number(e.target.value) })} /></Field>
            <Field label="Hours a day"><Input type="number" min={0.5} max={12} step={0.5} value={form.dailyHours} onChange={(e) => setForm({ ...form, dailyHours: Number(e.target.value) })} /></Field>
            <div className="sm:col-span-2"><Button type="submit" disabled={saving}>{saving && <Loader2 className="animate-spin" />} Update my plan</Button></div>
          </form>
        </Card>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Topics</CardTitle>
          <CardDescription>Most asked first. {Math.round(state.mastery * 100)} counts as mastered.</CardDescription>
          {state.badges.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{state.badges.map((b) => <Badge key={b.id} tone="good"><Award /> {nice(b.topic)}</Badge>)}</div>}
          <div className="mt-6 space-y-4">
            {topics.map(([t, x]) => (
              <div key={t} className="grid grid-cols-[8.5rem_1fr_3.6rem] items-center gap-4 text-sm">
                <span className="truncate">{nice(t)}</span>
                <Bar value={x.ts ?? 0} tone={(x.ts ?? 0) >= state.mastery ? "bg-good" : "bg-white"} />
                <span className="text-right tabular-nums text-muted-foreground">{x.ts === null ? "Not yet" : Math.round(x.ts * 100)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardTitle>Study plan</CardTitle>
          <CardDescription>{form.dailyHours * 7} hours a week, basics before the topics that build on them.</CardDescription>
          {state.roadmap.weeks.length === 0 && <p className="mt-6 text-sm">Every topic is mastered. Keep them warm with a round now and then.</p>}
          <ol className="mt-6 divide-y">
            {state.roadmap.weeks.map((w) => (
              <li key={w.week} className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[5rem_1fr]">
                <span className="text-sm font-medium tabular-nums">Week {w.week}</span>
                <div className="flex flex-wrap gap-2">
                  {w.items.map((it, i) => (
                    <Link key={i} to="/coding/round" state={{ topic: it.topic, language: "python" }} className="rounded-full border px-3 py-1.5 text-[13px] transition-colors hover:border-white/35">
                      {nice(it.topic)} <span className="tabular-nums text-muted-foreground">{it.hours} h</span>
                    </Link>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="mt-10 flex min-h-10 flex-wrap items-center gap-3 text-sm text-muted-foreground">
        {asking ? (
          <>Delete your target and all {state.attempts} attempts? This can't be undone.
            <Button size="sm" onClick={() => act(engine.deleteMe)} disabled={saving}>Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Keep</Button></>
        ) : <button className="hover:text-foreground" onClick={() => setAsking(true)}>Delete my data</button>}
      </div>
    </div>
  );
}
