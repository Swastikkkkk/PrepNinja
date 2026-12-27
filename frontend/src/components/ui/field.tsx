import * as React from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"

const base =
  "w-full rounded-xl border bg-white/[0.04] px-3.5 text-[15px] outline-none transition-colors placeholder:text-white/35 hover:border-white/20 focus:border-white/40 md:text-sm"

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  )
}
export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input className={cn(base, "h-11", className)} {...p} />
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => (
  <textarea className={cn(base, "min-h-28 resize-y py-3 leading-relaxed", className)} {...p} />
)
export const Select = ({ className, children, ...p }: React.ComponentProps<"select">) => (
  <span className="relative block">
    <select className={cn(base, "h-11 appearance-none pr-10 [&>option]:bg-neutral-900", className)} {...p}>{children}</select>
    <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
  </span>
)

/** A row of choices where one is on. */
export function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl border bg-white/[0.04] p-1">
      {options.map((o) => (
        <button
          key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn("h-9 flex-1 rounded-lg px-3 text-sm font-medium transition-colors", value === o.value ? "bg-white text-black" : "text-muted-foreground hover:text-foreground")}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
