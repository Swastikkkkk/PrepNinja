import { useEffect, useRef } from "react";

/** A still, sparse star field behind every page. Drawn once, redrawn only when the width changes. */
export default function Stars() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    let width = 0;
    let timer = 0;
    const draw = () => {
      const w = window.innerWidth;
      const h = Math.max(window.innerHeight, window.screen?.height || 0);
      if (w === width) return;
      width = w;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = w * dpr;
      c.height = h * dpr;
      c.style.width = `${w}px`;
      c.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let seed = 4099;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0, n = Math.round((w * h) / 9000); i < n; i++) {
        ctx.fillStyle = `rgba(255,255,255,${(rnd() * 0.4 + 0.1).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(rnd() * w, rnd() * h, rnd() * 0.8 + 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    draw();
    const onResize = () => { clearTimeout(timer); timer = window.setTimeout(draw, 160); };
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("resize", onResize); clearTimeout(timer); };
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 -z-10" />;
}
