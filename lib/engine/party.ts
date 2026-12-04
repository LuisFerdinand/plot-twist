import { z } from "zod";
import { getGameModule, type GameState } from "@/lib/games/registry";
import { GAME_META } from "@/lib/games/meta";
import { computeAwards, type AwardResult } from "./awards";
import { playerIds, seconds } from "./helpers";
import {
  assignMissing,
  createMissions,
  finalizeMissions,
  missionAct,
  missionActionSchema,
  missionPrivateView,
  missionPublicSummary,
  missionRecap,
  type MissionsState,
} from "./missions";
import { normalizationFactor, scalePoints } from "./scoring";
import { fail, ok, type ActionResult, type Effect, type EngineContext, type GameType, type PlayerId, type StatKey, type Transition } from "./types";

export const INTRO_MS = seconds(8);
export const RESULTS_MS = seconds(12);
/** A host pause is a timed break: one minute, extendable a minute at a time. */
export const PAUSE_MS = seconds(60);
export const MAX_PAUSE_MS = seconds(10 * 60);

export interface PlaylistItem {
  entryId: string;
  gameType: GameType;
  rounds: number;
  config: unknown;
  status: "pending" | "active" | "completed" | "skipped";
}

export interface PartyState {
  schemaVersion: 1;
  phase: "GAME_INTRO" | "IN_GAME" | "GAME_RESULTS" | "PARTY_COMPLETE";
  /** `until` is when the break auto-resumes (null only for parties paused before timed breaks existed). */
  paused: { remainingMs: number | null; until?: number | null } | null;
  playlist: PlaylistItem[];
  index: number;
  deadline: number | null;
  phaseStartedAt: number;
  game: GameState | null;
  gameSessionId: string | null;
  scores: Record<PlayerId, number>;
  lastGameScores: Record<PlayerId, number>;
  stats: Record<PlayerId, Partial<Record<StatKey, number>>>;
  missions: MissionsState | null;
  awards: AwardResult[] | null;
}

export const partyCommandSchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("host"), type: z.enum(["next", "skip-game", "pause", "extend-pause", "resume", "end-party"]) }),
  z.object({ scope: z.literal("game"), action: z.object({ type: z.string().min(1).max(32) }).passthrough() }),
  z.object({ scope: z.literal("mission"), action: missionActionSchema }),
]);
export type PartyCommand = z.infer<typeof partyCommandSchema>;

/* ------------------------------- helpers -------------------------------- */

export function effectiveDeadline(state: PartyState): number | null {
  if (state.paused) return null;
  if (state.phase === "IN_GAME") return state.game?.deadline ?? null;
  return state.deadline;
}

/** Lifts a pause at `at`, giving the phase back the time it had left (at least 3s). */
function resumeAt(state: PartyState, at: number): PartyState {
  const remaining = state.paused?.remainingMs ?? null;
  const deadline = remaining === null ? null : at + Math.max(remaining, 3000);
  return state.phase === "IN_GAME" && state.game ? { ...state, paused: null, game: { ...state.game, deadline } } : { ...state, paused: null, deadline };
}

function withPhase(state: PartyState, phase: PartyState["phase"], ctx: EngineContext, durationMs: number | null): PartyState {
  return { ...state, phase, phaseStartedAt: ctx.now, deadline: durationMs === null ? null : ctx.now + durationMs };
}

/**
 * Applies a game transition at party level: scales and namespaces score
 * effects, accumulates stats, and finishes the game when it completes.
 */
function applyGame(state: PartyState, t: Transition<GameState>, ctx: EngineContext): Transition<PartyState> {
  const effects: Effect[] = [];
  const scores = { ...state.scores };
  const lastGameScores = { ...state.lastGameScores };
  const stats = { ...state.stats };
  const factor = normalizationFactor(t.state.type, t.state.totalRounds);
  let scored = false;
  for (const e of t.effects) {
    if (e.type === "score") {
      if (!ctx.settings.scoringEnabled) continue;
      const points = scalePoints(e.points, factor);
      scores[e.playerId] = (scores[e.playerId] ?? 0) + points;
      lastGameScores[e.playerId] = (lastGameScores[e.playerId] ?? 0) + points;
      effects.push({ ...e, points, key: `${state.gameSessionId}:${e.key}` });
      scored = true;
    } else if (e.type === "stat") {
      stats[e.playerId] = { ...stats[e.playerId], [e.stat]: (stats[e.playerId]?.[e.stat] ?? 0) + e.inc };
    } else {
      effects.push(e);
    }
  }
  if (scored) effects.push({ type: "event", name: "SCORE_UPDATED" });
  const next: PartyState = { ...state, game: t.state, scores, lastGameScores, stats };
  if (t.state.complete) return finishGame(next, ctx, effects);
  return { state: next, effects };
}

