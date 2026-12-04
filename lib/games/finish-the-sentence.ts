import { GAME_META } from "./meta";
import { z } from "zod";
import { cleanText, eligibleIntensities, everyoneActed, excludedBy, isPlayer, playerIds, seconds, setPhase, waitingOn } from "@/lib/engine/helpers";
import { sample, shuffle } from "@/lib/engine/rng";
import { fail, ok, type BaseGameState, type Effect, type EngineContext, type GameModule, type PlayerId, type Transition } from "@/lib/engine/types";
import { tally } from "@/lib/engine/voting";

export const ftsConfigSchema = z.object({
  rounds: z.number().int().min(1).max(20),
  revealAuthors: z.boolean().default(false),
});
export type FtsConfig = z.infer<typeof ftsConfigSchema>;

export interface FtsAnswer {
  id: string;
  authorId: PlayerId;
  text: string;
}

type ScoreEffect = Extract<Effect, { type: "score" }>;

export interface FtsState extends BaseGameState {
  type: "finish-the-sentence";
  phase: "ANSWERING" | "VOTING" | "RESULT_REVEAL";
  config: FtsConfig;
  prompts: string[];
  answers: FtsAnswer[];
  /** Answer ids in display order (shuffled). */
  ballotOrder: string[];
  votes: Record<PlayerId, string>;
  result: { tallies: { answerId: string; text: string; votes: number; authorId: PlayerId | null }[]; winners: string[] } | null;
  /**
   * When authors stay anonymous, points are held back until the game ends so
   * per-round leaderboard changes cannot reveal who wrote which answer.
   */
  deferredScores: ScoreEffect[];
}

export const ftsActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("answer"), text: z.string().min(1).max(140) }),
  z.object({ type: z.literal("vote"), answerId: z.string().min(1).max(64) }),
]);
export type FtsAction = z.infer<typeof ftsActionSchema>;

function startVoting(state: FtsState, ctx: EngineContext): Transition<FtsState> {
  const ballotOrder = shuffle(ctx.rng, state.answers.map((a) => a.id));
  if (ballotOrder.length < 2) return reveal({ ...state, ballotOrder }, ctx);
  return {
    state: setPhase({ ...state, ballotOrder }, "VOTING", ctx, seconds(ctx.settings.votingSeconds)),
    effects: [{ type: "event", name: "VOTING_STARTED" }],
  };
}

function reveal(state: FtsState, ctx: EngineContext): Transition<FtsState> {
  const ids = new Set(state.answers.map((a) => a.id));
  const t = tally(state.votes, ids);
  const tallies = state.ballotOrder
    .map((id) => state.answers.find((a) => a.id === id)!)
    .filter(Boolean)
    .map((a) => ({ answerId: a.id, text: a.text, votes: t.counts[a.id] ?? 0, authorId: state.config.revealAuthors ? a.authorId : null }))
    .sort((a, b) => b.votes - a.votes);
  const winners = t.leaders;

  const scores: ScoreEffect[] = [];
  const effects: Effect[] = [];
  for (const a of state.answers) {
    const votes = t.counts[a.id] ?? 0;
    if (votes > 0) {
      scores.push({ type: "score", playerId: a.authorId, points: votes * ctx.scoring.creativeVote, reason: "Votes for your answer", key: `fts:${a.id}:votes` });
      effects.push({ type: "stat", playerId: a.authorId, stat: "creativeVotes", inc: votes });
    }
    if (winners.includes(a.id)) {
      scores.push({ type: "score", playerId: a.authorId, points: ctx.scoring.creativeWin, reason: "Winning answer", key: `fts:${a.id}:win` });
      effects.push({ type: "stat", playerId: a.authorId, stat: "creativeWins", inc: 1 });
    }
  }
  const deferred = !state.config.revealAuthors;
  const next = setPhase(
    {
      ...state,
      result: { tallies, winners },
      deferredScores: deferred ? [...state.deferredScores, ...scores] : state.deferredScores,
    },
    "RESULT_REVEAL",
    ctx,
    seconds(Math.min(20, 6 + tallies.length)),
  );
  return {
    state: next,
    effects: [
      ...(deferred ? [] : scores),
      ...effects,
      { type: "round", round: state.round, summary: { prompt: state.prompts[state.round - 1], answers: tallies.length } },
      { type: "event", name: "VOTING_COMPLETED" },
      { type: "event", name: "RESULT_REVEALED" },
    ],
  };
}

function nextRound(state: FtsState, ctx: EngineContext): Transition<FtsState> {
  if (state.round >= state.totalRounds) {
    return {
      state: { ...setPhase({ ...state, deferredScores: [] }, state.phase, ctx, null), complete: true },
      effects: [...state.deferredScores, { type: "event", name: "ROUND_COMPLETED" }],
    };
  }
  return {
    state: setPhase({ ...state, round: state.round + 1, answers: [], ballotOrder: [], votes: {}, result: null }, "ANSWERING", ctx, seconds(ctx.settings.answerSeconds)),
    effects: [{ type: "event", name: "ROUND_COMPLETED" }, { type: "event", name: "PHASE_CHANGED" }],
  };
}

