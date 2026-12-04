import { GAME_META } from "./meta";
import { z } from "zod";
import { cleanText, everyoneActed, isPlayer, seconds, setPhase, waitingOn } from "@/lib/engine/helpers";
import { shuffle } from "@/lib/engine/rng";
import { fail, ok, type BaseGameState, type Effect, type EngineContext, type GameModule, type PlayerId, type Transition } from "@/lib/engine/types";

export const wstConfigSchema = z.object({
  rounds: z.number().int().min(1).max(20),
});
export type WstConfig = z.infer<typeof wstConfigSchema>;

export interface WstFact {
  id: string;
  authorId: PlayerId;
  text: string;
  withdrawn: boolean;
}

export interface WstState extends BaseGameState {
  type: "who-said-that";
  phase: "SUBMISSION" | "GUESSING" | "RESULT_REVEAL";
  config: WstConfig;
  facts: WstFact[];
  /** Fact ids in reveal order (shuffled when submissions close). */
  order: string[];
  guesses: Record<PlayerId, PlayerId>;
  result: { authorId: PlayerId | null; correct: PlayerId[]; withdrawn: boolean; counts: Record<PlayerId, number> } | null;
}

export const wstActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("submit-fact"), text: z.string().min(5).max(240), consent: z.literal(true) }),
  z.object({ type: z.literal("guess"), targetId: z.string().min(1).max(64) }),
  z.object({ type: z.literal("withdraw") }),
]);
export type WstAction = z.infer<typeof wstActionSchema>;

const currentFact = (s: WstState) => s.facts.find((f) => f.id === s.order[s.round - 1]);

function startGuessing(state: WstState, ctx: EngineContext): Transition<WstState> {
  const order = shuffle(ctx.rng, state.facts.map((f) => f.id));
  const totalRounds = Math.min(state.config.rounds, order.length);
  if (totalRounds < 1 || order.length < 2) {
    return {
      state: { ...setPhase({ ...state, order, totalRounds: Math.max(totalRounds, 1) }, "RESULT_REVEAL", ctx, null), complete: true },
      effects: [{ type: "event", name: "GAME_COMPLETED" }],
    };
  }
  return {
    state: setPhase({ ...state, order, totalRounds, round: 1, guesses: {}, result: null }, "GUESSING", ctx, seconds(ctx.settings.votingSeconds)),
    effects: [{ type: "event", name: "VOTING_STARTED" }],
  };
}

function reveal(state: WstState, ctx: EngineContext): Transition<WstState> {
  const fact = currentFact(state);
  const effects: Effect[] = [{ type: "event", name: "RESULT_REVEALED" }];
  if (!fact || fact.withdrawn) {
    return {
      state: setPhase({ ...state, result: { authorId: null, correct: [], withdrawn: true, counts: {} } }, "RESULT_REVEAL", ctx, seconds(5)),
      effects,
    };
  }
  const counts: Record<PlayerId, number> = {};
  for (const target of Object.values(state.guesses)) counts[target] = (counts[target] ?? 0) + 1;
  // The author cannot earn points by "guessing" themselves.
  const correct = Object.entries(state.guesses)
    .filter(([voter, target]) => target === fact.authorId && voter !== fact.authorId)
    .map(([voter]) => voter);
  for (const id of correct) {
    effects.push(
      { type: "score", playerId: id, points: ctx.scoring.correctGuess, reason: "Correct author guess", key: `wst:${fact.id}:correct:${id}` },
      { type: "stat", playerId: id, stat: "correctGuesses", inc: 1 },
    );
  }
  effects.push({ type: "round", round: state.round, summary: { authorId: fact.authorId, correct: correct.length } });
  return {
    state: setPhase({ ...state, result: { authorId: fact.authorId, correct, withdrawn: false, counts } }, "RESULT_REVEAL", ctx, seconds(8)),
    effects,
  };
}

function nextRound(state: WstState, ctx: EngineContext): Transition<WstState> {
  if (state.round >= state.totalRounds) {
    return { state: { ...setPhase(state, state.phase, ctx, null), complete: true }, effects: [{ type: "event", name: "ROUND_COMPLETED" }] };
  }
  return {
    state: setPhase({ ...state, round: state.round + 1, guesses: {}, result: null }, "GUESSING", ctx, seconds(ctx.settings.votingSeconds)),
    effects: [{ type: "event", name: "ROUND_COMPLETED" }, { type: "event", name: "VOTING_STARTED" }],
  };
}

