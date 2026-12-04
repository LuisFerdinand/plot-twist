import Image from "next/image";
import { Users, Clock, EyeOff } from "lucide-react";
import type { GameType } from "@/lib/engine/types";
import { ACCENT_VAR, GAME_META } from "@/lib/games/meta";
import { cn } from "@/lib/utils";

export function GameCard({ type, className, compact }: { type: GameType; className?: string; compact?: boolean }) {
  const meta = GAME_META[type];
  const accent = ACCENT_VAR[meta.accent];
  return (
    <article
      className={cn("group overflow-hidden rounded-3xl border-2 bg-surface transition-transform duration-200 hover:-translate-y-1", className)}
      style={{ borderColor: accent, boxShadow: `5px 5px 0 0 #000` }}
    >
      <div className="relative aspect-[460/416] overflow-hidden bg-elevated">
        <Image
          src={meta.cover}
          alt={`${meta.name} cover art`}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
      {!compact && (
        <div className="space-y-3 p-4">
          <p className="text-sm text-muted">{meta.description}</p>
          <div className="flex flex-wrap gap-2 text-xs font-bold uppercase tracking-wide">
            <span className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-1">
              <Users className="size-3.5" /> {meta.minPlayers}–{meta.maxPlayers}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-1">
              <Clock className="size-3.5" /> ~{Math.round(meta.minutesPerRound * meta.defaultRounds)} min
            </span>
            {meta.anonymous && (
              <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-ink" style={{ background: accent }}>
                <EyeOff className="size-3.5" /> Anonymous
              </span>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
