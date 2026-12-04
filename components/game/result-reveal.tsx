"use client";
import { m, useReducedMotion } from "motion/react";
import type { PublicPlayer } from "@/lib/server/snapshot";
import { cn } from "@/lib/utils";
import { PlayerAvatar } from "./player-avatar";

/** Dramatic reveal panel. */
export function ResultReveal({ title, children, accent = "var(--pt-reward)", className }: { title: string; children: React.ReactNode; accent?: string; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <m.section
      className={cn("rounded-3xl border-2 border-black bg-surface p-5 shadow-[6px_6px_0_0_#000]", className)}
      initial={reduce ? false : { scale: 0.85, opacity: 0, y: 20 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 220, damping: 18 }}
      aria-live="polite"
    >
      <h2 className="font-display text-sm font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </m.section>
  );
}

/** Aggregate vote bars (counts per player). Never shows individual ballots. */
export function VoteBars({ counts, players, highlight = [], accent = "var(--pt-accent)" }: { counts: Record<string, number>; players: PublicPlayer[]; highlight?: string[]; accent?: string }) {
  const reduce = useReducedMotion();
  const rows = players
    .map((p) => ({ p, n: counts[p.id] ?? 0 }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="text-muted">No votes this time.</p>;
  return (
    <ul className="space-y-2">
      {rows.map(({ p, n }, i) => (
        <li key={p.id} className="flex items-center gap-2">
          <PlayerAvatar avatar={p.avatar} name="" size={32} />
          <span className="w-24 truncate font-display text-sm font-bold sm:w-32">{p.nickname}</span>
          <span className="relative h-7 flex-1 overflow-hidden rounded-full border-2 border-black bg-elevated">
            <m.span
              className="absolute inset-y-0 left-0 rounded-full"
              style={{ background: highlight.includes(p.id) ? "var(--pt-reward)" : accent }}
              initial={reduce ? false : { width: 0 }}
              animate={{ width: `${(n / max) * 100}%` }}
              transition={{ delay: reduce ? 0 : 0.2 + i * 0.1, duration: 0.6, ease: "easeOut" }}
            />
          </span>
          <span className="w-6 text-right font-mono font-bold">{n}</span>
        </li>
      ))}
    </ul>
  );
}
