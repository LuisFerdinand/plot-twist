import type { TrackName } from "./music-synth";

/** Game phases that get the tense loop: spins, votes, guesses and reveals. */
const TENSE_PHASES = new Set(["SELECTION", "VOTING", "JURY", "GUESSING", "IMPOSTOR_GUESS", "RESULT_REVEAL"]);

type PartyLike = { phase: string; paused?: boolean; index?: number; game?: { phase: string } | null } | null | undefined;

export type MusicMood = { track: Exclude<TrackName, "victory">; /** Results screens open with the victory stinger. */ results: boolean; key: string };

/** Picks the loop for the current party state. Pure: the same state always gives the same music. */
export function musicMood(party: PartyLike): MusicMood {
  if (!party) return { track: "lobby", results: false, key: "lobby" };
  const key = `${party.phase}:${party.index ?? 0}`;
  if (party.phase === "GAME_RESULTS" || party.phase === "PARTY_COMPLETE") return { track: "lobby", results: true, key };
  if (party.paused) return { track: "lobby", results: false, key };
  if (party.phase === "IN_GAME" && party.game && TENSE_PHASES.has(party.game.phase)) return { track: "tense", results: false, key };
  return { track: "game", results: false, key };
}
