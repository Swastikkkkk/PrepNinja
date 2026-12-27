import { useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Heading whose words rise in, after React Bits' SplitText. */
export function SplitHeading({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useGSAP(() => {
    if (still() || !ref.current) return;
    const split = new SplitText(ref.current, { type: "lines,words", mask: "lines" });
    gsap.from(split.words, { yPercent: 105, duration: 0.8, ease: "power3.out", stagger: 0.045, onComplete: () => split.revert() });
    return () => split.revert();
  }, { scope: ref, dependencies: [text] });
  return <h1 ref={ref} className={className}>{text}</h1>;
}

/** Fades its direct children up, one after another, when they come into view. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    if (still() || !ref.current) return;
    gsap.from(Array.from(ref.current.children), {
      y: 18, autoAlpha: 0, duration: 0.6, ease: "power2.out", stagger: 0.07, delay, clearProps: "all",
      scrollTrigger: { trigger: ref.current, start: "top 92%", once: true },
    });
  }, { scope: ref });
  return <div ref={ref} className={className}>{children}</div>;
}

/** A bar that fills to `value` (0 to 1). */
export function Bar({ value, tone = "bg-white" }: { value: number; tone?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const pct = Math.max(0, Math.min(1, value || 0)) * 100;
  useGSAP(() => {
    gsap.to(ref.current, { width: `${pct}%`, duration: still() ? 0 : 0.9, ease: "power3.out" });
  }, [pct]);
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div ref={ref} className={`h-full w-0 rounded-full ${tone}`} />
    </div>
  );
}

/** Ring gauge with a number in the middle. */
export function Dial({ value, caption, size = 168 }: { value: number; caption: string; size?: number }) {
  const ring = useRef<SVGCircleElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const r = 70, c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  useGSAP(() => {
    const d = still() ? 0 : 1.1;
    gsap.to(ring.current, { strokeDashoffset: c * (1 - pct / 100), duration: d, ease: "power3.out" });
    const o = { n: 0 };
    gsap.to(o, { n: pct, duration: d, ease: "power3.out", onUpdate: () => { if (num.current) num.current.textContent = String(Math.round(o.n)); } });
  }, [pct]);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${pct} out of 100, ${caption}`}>
      <svg viewBox="0 0 160 160" className="size-full -rotate-90">
        <circle cx="80" cy="80" r={r} strokeWidth="8" className="fill-none stroke-white/10" />
        <circle ref={ring} cx="80" cy="80" r={r} strokeWidth="8" strokeLinecap="round" className="fill-none stroke-white" strokeDasharray={c} strokeDashoffset={c} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span ref={num} className="text-4xl font-semibold tabular-nums tracking-tight">{pct}</span>
        <span className="text-xs text-muted-foreground">{caption}</span>
      </div>
    </div>
  );
}
