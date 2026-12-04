import { GAME_META } from "@/lib/games/meta";
import type { GameType, ScoringRules } from "./types";

/** Centralised default scoring rules. */
export const DEFAULT_SCORING: ScoringRules = {
  correctGuess: 100,
  creativeWin: 100,
  creativeVote: 50,
  impostorTeamWin: 150,
  missionVerified: 150,
};

/**
 * Keeps a long game from dominating the party leaderboard: games played with
 * more rounds than their default are scaled down proportionally (never below 50%).
 */
export function normalizationFactor(gameType: GameType, totalRounds: number): number {
  const ref = GAME_META[gameType].defaultRounds;
  if (totalRounds <= ref) return 1;
  return Math.max(0.5, ref / totalRounds);
}

export function scalePoints(points: number, factor: number): number {
  if (factor === 1) return points;
  return Math.max(10, Math.round((points * factor) / 10) * 10);
}
