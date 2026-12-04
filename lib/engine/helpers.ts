import { ELIGIBLE_INTENSITIES, type Intensity } from "./settings";
import type { BaseGameState, EngineContext, EnginePlayer, PlayerId } from "./types";

export function setPhase<S extends BaseGameState>(
  state: S,
  phase: S["phase"],
  ctx: EngineContext,
  durationMs: number | null,
): S {
  return {
    ...state,
    phase,
    phaseStartedAt: ctx.now,
    deadline: durationMs === null ? null : ctx.now + durationMs,
  };
}

export function playerIds(ctx: EngineContext): PlayerId[] {
  return ctx.players.map((p) => p.id);
}

/** Players we wait on before advancing early. Falls back to everyone if nobody is "connected". */
export function waitingOn(ctx: EngineContext): PlayerId[] {
  const connected = ctx.players.filter((p) => p.connected).map((p) => p.id);
  return connected.length > 0 ? connected : playerIds(ctx);
}

export function isPlayer(ctx: EngineContext, id: string): boolean {
  return ctx.players.some((p) => p.id === id);
}

export function findPlayer(ctx: EngineContext, id: string): EnginePlayer | undefined {
  return ctx.players.find((p) => p.id === id);
}

/** True when every player we are waiting on is in `acted`. */
export function everyoneActed(ctx: EngineContext, acted: Iterable<PlayerId>): boolean {
  const set = new Set(acted);
  const waiting = waitingOn(ctx);
  return waiting.length > 0 && waiting.every((id) => set.has(id));
}

export function eligibleIntensities(ctx: EngineContext): readonly Intensity[] {
  return ELIGIBLE_INTENSITIES[ctx.settings.intensity];
}

export function excludedBy(ctx: EngineContext, ids: readonly PlayerId[]): Set<string> {
  const out = new Set<string>();
  for (const id of ids) for (const c of findPlayer(ctx, id)?.excludedCategories ?? []) out.add(c);
  return out;
}

export const seconds = (s: number) => s * 1000;

/** Normalises free text from players (trim, collapse whitespace, strip control chars). */
export function cleanText(input: string): string {
  return input
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