function applyStats(state: PartyState, effects: Effect[], ctx: EngineContext): Transition<PartyState> {
  const out: Effect[] = [];
  const scores = { ...state.scores };
  const stats = { ...state.stats };
  for (const e of effects) {
    if (e.type === "score") {
      if (!ctx.settings.scoringEnabled) continue;
      scores[e.playerId] = (scores[e.playerId] ?? 0) + e.points;
      out.push(e);
    } else if (e.type === "stat") {
      stats[e.playerId] = { ...stats[e.playerId], [e.stat]: (stats[e.playerId]?.[e.stat] ?? 0) + e.inc };
    } else out.push(e);
  }
  return { state: { ...state, scores, stats }, effects: out };
}

function startGame(state: PartyState, ctx: EngineContext, effects: Effect[] = []): Transition<PartyState> {
  const item = state.playlist[state.index];
  if (!item) return completeParty(state, ctx, effects);
  const gameModule = getGameModule(item.gameType);
  if (ctx.players.length < gameModule.meta.minPlayers) {
    const playlist = state.playlist.map((p, i) => (i === state.index ? { ...p, status: "skipped" as const } : p));
    return advanceToNext({ ...state, playlist }, ctx, [...effects, { type: "event", name: "GAME_COMPLETED", data: { skipped: true } }]);
  }
  const parsed = gameModule.configSchema.safeParse(item.config);
  const config = parsed.success ? parsed.data : gameModule.defaultConfig(item.rounds, ctx.settings);
  const gameSessionId = ctx.newId();
  let next: PartyState = {
    ...withPhase(state, "IN_GAME", ctx, null),
    gameSessionId,
    lastGameScores: {},
    playlist: state.playlist.map((p, i) => (i === state.index ? { ...p, status: "active" as const } : p)),
  };
  const out: Effect[] = [
    ...effects,
    { type: "game-started", gameSessionId, gameType: item.gameType, entryId: item.entryId },
    { type: "event", name: "GAME_STARTED", data: { gameType: item.gameType } },
  ];
  if (item.gameType === "secret-mission") {
    const m = next.missions ? assignMissing(next.missions, ctx) : createMissions(ctx);
    next = { ...next, missions: m.state };
    out.push(...m.effects);
  }
  const t = applyGame(next, gameModule.init(ctx, config), ctx);
  return { state: t.state, effects: [...out, ...t.effects] };
}

function finishGame(state: PartyState, ctx: EngineContext, effects: Effect[], status: "completed" | "skipped" = "completed"): Transition<PartyState> {
  const item = state.playlist[state.index];
  const playlist = state.playlist.map((p, i) => (i === state.index ? { ...p, status } : p));
  const out: Effect[] = [...effects];
  if (state.gameSessionId && item) out.push({ type: "game-finished", gameSessionId: state.gameSessionId, status, entryId: item.entryId });
  out.push({ type: "event", name: "GAME_COMPLETED" });
  const next: PartyState = { ...state, playlist };
  const hasMore = playlist.some((p, i) => i > state.index && p.status === "pending");
  if (!hasMore) return completeParty(next, ctx, out);
  return { state: withPhase(next, "GAME_RESULTS", ctx, ctx.settings.autoAdvance ? RESULTS_MS : null), effects: out };
}

function advanceToNext(state: PartyState, ctx: EngineContext, effects: Effect[] = []): Transition<PartyState> {
  const nextIndex = state.playlist.findIndex((p, i) => i > state.index && p.status === "pending");
  if (nextIndex === -1) return completeParty(state, ctx, effects);
  return {
    state: { ...withPhase(state, "GAME_INTRO", ctx, INTRO_MS), index: nextIndex, game: null, gameSessionId: null },
    effects: [...effects, { type: "event", name: "PHASE_CHANGED" }],
  };
}

function completeParty(state: PartyState, ctx: EngineContext, effects: Effect[]): Transition<PartyState> {
  const out = [...effects];
  let missions = state.missions;
  if (missions) {
    const f = finalizeMissions(missions);
    missions = f.state;
    out.push(...f.effects);
  }
  const awards = computeAwards(playerIds(ctx), state.scores, state.stats);
  out.push({ type: "event", name: "PARTY_COMPLETED" });
  // The finished game state (which may hold anonymous authorship) is dropped once the party ends.
  return { state: { ...withPhase(state, "PARTY_COMPLETE", ctx, null), missions, awards, paused: null, game: null }, effects: out };
}

/* -------------------------------- public -------------------------------- */