export function ftsPublicView(state: FtsState, ctx: EngineContext) {
  const waiting = waitingOn(ctx);
  return {
    type: state.type,
    phase: state.phase,
    round: state.round,
    totalRounds: state.totalRounds,
    deadline: state.deadline,
    prompt: state.prompts[state.round - 1] ?? "",
    revealAuthors: state.config.revealAuthors,
    answered: state.answers.length,
    voted: Object.keys(state.votes).length,
    total: waiting.length,
    // Ballot entries carry only an opaque id and text — never the author.
    ballot:
      state.phase === "VOTING"
        ? state.ballotOrder.map((id) => ({ id, text: state.answers.find((a) => a.id === id)?.text ?? "" }))
        : [],
    result: state.phase === "RESULT_REVEAL" ? state.result : null,
  };
}

export function ftsPrivateView(state: FtsState, playerId: PlayerId) {
  const mine = state.answers.find((a) => a.authorId === playerId);
  return { type: state.type, myAnswer: mine?.text ?? null, myAnswerId: mine?.id ?? null, myVote: state.votes[playerId] ?? null };
}

export type FtsPublicView = ReturnType<typeof ftsPublicView>;
export type FtsPrivateView = ReturnType<typeof ftsPrivateView>;

export const finishTheSentence: GameModule<FtsState, FtsAction, FtsConfig> = {
  type: "finish-the-sentence",
  meta: GAME_META["finish-the-sentence"],
  configSchema: ftsConfigSchema,
  actionSchema: ftsActionSchema,
  defaultConfig: (rounds) => ftsConfigSchema.parse({ rounds }),

  init(ctx, config) {
    const excluded = excludedBy(ctx, playerIds(ctx));
    const pool = ctx.content.items("sentence", eligibleIntensities(ctx)).filter((i) => !excluded.has(i.category));
    const prompts = sample(ctx.rng, pool, config.rounds).map((p) => p.text);
    const state: FtsState = {
      type: "finish-the-sentence",
      phase: "ANSWERING",
      round: 1,
      totalRounds: Math.max(1, Math.min(config.rounds, prompts.length)),
      deadline: null,
      phaseStartedAt: ctx.now,
      complete: prompts.length === 0,
      config,
      prompts,
      answers: [],
      ballotOrder: [],
      votes: {},
      result: null,
      deferredScores: [],
    };
    return { state: setPhase(state, "ANSWERING", ctx, seconds(ctx.settings.answerSeconds)), effects: [{ type: "event", name: "PHASE_CHANGED" }] };
  },

  act(state, actorId, action, ctx) {
    if (!isPlayer(ctx, actorId)) return fail("You are not in this game.");
    if (action.type === "answer") {
      if (state.phase !== "ANSWERING") return fail("Answers are closed.");
      if (state.answers.some((a) => a.authorId === actorId)) return fail("You already answered.");
      const text = cleanText(action.text);
      if (!text) return fail("Write an answer first.");
      const answer: FtsAnswer = { id: ctx.newId(), authorId: actorId, text };
      const next: FtsState = { ...state, answers: [...state.answers, answer] };
      const effects: Effect[] = [
        { type: "submission", id: answer.id, authorId: actorId, kind: "answer", content: text },
        { type: "stat", playerId: actorId, stat: "contributions", inc: 1 },
        { type: "private", playerIds: [actorId] },
        { type: "event", name: "SUBMISSION_PROGRESS" },
      ];
      if (everyoneActed(ctx, next.answers.map((a) => a.authorId))) {
        const t = startVoting(next, ctx);
        return ok(t.state, [...effects, ...t.effects]);
      }
      return ok(next, effects);
    }
    if (state.phase !== "VOTING") return fail("Voting is closed.");
    if (state.votes[actorId]) return fail("You already voted.");
    const answer = state.answers.find((a) => a.id === action.answerId);
    if (!answer) return fail("That answer doesn't exist.");
    if (answer.authorId === actorId) return fail("You can't vote for your own answer.");
    const next: FtsState = { ...state, votes: { ...state.votes, [actorId]: answer.id } };
    const effects: Effect[] = [
      { type: "vote", round: state.round, ballot: "vote", voterId: actorId, target: answer.id },
      { type: "stat", playerId: actorId, stat: "participation", inc: 1 },
      { type: "private", playerIds: [actorId] },
      { type: "event", name: "STATE_CHANGED" },
    ];
    // Players who answered can vote for every answer but their own.
    const canVote = waitingOn(ctx).filter((id) => state.answers.some((a) => a.authorId !== id));
    if (everyoneActed({ ...ctx, players: ctx.players.filter((p) => canVote.includes(p.id)) }, Object.keys(next.votes))) {
      const t = reveal(next, ctx);
      return ok(t.state, [...effects, ...t.effects]);
    }
    return ok(next, effects);
  },

  timeout(state, ctx) {
    if (state.phase === "ANSWERING") return startVoting(state, ctx);
    if (state.phase === "VOTING") return reveal(state, ctx);
    return nextRound(state, ctx);
  },
  hostAdvance(state, ctx) {
    return finishTheSentence.timeout(state, ctx);
  },
  publicView: ftsPublicView,
  privateView: ftsPrivateView,
};
