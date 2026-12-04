"use client";
import { Timer } from "lucide-react";
import { useCountdown } from "@/hooks/use-countdown";
import { cn } from "@/lib/utils";

/** Server-deadline countdown. Rendered locally — no per-second broadcasts. */
export function GameTimer({ deadline, totalMs, className, paused }: { deadline: number | null; totalMs?: number; className?: string; paused?: boolean }) {
  const { remainingMs, seconds } = useCountdown(paused ? null : deadline);
  if (paused) {
    return <span className={cn("inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-reward px-3 py-1 font-mono text-sm font-bold text-ink", className)}>PAUSED</span>;
  }
  if (remainingMs === null || seconds === null) return null;
  const urgent = seconds <= 5;
  const pct = totalMs ? Math.max(0, Math.min(1, remainingMs / totalMs)) : null;
  const mm = Math.floor(seconds / 60);
  const ss = String(seconds % 60).padStart(2, "0");
  return (
    <span
      className={cn(
        "relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border-2 border-black px-3 py-1 font-mono text-sm font-bold text-ink",
        urgent ? "animate-pulse bg-danger" : "bg-action",
        className,
      )}
      role="timer"
      aria-live={urgent ? "assertive" : "off"}
      aria-label={`${seconds} seconds left`}
    >
      {pct !== null && <span className="absolute inset-y-0 left-0 bg-black/15" style={{ width: `${(1 - pct) * 100}%` }} aria-hidden />}
      <Timer className="relative size-4" aria-hidden />
      <span className="relative">{mm > 0 ? `${mm}:${ss}` : seconds}</span>
    </span>
  );
}
