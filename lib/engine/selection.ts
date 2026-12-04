import { pick, shuffle, type Rng } from "./rng";

export type SelectionMode = "balanced" | "random" | "rotation";

export interface SelectionHistory {
  /** How many times each player has been selected in this game. */
  timesSelected: Record<string, number>;
  /** Remaining rotation queue (rotation mode). */
  rotation: string[];
  /** Players selected in the previous round (avoid immediate repeats when possible). */
  last: string[];
}

export function emptyHistory(): SelectionHistory {
  return { timesSelected: {}, rotation: [], last: [] };
}

/**
 * Selects `count` distinct players from `eligible`.
 *
 * - balanced (default): players selected the fewest times are preferred, ties random,
 *   and the previous round's players are avoided when someone else is available.
 * - random: uniform among eligible.
 * - rotation: everyone is picked once (shuffled order) before anyone repeats.
 */
export function selectPlayers(
  mode: SelectionMode,
  eligible: readonly string[],
  history: SelectionHistory,
  count: number,
  rng: Rng,
): { selected: string[]; history: SelectionHistory } {
  const pool = [...new Set(eligible)];
  if (pool.length === 0 || count <= 0) return { selected: [], history };
  const n = Math.min(count, pool.length);
  const selected: string[] = [];
  let rotation = history.rotation.filter((id) => pool.includes(id));

  for (let i = 0; i < n; i++) {
    const remaining = pool.filter((id) => !selected.includes(id));
    let choice: string;
    if (mode === "random") {
      choice = pick(rng, remaining);
    } else if (mode === "rotation") {
      rotation = rotation.filter((id) => remaining.includes(id));
      if (rotation.length === 0) {
        // Refill, avoiding an immediate repeat of the last pick when possible.
        let refill = shuffle(rng, remaining);
        if (refill.length > 1 && history.last.includes(refill[0])) refill = [...refill.slice(1), refill[0]];
        rotation = refill;
      }
      choice = rotation[0];
      rotation = rotation.slice(1);
    } else {
      const fresh = remaining.filter((id) => !history.last.includes(id));
      const candidates = fresh.length > 0 ? fresh : remaining;
      const min = Math.min(...candidates.map((id) => history.timesSelected[id] ?? 0));
      choice = pick(
        rng,
        candidates.filter((id) => (history.timesSelected[id] ?? 0) === min),
      );
    }
    selected.push(choice);
  }

  const timesSelected = { ...history.timesSelected };
  for (const id of selected) timesSelected[id] = (timesSelected[id] ?? 0) + 1;
  return { selected, history: { timesSelected, rotation, last: selected } };
}
