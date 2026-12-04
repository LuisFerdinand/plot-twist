import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The base Midnight Arcade surface: dark panel, chunky border, optional accent glow. */
export function Panel({ className, accent, ...props }: ComponentProps<"div"> & { accent?: string }) {
  return (
    <div
      className={cn("rounded-3xl border-2 border-line bg-surface p-5", className)}
      style={accent ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}22, 0 12px 40px -18px ${accent}` } : undefined}
      {...props}
    />
  );
}

export function SectionLabel({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("flex items-center gap-2 font-display text-xs font-bold uppercase tracking-[0.18em] text-muted", className)} {...props}>
      <svg viewBox="0 0 24 24" className="size-4 text-reward" aria-hidden fill="currentColor">
        <path d="M3 18h18l-2-10-5 4-2-7-2 7-5-4z" />
      </svg>
      {children}
    </div>
  );
}
