/** Shared (server + client) leaderboard ranking. */
type PlayerLike = { id: string; nickname: string; avatar: string };

export interface RankedPlayer {
  player: PlayerLike;
  score: number;
  delta?: number;
}

export function rankPlayers(players: PlayerLike[], scores: Record<string, number> | null, deltas?: Record<string, number> | null): RankedPlayer[] {
  return players
    .map((p) => ({ player: p, score: scores?.[p.id] ?? 0, delta: deltas?.[p.id] ?? 0 }))
    .sort((a, b) => b.score - a.score || a.player.nickname.localeCompare(b.player.nickname));
}