export function createPartyState(ctx: EngineContext, playlist: Omit<PlaylistItem, "status">[]): Transition<PartyState> {
  let state: PartyState = {
    schemaVersion: 1,
    phase: "GAME_INTRO",
    paused: null,
    playlist: playlist.map((p) => ({ ...p, status: "pending" })),
    index: 0,
    deadline: ctx.now + INTRO_MS,
    phaseStartedAt: ctx.now,
    game: null,
    gameSessionId: null,
    scores: Object.fromEntries(playerIds(ctx).map((id) => [id, 0])),
    lastGameScores: {},
    stats: {},
    missions: null,
    awards: null,
  };
  const effects: Effect[] = [{ type: "event", name: "PARTY_STARTED" }];
  if (ctx.settings.secretMissionOverlay) {
    const m = createMissions(ctx);
    state = { ...state, missions: m.state };
    effects.push(...m.effects);
  }
  return { state, effects };
}

export function partyAct(state: PartyState, actorId: PlayerId, isHost: boolean, cmd: PartyCommand, ctx: EngineContext): ActionResult<PartyState> {
  if (cmd.scope === "mission") {
    if (!state.missions) return fail("Secret missions aren't active.");
    if (state.phase === "PARTY_COMPLETE" && cmd.action.type !== "recap-consent") return fail("The party is over.");
    const r = missionAct(state.missions, actorId, cmd.action, ctx);
    if (!r.ok) return r;
    const t = applyStats({ ...state, missions: r.state }, r.effects, ctx);
    return ok(t.state, t.effects);
  }

  if (cmd.scope === "game") {
    if (state.phase !== "IN_GAME" || !state.game) return fail("No game is running.");
    if (state.paused) return fail("The party is paused.");
    const gameModule = getGameModule(state.game.type);
    const parsed = gameModule.actionSchema.safeParse(cmd.action);
    if (!parsed.success) return fail("That action isn't valid.");
    const r = gameModule.act(state.game, actorId, parsed.data, ctx);
    if (!r.ok) return r;
    const t = applyGame(state, r, ctx);
    return ok(t.state, t.effects);
  }

  if (!isHost) return fail("Only the host can do that.");
  switch (cmd.type) {
    case "next": {
      if (state.paused) return fail("Resume the party first.");
      if (state.phase === "GAME_INTRO") {
        const t = startGame(state, ctx);
        return ok(t.state, t.effects);
      }
      if (state.phase === "IN_GAME" && state.game) {
        const t = applyGame(state, getGameModule(state.game.type).hostAdvance(state.game, ctx), ctx);
        return ok(t.state, t.effects);
      }
      if (state.phase === "GAME_RESULTS") {
        const t = advanceToNext(state, ctx);
        return ok(t.state, t.effects);
      }
      return fail("The party is over.");
    }
    case "skip-game": {
      if (state.phase === "PARTY_COMPLETE") return fail("The party is over.");
      if (state.phase === "GAME_RESULTS") {
        const nextIndex = state.playlist.findIndex((p, i) => i > state.index && p.status === "pending");
        if (nextIndex === -1) return fail("No upcoming game to skip.");
        const playlist = state.playlist.map((p, i) => (i === nextIndex ? { ...p, status: "skipped" as const } : p));
        return ok({ ...state, playlist }, [{ type: "event", name: "STATE_CHANGED" }]);
      }
      if (state.phase === "IN_GAME") {
        const t = finishGame(state, ctx, [], "skipped");
        if (t.state.phase === "GAME_RESULTS") {
          const a = advanceToNext(t.state, ctx, t.effects);
          return ok({ ...a.state, paused: null }, a.effects);
        }
        return ok(t.state, t.effects);
      }
      const playlist = state.playlist.map((p, i) => (i === state.index ? { ...p, status: "skipped" as const } : p));
      const t = advanceToNext({ ...state, playlist }, ctx);
      return ok({ ...t.state, paused: null }, t.effects);
    }
    case "pause": {
      if (state.paused || state.phase === "PARTY_COMPLETE") return fail("Can't pause right now.");
      const d = effectiveDeadline(state);
      return ok({ ...state, paused: { remainingMs: d === null ? null : Math.max(0, d - ctx.now), until: ctx.now + PAUSE_MS } }, [{ type: "event", name: "STATE_CHANGED" }]);
    }
    case "extend-pause": {
      if (!state.paused) return fail("The party isn't paused.");
      const from = Math.max(ctx.now, state.paused.until ?? ctx.now);
      const until = Math.min(from + PAUSE_MS, ctx.now + MAX_PAUSE_MS);
      if (until <= from) return fail("That's the longest break allowed.");
      return ok({ ...state, paused: { ...state.paused, until } }, [{ type: "event", name: "STATE_CHANGED" }]);
    }
    case "resume": {
      if (!state.paused) return fail("The party isn't paused.");
      return ok(resumeAt(state, ctx.now), [{ type: "event", name: "STATE_CHANGED" }]);
    }
    case "end-party": {
      if (state.phase === "PARTY_COMPLETE") return fail("Already over.");
      let s = state;
      const effects: Effect[] = [];
      if (state.phase === "IN_GAME" && state.gameSessionId) {
        const item = state.playlist[state.index];
        effects.push({ type: "game-finished", gameSessionId: state.gameSessionId, status: "skipped", entryId: item.entryId });
        s = { ...s, playlist: s.playlist.map((p, i) => (i === s.index ? { ...p, status: "skipped" as const } : p)) };
      }
      const t = completeParty(s, ctx, effects);
      return ok(t.state, t.effects);
    }
  }
}