export function wstPublicView(state: WstState, ctx: EngineContext) {
  const waiting = waitingOn(ctx);
  const fact = state.phase === "SUBMISSION" ? undefined : currentFact(state);
  return {
    type: state.type,
    phase: state.phase,
    round: state.round,
    totalRounds: state.totalRounds,
    deadline: state.deadline,
    submitted: state.phase === "SUBMISSION" ? { done: waiting.filter((id) => state.facts.some((f) => f.authorId === id)).length, total: waiting.length } : null,
    fact: fact && !fact.withdrawn ? fact.text : null,
    withdrawn: fact?.withdrawn ?? false,
    guessed: Object.keys(state.guesses).length,
    total: waiting.length,
    result: state.phase === "RESULT_REVEAL" ? state.result : null,
  };
}

export function wstPrivateView(state: WstState, playerId: PlayerId) {
  const mine = state.facts.find((f) => f.authorId === playerId);
  const fact = currentFact(state);
  return {
    type: state.type,
    myFact: mine?.text ?? null,
    myGuess: state.guesses[playerId] ?? null,
    isMyFact: state.phase === "GUESSING" && fact?.authorId === playerId && !fact.withdrawn,
  };
}

export type WstPublicView = ReturnType<typeof wstPublicView>;
export type WstPrivateView = ReturnType<typeof wstPrivateView>;

export const whoSaidThat: GameModule<WstState, WstAction, WstConfig> = {
  type: "who-said-that",
  meta: GAME_META["who-said-that"],
  configSchema: wstConfigSchema,
  actionSchema: wstActionSchema,
  defaultConfig: (rounds) => wstConfigSchema.parse({ rounds }),

  init(ctx, config) {
    const state: WstState = {
      type: "who-said-that",
      phase: "SUBMISSION",
      round: 1,
      totalRounds: config.rounds,
      deadline: null,
      phaseStartedAt: ctx.now,
      complete: false,
      config,
      facts: [],
      order: [],
      guesses: {},
      result: null,
    };
    return { state: setPhase(state, "SUBMISSION", ctx, seconds(Math.max(60, ctx.settings.answerSeconds * 1.5))), effects: [{ type: "event", name: "PHASE_CHANGED" }] };
  },

  act(state, actorId, action, ctx) {
    if (!isPlayer(ctx, actorId)) return fail("You are not in this game.");
    switch (action.type) {
      case "submit-fact": {
        if (state.phase !== "SUBMISSION") return fail("Submissions are closed.");
        if (state.facts.some((f) => f.authorId === actorId)) return fail("You already submitted.");
        const text = cleanText(action.text);
        if (text.length < 5) return fail("Tell us a little more.");
        const fact: WstFact = { id: ctx.newId(), authorId: actorId, text, withdrawn: false };
        const next: WstState = { ...state, facts: [...state.facts, fact] };
        const effects: Effect[] = [
          { type: "submission", id: fact.id, authorId: actorId, kind: "fact", content: text },
          { type: "stat", playerId: actorId, stat: "contributions", inc: 1 },
          { type: "private", playerIds: [actorId] },
          { type: "event", name: "SUBMISSION_PROGRESS" },
        ];
        if (everyoneActed(ctx, next.facts.map((f) => f.authorId))) {
          const t = startGuessing(next, ctx);
          return ok(t.state, [...effects, ...t.effects]);
        }
        return ok(next, effects);
      }
      case "guess": {
        if (state.phase !== "GUESSING") return fail("Guessing is closed.");
        if (state.guesses[actorId]) return fail("You already guessed.");
        if (!isPlayer(ctx, action.targetId)) return fail("Pick a player in the room.");
        const next: WstState = { ...state, guesses: { ...state.guesses, [actorId]: action.targetId } };
        const effects: Effect[] = [
          { type: "vote", round: state.round, ballot: "guess", voterId: actorId, target: action.targetId },
          { type: "stat", playerId: actorId, stat: "participation", inc: 1 },
          { type: "private", playerIds: [actorId] },
          { type: "event", name: "STATE_CHANGED" },
        ];
        if (everyoneActed(ctx, Object.keys(next.guesses))) {
          const t = reveal(next, ctx);
          return ok(t.state, [...effects, ...t.effects]);
        }
        return ok(next, effects);
      }
      case "withdraw": {
        const fact = currentFact(state);
        if (state.phase !== "GUESSING" || !fact) return fail("Nothing to withdraw right now.");
        if (fact.authorId !== actorId) return fail("Only the author can withdraw.");
        const next: WstState = { ...state, facts: state.facts.map((f) => (f.id === fact.id ? { ...f, withdrawn: true } : f)) };
        const t = reveal(next, ctx);
        return ok(t.state, t.effects);
      }
    }
  },

  timeout(state, ctx) {
    if (state.phase === "SUBMISSION") return startGuessing(state, ctx);
    if (state.phase === "GUESSING") return reveal(state, ctx);
    return nextRound(state, ctx);
  },
  hostAdvance(state, ctx) {
    return whoSaidThat.timeout(state, ctx);
  },
  publicView: wstPublicView,
  privateView: wstPrivateView,
};
