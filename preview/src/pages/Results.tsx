import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { AnswerCard } from "@/components/AnswerCard";
import { PageHead } from "@/components/Shell";
import { Button } from "@/components/ui/button";
import type { Attempt } from "@/lib/api";
import { getLocalAttempts } from "@/lib/audio";

export default function Results() {
  const attempts = useMemo(() => getLocalAttempts() as Attempt[], []);
  const when = (d?: string) => (d ? new Date(d).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : undefined);
  return (
    <div className="mx-auto max-w-3xl px-5 py-12 md:py-16">
      <PageHead title="Your answers" text="Every spoken answer you have given in this browser, newest first." />
      <div className="mt-10 space-y-4">
        {attempts.map((a) => <AnswerCard key={a.attemptId} a={a} heading={when(a.uploadedAt)} />)}
        {!attempts.length && <p className="text-muted-foreground">Nothing here yet. Your first interview takes about five minutes.</p>}
      </div>
      <Button asChild className="mt-8"><Link to="/interview">{attempts.length ? "Practice again" : "Start an interview"} <ArrowRight /></Link></Button>
    </div>
  );
}
