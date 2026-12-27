import { Bar } from "./motion";
import { Card } from "./ui/card";
import type { Attempt } from "@/lib/api";

const AXES = [["fluency", "Fluency"], ["correctness", "Correctness"], ["grammar", "Grammar"], ["stammering", "Hesitation"], ["content", "Content"]] as const;

export function AnswerCard({ a, heading }: { a: Attempt; heading?: string }) {
  const s = a.scoring;
  return (
    <Card>
      <div className="flex items-start justify-between gap-6">
        <div>
          {heading && <p className="mb-1.5 text-sm text-muted-foreground">{heading}</p>}
          <h2 className="text-[17px] font-medium leading-snug">{a.questionText || "Question"}</h2>
        </div>
        {s && <p className="shrink-0 text-right tabular-nums"><span className="text-3xl font-semibold tracking-tight">{s.total ?? 0}</span><span className="text-sm text-muted-foreground"> / 50</span></p>}
      </div>
      {s && (
        <div className="mt-6 grid gap-x-10 gap-y-3.5 sm:grid-cols-2">
          {AXES.map(([k, label]) => (
            <div key={k} className="grid grid-cols-[6.5rem_1fr_1.5rem] items-center gap-3 text-sm">
              <span className="text-muted-foreground">{label}</span><Bar value={(s[k] || 0) / 10} /><span className="text-right tabular-nums">{s[k] ?? 0}</span>
            </div>
          ))}
        </div>
      )}
      {s?.notes && <p className="mt-6 text-[15px] leading-relaxed">{s.notes}</p>}
      <div className="mt-5 border-t pt-4">
        <p className="text-sm text-muted-foreground">What we heard</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-white/80">{a.transcript?.trim() || "Nothing. Check that your microphone is on and close to you, then try again."}</p>
      </div>
    </Card>
  );
}
