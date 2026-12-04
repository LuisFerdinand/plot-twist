"use client";
import Image from "next/image";
import { GAME_META, ACCENT_VAR } from "@/lib/games/meta";
import type { GameType } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { GameTimer } from "./game-timer";

export function PhaseIndicator({ steps, current, accent }: { steps: string[]; current: number; accent: string }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label="Round progress">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-1.5">
          <span
            className={cn("h-2 rounded-full border border-black transition-all", i === current ? "w-8" : "w-2", i <= current ? "" : "bg-line")}
            style={i <= current ? { background: accent } : undefined}
            aria-current={i === current ? "step" : undefined}
          />
          <span className="sr-only">
            {s}
            {i === current ? " (current)" : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function GameHeader({
  type,
  round,
  totalRounds,
  phaseLabel,
  deadline,
  totalMs,
  paused,
  steps,
  stepIndex,
}: {
  type: GameType;
  round: number;
  totalRounds: number;
  phaseLabel: string;
  deadline: number | null;
  totalMs?: number;
  paused?: boolean;
  steps?: string[];
  stepIndex?: number;
}) {
  const meta = GAME_META[type];
  const accent = ACCENT_VAR[meta.accent];
  return (
    <header className="flex items-center gap-3 rounded-3xl border-2 border-line bg-surface p-2.5 pr-3">
      <Image src={meta.cover} alt="" width={48} height={48} className="size-12 rounded-2xl border-2 border-black object-cover" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-sm font-bold" style={{ color: accent }}>
          {meta.shortName}
        </p>
        <p className="flex items-center gap-2 truncate text-xs font-bold uppercase tracking-wide text-muted">
          {totalRounds > 1 && (
            <span className="font-mono">
              R{round}/{totalRounds}
            </span>
          )}
          <span className="truncate">{phaseLabel}</span>
        </p>
        {steps && stepIndex !== undefined && (
          <div className="mt-1">
            <PhaseIndicator steps={steps} current={stepIndex} accent={accent} />
          </div>
        )}
      </div>
      <GameTimer deadline={deadline} totalMs={totalMs} paused={paused} />
    </header>
  );
}
