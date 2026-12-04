import { GAME_META } from "./meta";
import { z } from "zod";
import { eligibleIntensities, everyoneActed, excludedBy, isPlayer, playerIds, seconds, setPhase, waitingOn } from "@/lib/engine/helpers";
import { sample } from "@/lib/engine/rng";
import { fail, ok, type BaseGameState, type Effect, type EngineContext, type GameModule, type PlayerId, type Transition } from "@/lib/engine/types";
import { tally } from "@/lib/engine/voting";

export const mltConfigSchema = z.object({
  rounds: z.number().int().min(1).max(25),
  allowSelfVote: z.boolean().default(true),
});
export type MltConfig = z.infer<typeof mltConfigSchema>;

export interface MltState extends BaseGameState {
  type: "most-likely-to";
  phase: "VOTING" | "RESULT_REVEAL";
  config: MltConfig;
  prompts: string[];
  votes: Record<PlayerId, PlayerId>;
  result: { counts: Record<PlayerId, number>; winners: PlayerId[]; totalVotes: number } | null;
}

export const mltActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("vote"), targetId: z.string().min(1).max(64) }),
]);
export type MltAction = z.infer<typeof mltActionSchema>;

function revealResults(state: MltState, ctx: EngineContext): Transition<MltState> {
  const t = tally(state.votes, new Set(playerIds(ctx)));
  const next = setPhase(
    { ...state, result: { counts: t.counts, winners: t.leaders, totalVotes: t.total } },
    "RESULT_REVEAL",
    ctx,
    seconds(9),
  );
  return {
    state: next,
    effects: [
      { type: "round", round: state.round, summary: { prompt: state.prompts[state.round - 1], winners: t.leaders } },
      { type: "event", name: "VOTING_COMPLETED" },
      { type: "event", name: "RESULT_REVEALED" },
    ],
  };
}

function nextRound(state: MltState, ctx: EngineContext): Transition<MltState> {
  if (state.round >= state.totalRounds) {
    return { state: { ...setPhase(state, state.phase, ctx, null), complete: true }, effects: [{ type: "event", name: "ROUND_COMPLETED" }] };
  }
  return {
    state: setPhase({ ...state, round: state.round + 1, votes: {}, result: null }, "VOTING", ctx, seconds(ctx.settings.votingSeconds)),
    effects: [{ type: "event", name: "ROUND_COMPLETED" }, { type: "event", name: "VOTING_STARTED" }],
  };
}

export function mltPublicView(state: MltState, ctx: EngineContext) {
  const waiting = waitingOn(ctx);
  return {
    type: state.type,
    phase: state.phase,
    round: state.round,
    totalRounds: state.totalRounds,
    deadline: state.deadline,
    prompt: state.prompts[state.round - 1] ?? "",
    allowSelfVote: state.config.allowSelfVote,
    // Only an aggregate count of ballots during voting — never per-candidate counts.
    voted: Object.keys(state.votes).length,
    total: waiting.length,
    result: state.phase === "RESULT_REVEAL" ? state.result : null,
  };
}

export function mltPrivateView(state: MltState, playerId: PlayerId) {
  return { type: state.type, myVote: state.votes[playerId] ?? null };
}

export type MltPublicView = ReturnType<typeof mltPublicView>;
export type MltPrivateView = ReturnType<typeof mltPrivateView>;

export const mostLikelyTo: GameModule<MltState, MltAction, MltConfig> = {
  type: "most-likely-to",
  meta: GAME_META["most-likely-to"],
  configSchema: mltConfigSchema,
  actionSchema: mltActionSchema,
  defaultConfig: (rounds) => mltConfigSchema.parse({ rounds }),

  init(ctx, config) {
    const excluded = excludedBy(ctx, playerIds(ctx));
    const pool = ctx.content.items("statement", eligibleIntensities(ctx)).filter((i) => !excluded.has(i.category));
    const prompts = sample(ctx.rng, pool, config.rounds).map((p) => p.text);
    const totalRounds = Math.max(1, Math.min(config.rounds, prompts.length));
    const state: MltState = {
      type: "most-likely-to",
      phase: "VOTING",
      round: 1,
      totalRounds,
      deadline: null,
      phaseStartedAt: ctx.now,
      complete: prompts.length === 0,
      config,
      prompts,
      votes: {},
      result: null,
    };
    return { state: setPhase(state, "VOTING", ctx, seconds(ctx.settings.votingSeconds)), effects: [{ type: "event", name: "VOTING_STARTED" }] };
  },

  act(state, actorId, action, ctx) {
    if (!isPlayer(ctx, actorId)) return fail("You are not in this game.");
    if (state.phase !== "VOTING") return fail("Voting is closed.");
    if (state.votes[actorId]) return fail("You already voted.");
    if (!isPlayer(ctx, action.targetId)) return fail("Vote for a player in the room.");
    if (!state.config.allowSelfVote && action.targetId === actorId) return fail("Self-votes are off for this party.");
    const next: MltState = { ...state, votes: { ...state.votes, [actorId]: action.targetId } };
    const effects: Effect[] = [
      { type: "vote", round: state.round, ballot: "vote", voterId: actorId, target: action.targetId },
      { type: "stat", playerId: actorId, stat: "participation", inc: 1 },
      { type: "private", playerIds: [actorId] },
      { type: "event", name: "STATE_CHANGED" },
    ];
    if (everyoneActed(ctx, Object.keys(next.votes))) {
      const t = revealResults(next, ctx);
      return ok(t.state, [...effects, ...t.effects]);
    }
    return ok(next, effects);
  },

  timeout(state, ctx) {
    return state.phase === "VOTING" ? revealResults(state, ctx) : nextRound(state, ctx);
  },
  hostAdvance(state, ctx) {
    return mostLikelyTo.timeout(state, ctx);
  },
  publicView: mltPublicView,
  privateView: mltPrivateView,
};
