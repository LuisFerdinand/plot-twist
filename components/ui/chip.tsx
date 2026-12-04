import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const tones = {
  lime: "bg-action text-ink",
  violet: "bg-brand text-ink",
  pink: "bg-accent text-ink",
  cyan: "bg-info text-ink",
  yellow: "bg-reward text-ink",
  coral: "bg-danger text-ink",
  dark: "bg-elevated text-fg border-line",
} as const;

export function Chip({ className, tone = "dark", ...props }: ComponentProps<"span"> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border-2 border-black px-3 py-1 font-display text-xs font-bold uppercase tracking-wide",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

/** A toggleable chip used for categories / options. */
export function ToggleChip({ active, className, ...props }: ComponentProps<"button"> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 py-2 font-display text-sm font-bold transition-colors",
        active ? "border-black bg-action text-ink shadow-hard-sm" : "border-line bg-elevated text-fg hover:border-muted",
        className,
      )}
      {...props}
    />
  );
}
