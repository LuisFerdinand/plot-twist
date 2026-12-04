"use client";
import { Crown, Check, WifiOff } from "lucide-react";
import type { PublicPlayer } from "@/lib/server/snapshot";
import { cn } from "@/lib/utils";
import { PlayerAvatar } from "./player-avatar";

export function PlayerCard({
  player,
  isMe,
  highlight,
  trailing,
  compact,
}: {
  player: PublicPlayer;
  isMe?: boolean;
  highlight?: string;
  trailing?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border-2 bg-elevated/70 p-2 pr-3",
        isMe ? "border-action" : "border-line",
        !player.connected && "opacity-60",
      )}
      style={highlight ? { borderColor: highlight } : undefined}
    >
      <PlayerAvatar avatar={player.avatar} name={player.nickname} size={compact ? 36 : 44} connected={player.connected} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-display font-bold">{player.nickname}</span>
          {isMe && <span className="text-xs font-bold text-action">(you)</span>}
        </div>
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide">
          {player.role === "host" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-reward px-2 py-0.5 text-ink">
              <Crown className="size-3" /> Host
            </span>
          )}
          {player.ready && (
            <span className="inline-flex items-center gap-1 rounded-full bg-action px-2 py-0.5 text-ink">
              <Check className="size-3" /> Ready
            </span>
          )}
          {!player.connected && (
            <span className="inline-flex items-center gap-1 text-muted">
              <WifiOff className="size-3" /> Away
            </span>
          )}
        </div>
      </div>
      {trailing}
    </div>
  );
}

export function PlayerGrid({ players, meId, render }: { players: PublicPlayer[]; meId?: string | null; render?: (p: PublicPlayer) => React.ReactNode }) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {players.map((p) => (
        <li key={p.id}>{render ? render(p) : <PlayerCard player={p} isMe={p.id === meId} />}</li>
      ))}
    </ul>
  );
}
