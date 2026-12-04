import { pick, type Rng } from "./rng";

export interface Tally {
  /** target -> vote count, only for targets that received votes */
  counts: Record<string, number>;
  /** total number of ballots counted */
  total: number;
  /** highest vote count (0 if no votes) */
  max: number;
  /** targets sharing the highest count (empty if no votes) */
  leaders: string[];
}

/** Aggregates a voter->target ballot map. Only valid targets are counted. */
export function tally(ballots: Record<string, string>, validTargets?: ReadonlySet<string>): Tally {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const target of Object.values(ballots)) {
    if (validTargets && !validTargets.has(target)) continue;
    counts[target] = (counts[target] ?? 0) + 1;
    total++;
  }
  let max = 0;
  for (const c of Object.values(counts)) max = Math.max(max, c);
  const leaders = max === 0 ? [] : Object.keys(counts).filter((k) => counts[k] === max).sort();
  return { counts, total, max, leaders };
}

/** Resolves a tie with server-side randomness. Returns null when nobody voted. */
export function resolveWinner(t: Tally, rng: Rng): string | null {
  if (t.leaders.length === 0) return null;
  if (t.leaders.length === 1) return t.leaders[0];
  return pick(rng, t.leaders);
}
