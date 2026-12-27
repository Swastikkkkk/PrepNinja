import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import Stars from "./Stars";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/interview", label: "Interview" },
  { to: "/coding", label: "Coding round" },
  { to: "/resume", label: "Resume check" },
  { to: "/progress", label: "Progress" },
];

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
      <img src="/favicon.svg" alt="" className="size-7 rounded-lg border" />
      PrepNinja
    </Link>
  );
}

export default function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <Stars />
      <header className="sticky top-0 z-40 border-b border-white/8 bg-black/80 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => cn("rounded-full px-3.5 py-2 text-sm transition-colors", isActive ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <button className="-mr-2 p-2 md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {open && (
          <nav className="border-t border-white/8 px-5 py-2 md:hidden">
            {LINKS.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => cn("block py-3 text-base", isActive ? "text-foreground" : "text-muted-foreground")}>{l.label}</NavLink>
            ))}
          </nav>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-white/8">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>Built by <a className="text-foreground hover:underline" href="https://swastikkkkk.github.io">Swastik Dutt</a>. Questions and scoring run on NVIDIA Nemotron.</p>
          <a className="hover:text-foreground" href="https://github.com/Swastikkkkk/PrepNinja">Source on GitHub</a>
        </div>
      </footer>
    </div>
  );
}

export function PageHead({ title, text }: { title: string; text: string }) {
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground md:text-base">{text}</p>
    </div>
  );
}
