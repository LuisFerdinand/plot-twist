import type { PlayerId, StatKey } from "./types";

import { AWARDS, type AwardKey } from "../awards-meta";

export { AWARDS, type AwardKey };

export interface AwardResult {
  key: AwardKey;
  playerId: PlayerId;
  value: number;
}

type Stats = Record<PlayerId, Partial<Record<StatKey, number>>>;

/**
 * Derives awards from recorded stats and scores. Each award goes to a single
 * player (ties broken by total score, then id for determinism) and is only
 * given when the underlying count is above zero.
 */
export function computeAwards(players: readonly PlayerId[], scores: Record<PlayerId, number>, stats: Stats): AwardResult[] {
  const stat = (id: PlayerId, k: StatKey) => stats[id]?.[k] ?? 0;
  const metrics: Record<AwardKey, (id: PlayerId) => number> = {
    "party-mvp": (id) => scores[id] ?? 0,
    detective: (id) => stat(id, "correctGuesses"),
    comedian: (id) => stat(id, "creativeWins"),
    "master-of-disguise": (id) => stat(id, "impostorWins"),
    "secret-agent": (id) => stat(id, "missionsVerified"),
    "creative-genius": (id) => stat(id, "creativeVotes"),
    "team-player": (id) => stat(id, "participation") + stat(id, "crewWins"),
  };
  const out: AwardResult[] = [];
  for (const key of Object.keys(metrics) as AwardKey[]) {
    let best: AwardResult | null = null;
    for (const id of players) {
      const value = metrics[key](id);
      if (value <= 0) continue;
      if (
        !best ||
        value > best.value ||
        (value === best.value && ((scores[id] ?? 0) > (scores[best.playerId] ?? 0) || ((scores[id] ?? 0) === (scores[best.playerId] ?? 0) && id < best.playerId)))
      ) {
        best = { key, playerId: id, value };
      }
    }
    if (best) out.push(best);
  }
  return out;
}