/** Runs the due timeout transition, or returns null when nothing is due. */
export function partyTimeout(state: PartyState, ctx: EngineContext): Transition<PartyState> | null {
  if (state.paused) {
    const until = state.paused.until ?? null;
    if (until === null || ctx.now < until) return null;
    // The break is over: resume from when it ended, so an idle room catches up correctly.
    return { state: resumeAt(state, until), effects: [{ type: "event", name: "STATE_CHANGED" }] };
  }
  const deadline = effectiveDeadline(state);
  if (deadline === null || ctx.now < deadline) return null;
  switch (state.phase) {
    case "GAME_INTRO":
      return startGame(state, ctx);
    case "IN_GAME":
      if (!state.game) return advanceToNext(state, ctx);
      return applyGame(state, getGameModule(state.game.type).timeout(state.game, ctx), ctx);
    case "GAME_RESULTS":
      return advanceToNext(state, ctx);
    case "PARTY_COMPLETE":
      return null;
  }
}

/** Applies any overdue timeouts (bounded), e.g. after a room was idle. */
export function reconcileParty(state: PartyState, ctx: EngineContext, maxSteps = 6): Transition<PartyState> | null {
  let current = state;
  const effects: Effect[] = [];
  let changed = false;
  for (let i = 0; i < maxSteps; i++) {
    const t = partyTimeout(current, ctx);
    if (!t) break;
    current = t.state;
    effects.push(...t.effects);
    changed = true;
  }
  return changed ? { state: current, effects } : null;
}

/** Late joiners get a mission if the overlay is running. */
export function syncPlayers(state: PartyState, ctx: EngineContext): Transition<PartyState> | null {
  if (!state.missions || state.phase === "PARTY_COMPLETE") return null;
  const m = assignMissing(state.missions, ctx);
  if (m.effects.length === 0) return null;
  return { state: { ...state, missions: m.state }, effects: m.effects };
}

/* --------------------------------- views -------------------------------- */

export function partyPublicView(state: PartyState, ctx: EngineContext) {
  const item = state.playlist[state.index];
  return {
    phase: state.phase,
    paused: Boolean(state.paused),
    /** When a host break ends (server time), or null for no break / an open-ended legacy pause. */
    pausedUntil: state.paused?.until ?? null,
    index: state.index,
    playlist: state.playlist.map((p) => ({ gameType: p.gameType, rounds: p.rounds, status: p.status })),
    currentGameType: item?.gameType ?? null,
    deadline: effectiveDeadline(state),
    phaseStartedAt: state.phaseStartedAt,
    game: state.game && state.phase === "IN_GAME" ? getGameModule(state.game.type).publicView(state.game, ctx) : null,
    scoringEnabled: ctx.settings.scoringEnabled,
    scores: ctx.settings.scoringEnabled ? state.scores : null,
    lastGameScores: ctx.settings.scoringEnabled && state.phase !== "IN_GAME" ? state.lastGameScores : null,
    missions: missionPublicSummary(state.missions),
    awards: state.phase === "PARTY_COMPLETE" ? state.awards : null,
    missionRecap: state.phase === "PARTY_COMPLETE" ? missionRecap(state.missions) : [],
    nextGameType: state.playlist.find((p, i) => i > state.index && p.status === "pending")?.gameType ?? null,
  };
}

export function partyPrivateView(state: PartyState, playerId: PlayerId, ctx: EngineContext) {
  return {
    game: state.game && state.phase === "IN_GAME" ? getGameModule(state.game.type).privateView(state.game, playerId, ctx) : null,
    missions: missionPrivateView(state.missions, playerId),
  };
}

export type PartyPublicView = ReturnType<typeof partyPublicView>;
export type PartyPrivateView = ReturnType<typeof partyPrivateView>;

export function estimateMinutes(gameType: GameType, rounds: number): number {
  return Math.max(2, Math.round(GAME_META[gameType].minutesPerRound * rounds + 1));
}
