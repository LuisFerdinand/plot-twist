"use client";
import { m, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { PlayerAvatar } from "./player-avatar";
import { ScoreCounter } from "./score-counter";

export { rankPlayers, type RankedPlayer } from "@/lib/ranking";
import type { RankedPlayer } from "@/lib/ranking";

export function Leaderboard({ ranked, meId, limit }: { ranked: RankedPlayer[]; meId?: string | null; limit?: number }) {
  const reduce = useReducedMotion();
  const rows = limit ? ranked.slice(0, limit) : ranked;
  // Competition ranking: equal scores share a rank (1, 1, 3…).
  const ranks = rows.map((r) => rows.findIndex((x) => x.score === r.score) + 1);
  return (
    <ol className="space-y-2" aria-label="Leaderboard">
      {rows.map((r, i) => {
        const rank = ranks[i];
        return (
          <m.li
            key={r.player.id}
            layout={!reduce}
            initial={reduce ? false : { opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduce ? 0 : i * 0.05 }}
            className={cn(
              "flex items-center gap-3 rounded-2xl border-2 bg-elevated p-2 pr-4",
              r.player.id === meId ? "border-action" : "border-line",
              rank === 1 && "border-reward",
            )}
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-xl border-2 border-black font-mono text-sm font-bold",
                rank === 1 ? "bg-reward text-ink" : rank === 2 ? "bg-fg text-ink" : rank === 3 ? "bg-danger text-ink" : "bg-surface text-fg",
              )}
            >
              {rank}
            </span>
            <PlayerAvatar avatar={r.player.avatar} name="" size={36} />
            <span className="min-w-0 flex-1 truncate font-display font-bold">
              {r.player.nickname}
              {r.player.id === meId && <span className="ml-1 text-xs text-action">(you)</span>}
            </span>
            {r.delta ? <span className="font-mono text-xs font-bold text-action">+{r.delta}</span> : null}
            <ScoreCounter value={r.score} className="text-lg font-bold" />
          </m.li>
        );
      })}
    </ol>
  );
}
