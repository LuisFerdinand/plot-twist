"use client";
import Image from "next/image";
import { m, useReducedMotion } from "motion/react";
import { ACCENT_VAR, GAME_META } from "@/lib/games/meta";
import type { GameType } from "@/lib/engine/types";
import { GameTimer } from "./game-timer";

/** Full-bleed intro card between games. */
export function GameTransition({ type, index, total, deadline, paused, footer }: { type: GameType; index: number; total: number; deadline: number | null; paused?: boolean; footer?: React.ReactNode }) {
  const reduce = useReducedMotion();
  const meta = GAME_META[type];
  const accent = ACCENT_VAR[meta.accent];
  return (
    <m.section
      className="mx-auto flex max-w-lg flex-col items-center text-center"
      initial={reduce ? false : { opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 180, damping: 18 }}
    >
      <p className="font-display text-xs font-bold uppercase tracking-[0.25em] text-muted">
        Game {index + 1} of {total}
      </p>
      <m.div
        className="mt-4 w-full overflow-hidden rounded-3xl border-[3px] border-black shadow-[8px_8px_0_0_#000]"
        initial={reduce ? false : { rotate: -6, y: 40 }}
        animate={{ rotate: 0, y: 0 }}
        transition={{ type: "spring", stiffness: 140, damping: 12, delay: 0.1 }}
        style={{ background: accent }}
      >
        <Image src={meta.cover} alt="" width={720} height={540} className="aspect-[4/3] w-full object-cover" loading="eager" />
      </m.div>
      <h1 className="mt-6 font-display text-4xl font-bold sm:text-5xl" style={{ color: accent }}>
        {meta.name}
      </h1>
      <p className="mt-2 text-lg text-muted">{meta.tagline}</p>
      <ol className="mt-5 w-full space-y-2 text-left">
        {meta.howToPlay.slice(0, 3).map((s, i) => (
          <li key={s} className="flex gap-3 rounded-2xl border-2 border-line bg-surface p-3 text-sm">
            <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-black font-display text-xs font-bold text-ink" style={{ background: accent }}>
              {i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>
      {meta.identityNotice && <p className="mt-3 rounded-2xl border-2 border-info/60 bg-info/10 p-3 text-left text-sm">{meta.identityNotice}</p>}
      <div className="mt-5 flex items-center gap-3">
        <span className="text-sm font-bold text-muted">Starting in</span>
        <GameTimer deadline={deadline} paused={paused} />
      </div>
      {footer}
    </m.section>
  );
}
