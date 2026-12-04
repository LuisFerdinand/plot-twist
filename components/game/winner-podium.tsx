"use client";
import { m, useReducedMotion } from "motion/react";
import { Crown } from "@/components/brand/doodles";
import type { RankedPlayer } from "./leaderboard";
import { PlayerAvatar } from "./player-avatar";

const HEIGHTS = ["h-36", "h-24", "h-16"];
const COLORS = ["var(--pt-reward)", "var(--pt-fg)", "var(--pt-danger)"];

export function WinnerPodium({ ranked }: { ranked: RankedPlayer[] }) {
  const reduce = useReducedMotion();
  const top = ranked.slice(0, 3);
  // Visual order: 2nd, 1st, 3rd
  const order = [top[1], top[0], top[2]].map((r, i) => ({ r, place: [1, 0, 2][i] })).filter((x) => x.r);
  return (
    <div className="flex items-end justify-center gap-2 sm:gap-4" role="list" aria-label="Winners podium">
      {order.map(({ r, place }) => (
        <m.div
          key={r!.player.id}
          role="listitem"
          className="flex w-24 flex-col items-center sm:w-32"
          initial={reduce ? false : { y: 60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: reduce ? 0 : 0.3 + (2 - place) * 0.35, type: "spring", stiffness: 160, damping: 14 }}
        >
          {place === 0 && <Crown className="mb-1 size-10 text-reward" />}
          <PlayerAvatar avatar={r!.player.avatar} name={r!.player.nickname} size={place === 0 ? 84 : 64} />
          <p className="mt-2 w-full truncate text-center font-display font-bold">{r!.player.nickname}</p>
          <p className="font-mono text-sm font-bold text-muted">{r!.score.toLocaleString()}</p>
          <div
            className={`mt-2 grid w-full place-items-start justify-center rounded-t-2xl border-2 border-b-0 border-black pt-2 font-display text-3xl font-bold text-ink ${HEIGHTS[place]}`}
            style={{ background: COLORS[place] }}
          >
            {place + 1}
          </div>
        </m.div>
      ))}
    </div>
  );
}
