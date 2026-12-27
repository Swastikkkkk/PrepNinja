import * as React from "react"

import { cn } from "@/lib/utils"

const tones = {
  plain: "border bg-white/5 text-muted-foreground",
  good: "bg-good/12 text-good",
  warn: "bg-warn/12 text-warn",
}

export function Badge({ className, tone = "plain", ...props }: React.ComponentProps<"span"> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium [&_svg]:size-3.5", tones[tone], className)}
      {...props}
    />
  )
}
