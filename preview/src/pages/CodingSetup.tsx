import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Camera, Clock, ListChecks, Maximize } from "lucide-react";
import { PageHead } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Segmented, Select } from "@/components/ui/field";
import { TOPICS, nice } from "@/lib/api";
import { cn } from "@/lib/utils";

const ROLES = ["Software engineer", "Data analyst", "Data engineer", "Product analyst", "ML engineer"];

export default function CodingSetup() {
  const navigate = useNavigate();
  const [role, setRole] = useState(ROLES[0]);
  const [topic, setTopic] = useState("arrays");
  const [language, setLanguage] = useState("python");
  const [minutes, setMinutes] = useState("20");

  return (
    <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
      <PageHead title="Coding round" text="Two problems on one topic. Write a full program that reads from standard input and prints the answer, then run it against the tests." />
      <div className="mt-10 grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        <Card>
          <form className="space-y-7" onSubmit={(e) => { e.preventDefault(); navigate("/coding/round", { state: { role, topic, language, perQuestionSeconds: Number(minutes) * 60 } }); }}>
            <fieldset>
              <legend className="text-sm font-medium">Topic</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {TOPICS.map((t) => (
                  <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}
                    className={cn("rounded-full border px-3.5 py-2 text-sm transition-colors", topic === t ? "border-white bg-white font-medium text-black" : "text-muted-foreground hover:border-white/30 hover:text-foreground")}>
                    {nice(t)}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Role"><Select value={role} onChange={(e) => setRole(e.target.value)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select></Field>
              <div className="space-y-2">
                <span className="block text-sm font-medium">Language</span>
                <Segmented label="Language" value={language} onChange={setLanguage} options={[{ value: "python", label: "Python" }, { value: "java", label: "Java" }, { value: "cpp", label: "C++" }]} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <span className="block text-sm font-medium">Minutes per problem</span>
                <Segmented label="Minutes per problem" value={minutes} onChange={setMinutes} options={["10", "20", "30", "45"].map((m) => ({ value: m, label: m }))} />
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full sm:w-auto">Start the round <ArrowRight /></Button>
          </form>
        </Card>
        <Card className="space-y-5 text-sm">
          <h2 className="text-base font-semibold tracking-tight">How it runs</h2>
          {([
            [ListChecks, "Two problems, one at a time. You move on when the tests pass, or whenever you choose."],
            [Clock, "The clock starts once the problem is on screen."],
            [Maximize, "It opens in full screen. Leaving it, or switching tabs, is noted."],
            [Camera, "The camera is optional. It checks that you are looking at the screen, and nothing is recorded or sent."],
          ] as const).map(([Icon, t]) => (
            <p key={t} className="flex gap-3 leading-relaxed text-muted-foreground"><Icon className="mt-0.5 size-4 shrink-0 text-foreground" />{t}</p>
          ))}
        </Card>
      </div>
    </div>
  );
}
