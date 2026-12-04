"use client";
import { Check } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import type { PublicPlayer } from "@/lib/server/snapshot";
import { cn } from "@/lib/utils";
import { PlayerAvatar } from "./player-avatar";
import { Progress } from "@/components/ui/progress";

/** A large tappable choice (player or answer). */
export function VotingCard({
  selected,
  disabled,
  onSelect,
  accent = "var(--pt-action)",
  children,
  label,
}: {
  selected?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  accent?: string;
  children: React.ReactNode;
  label: string;
}) {
  const reduce = useReducedMotion();
  return (
    <m.button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={label}
      whileTap={reduce ? undefined : { scale: 0.96 }}
      className={cn(
        "relative flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors disabled:cursor-not-allowed",
        selected ? "border-black text-ink shadow-hard" : "border-line bg-elevated hover:border-muted disabled:opacity-60",
      )}
      style={selected ? { background: accent } : undefined}
    >
      {children}
      {selected && (
        <span className="ml-auto grid size-7 shrink-0 place-items-center rounded-full border-2 border-black bg-fg text-ink">
          <Check className="size-4" />
        </span>
      )}
    </m.button>
  );
}

export function PlayerVoteGrid({
  players,
  selectedId,
  onVote,
  disabledIds = [],
  locked,
  accent,
  meId,
}: {
  players: PublicPlayer[];
  selectedId: string | null;
  onVote: (id: string) => void;
  disabledIds?: string[];
  locked?: boolean;
  accent?: string;
  meId?: string;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {players.map((p) => (
        <VotingCard
          key={p.id}
          selected={selectedId === p.id}
          disabled={locked || disabledIds.includes(p.id)}
          onSelect={() => onVote(p.id)}
          accent={accent}
          label={`Vote for ${p.nickname}`}
        >
          <PlayerAvatar avatar={p.avatar} name="" size={40} />
          <span className="truncate font-display text-lg font-bold">
            {p.nickname}
            {p.id === meId && <span className="ml-1 text-xs opacity-70">(you)</span>}
          </span>
        </VotingCard>
      ))}
    </div>
  );
}

/** Aggregate-only progress: never reveals who voted for whom. */
export function VoteProgress({ done, total, label = "voted", accent }: { done: number; total: number; label?: string; accent?: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs font-bold uppercase tracking-wide text-muted">
        <span>
          <span className="font-mono text-fg">{done}</span>/{total} {label}
        </span>
        {done >= total && total > 0 && <span className="text-action">Everyone&apos;s in!</span>}
      </div>
      <Progress value={done} max={Math.max(1, total)} color={accent} label={`${done} of ${total} ${label}`} />
    </div>
  );
}
