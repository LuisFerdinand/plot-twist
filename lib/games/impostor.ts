import { GAME_META } from "./meta";
import { z } from "zod";
import { cleanText, everyoneActed, isPlayer, playerIds, seconds, setPhase, waitingOn } from "@/lib/engine/helpers";
import { pick } from "@/lib/engine/rng";
import { fail, ok, type BaseGameState, type Effect, type EngineContext, type GameModule, type PlayerId, type Transition } from "@/lib/engine/types";
import { tally } from "@/lib/engine/voting";

export const impConfigSchema = z.object({
  rounds: z.number().int().min(1).max(10),
  categoryHint: z.boolean().default(true),
});
export type ImpConfig = z.infer<typeof impConfigSchema>;

export interface ImpRound {
  categoryId: string;
  categoryName: string;
  word: string;
  impostorId: PlayerId;
  ready: PlayerId[];
  clues: { playerId: PlayerId; text: string | null }[];
  votes: Record<PlayerId, PlayerId>;
  eliminatedId: PlayerId | null;
  guess: string | null;
  guessCorrect: boolean | null;
  winner: "crew" | "impostor" | null;
}

export interface ImpState extends BaseGameState {
  type: "impostor";
  phase: "ROLE_REVEAL" | "CLUES" | "VOTING" | "IMPOSTOR_GUESS" | "RESULT_REVEAL";
  config: ImpConfig;
  usedWords: string[];
  impostorHistory: PlayerId[];
  current: ImpRound | null;
}

export const impActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  /** text null = "I said my clue out loud" */
  z.object({ type: z.literal("clue"), text: z.string().max(40).nullable() }),
  z.object({ type: z.literal("vote"), targetId: z.string().min(1).max(64) }),
  z.object({ type: z.literal("guess-word"), guess: z.string().max(40).nullable() }),
]);
export type ImpAction = z.infer<typeof impActionSchema>;

const normalise = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, "");

function startRound(state: ImpState, ctx: EngineContext, effects: Effect[] = []): Transition<ImpState> {
  const players = waitingOn(ctx);
  const categories = ctx.content.words();
  const category = pick(ctx.rng, categories);
  const fresh = category.words.filter((w) => !state.usedWords.includes(w));
  const word = pick(ctx.rng, fresh.length ? fresh : category.words);
  // Prefer someone who hasn't been the impostor yet.
  const notYet = players.filter((p) => !state.impostorHistory.includes(p));
  const impostorId = pick(ctx.rng, notYet.length ? notYet : players);
  const current: ImpRound = {
    categoryId: category.id,
    categoryName: category.name,
    word,
    impostorId,
    ready: [],
    clues: [],
    votes: {},
    eliminatedId: null,
    guess: null,
    guessCorrect: null,
    winner: null,
  };
  const next = setPhase(
    { ...state, current, usedWords: [...state.usedWords, word], impostorHistory: [...state.impostorHistory, impostorId] },
    "ROLE_REVEAL",
    ctx,
    seconds(15),
  );
  return {
    state: next,
    effects: [
      ...effects,
      ...playerIds(ctx).map((id): Effect => ({ type: "role", round: next.round, playerId: id, role: id === impostorId ? "impostor" : "crew" })),
      { type: "private", playerIds: playerIds(ctx) },
      { type: "event", name: "PHASE_CHANGED" },
    ],
  };
}

function startClues(state: ImpState, ctx: EngineContext): Transition<ImpState> {
  return { state: setPhase(state, "CLUES", ctx, seconds(ctx.settings.answerSeconds)), effects: [{ type: "event", name: "PHASE_CHANGED" }] };
}

function startVoting(state: ImpState, ctx: EngineContext): Transition<ImpState> {
  return { state: setPhase(state, "VOTING", ctx, seconds(ctx.settings.votingSeconds + 30)), effects: [{ type: "event", name: "VOTING_STARTED" }] };
}

function resolveVote(state: ImpState, ctx: EngineContext): Transition<ImpState> {
  const cur = state.current!;
  const t = tally(cur.votes, new Set(playerIds(ctx)));
  // A tie (or no votes) means nobody is eliminated — the impostor escapes.
  const eliminatedId = t.leaders.length === 1 ? t.leaders[0] : null;
  const next: ImpState = { ...state, current: { ...cur, eliminatedId } };
  const effects: Effect[] = [{ type: "event", name: "VOTING_COMPLETED" }];
  if (eliminatedId === cur.impostorId) {
    return { state: setPhase(next, "IMPOSTOR_GUESS", ctx, seconds(30)), effects: [...effects, { type: "private", playerIds: [cur.impostorId] }] };
  }
  return finishRound(next, ctx, "impostor", effects);
}

function finishRound(state: ImpState, ctx: EngineContext, winner: "crew" | "impostor", effects: Effect[]): Transition<ImpState> {
  const cur = state.current!;
  const out: Effect[] = [...effects];
  const crew = playerIds(ctx).filter((id) => id !== cur.impostorId);
  const winners = winner === "crew" ? crew : [cur.impostorId];
  for (const id of winners) {
    out.push(
      { type: "score", playerId: id, points: ctx.scoring.impostorTeamWin, reason: winner === "crew" ? "Crew caught the impostor" : "Impostor got away", key: `imp:r${state.round}:win:${id}` },
      { type: "stat", playerId: id, stat: winner === "crew" ? "crewWins" : "impostorWins", inc: 1 },
    );
  }
  for (const [voter, target] of Object.entries(cur.votes)) {
    if (target === cur.impostorId && voter !== cur.impostorId) out.push({ type: "stat", playerId: voter, stat: "correctGuesses", inc: 1 });
  }
  out.push(
    { type: "round", round: state.round, summary: { winner, impostorId: cur.impostorId, word: cur.word } },
    { type: "event", name: "RESULT_REVEALED" },
  );
  return { state: setPhase({ ...state, current: { ...cur, winner } }, "RESULT_REVEAL", ctx, seconds(10)), effects: out };
}

function nextRound(state: ImpState, ctx: EngineContext): Transition<ImpState> {
  if (state.round >= state.totalRounds) {
    return { state: { ...setPhase(state, state.phase, ctx, null), complete: true }, effects: [{ type: "event", name: "ROUND_COMPLETED" }] };
  }
  return startRound({ ...state, round: state.round + 1 }, ctx, [{ type: "event", name: "ROUND_COMPLETED" }]);
}

export function impPublicView(state: ImpState, ctx: EngineContext) {
  const cur = state.current;
  const waiting = waitingOn(ctx);
  const revealed = state.phase === "RESULT_REVEAL";
  return {
    type: state.type,
    phase: state.phase,
    round: state.round,
    totalRounds: state.totalRounds,
    deadline: state.deadline,
    ready: cur?.ready.length ?? 0,
    total: waiting.length,
    // Clues are public by design: they are spoken/typed in front of everyone.
    clues: cur?.clues ?? [],
    voted: Object.keys(cur?.votes ?? {}).length,
    eliminatedId: state.phase === "IMPOSTOR_GUESS" || revealed ? cur?.eliminatedId ?? null : null,
    reveal: revealed && cur
      ? { impostorId: cur.impostorId, word: cur.word, category: cur.categoryName, guess: cur.guess, guessCorrect: cur.guessCorrect, winner: cur.winner }
      : null,
  };
}

/** The ONLY place a role or the secret word leaves the engine. */
export function impPrivateView(state: ImpState, playerId: PlayerId) {
  const cur = state.current;
  if (!cur) return { type: state.type, role: null, word: null, category: null, myVote: null, myClue: false, ready: false };
  const isImpostor = cur.impostorId === playerId;
  return {
    type: state.type,
    role: isImpostor ? ("impostor" as const) : ("crew" as const),
    word: isImpostor ? null : cur.word,
    category: isImpostor ? (state.config.categoryHint ? cur.categoryName : null) : cur.categoryName,
    myVote: cur.votes[playerId] ?? null,
    myClue: cur.clues.some((c) => c.playerId === playerId),
    ready: cur.ready.includes(playerId),
  };
}

export type ImpPublicView = ReturnType<typeof impPublicView>;
export type ImpPrivateView = ReturnType<typeof impPrivateView>;

export const impostor: GameModule<ImpState, ImpAction, ImpConfig> = {
  type: "impostor",
  meta: GAME_META["impostor"],
  configSchema: impConfigSchema,
  actionSchema: impActionSchema,
  defaultConfig: (rounds) => impConfigSchema.parse({ rounds }),

  init(ctx, config) {
    const base: ImpState = {
      type: "impostor",
      phase: "ROLE_REVEAL",
      round: 1,
      totalRounds: config.rounds,
      deadline: null,
      phaseStartedAt: ctx.now,
      complete: false,
      config,
      usedWords: [],
      impostorHistory: [],
      current: null,
    };
    if (ctx.players.length < 3) return { state: { ...base, complete: true }, effects: [] };
    return startRound(base, ctx);
  },

  act(state, actorId, action, ctx) {
    if (!isPlayer(ctx, actorId)) return fail("You are not in this game.");
    const cur = state.current;
    if (!cur) return fail("No round in progress.");
    switch (action.type) {
      case "ready": {
        if (state.phase !== "ROLE_REVEAL") return fail("Not now.");
        if (cur.ready.includes(actorId)) return ok(state, []);
        const next: ImpState = { ...state, current: { ...cur, ready: [...cur.ready, actorId] } };
        if (everyoneActed(ctx, next.current!.ready)) {
          const t = startClues(next, ctx);
          return ok(t.state, t.effects);
        }
        return ok(next, [{ type: "event", name: "STATE_CHANGED" }]);
      }
      case "clue": {
        if (state.phase !== "CLUES") return fail("Clue time is over.");
        if (cur.clues.some((c) => c.playerId === actorId)) return fail("You already gave a clue.");
        const text = action.text === null ? null : cleanText(action.text);
        if (text !== null && text.length === 0) return fail("Write a clue or choose 'said it out loud'.");
        if (text && actorId !== cur.impostorId && normalise(text).includes(normalise(cur.word))) {
          return fail("Your clue can't contain the secret word!");
        }
        const next: ImpState = { ...state, current: { ...cur, clues: [...cur.clues, { playerId: actorId, text }] } };
        const effects: Effect[] = [
          ...(text ? [{ type: "submission", id: ctx.newId(), authorId: actorId, kind: "clue", content: text } as Effect] : []),
          { type: "stat", playerId: actorId, stat: "participation", inc: 1 },
          { type: "event", name: "STATE_CHANGED" },
        ];
        if (everyoneActed(ctx, next.current!.clues.map((c) => c.playerId))) {
          const t = startVoting(next, ctx);
          return ok(t.state, [...effects, ...t.effects]);
        }
        return ok(next, effects);
      }
      case "vote": {
        if (state.phase !== "VOTING") return fail("Voting is closed.");
        if (cur.votes[actorId]) return fail("You already voted.");
        if (action.targetId === actorId) return fail("You can't vote for yourself.");
        if (!isPlayer(ctx, action.targetId)) return fail("Vote for a player in the room.");
        const next: ImpState = { ...state, current: { ...cur, votes: { ...cur.votes, [actorId]: action.targetId } } };
        const effects: Effect[] = [
          { type: "vote", round: state.round, ballot: "eliminate", voterId: actorId, target: action.targetId },
          { type: "stat", playerId: actorId, stat: "participation", inc: 1 },
          { type: "private", playerIds: [actorId] },
          { type: "event", name: "STATE_CHANGED" },
        ];
        if (everyoneActed(ctx, Object.keys(next.current!.votes))) {
          const t = resolveVote(next, ctx);
          return ok(t.state, [...effects, ...t.effects]);
        }
        return ok(next, effects);
      }
      case "guess-word": {
        if (state.phase !== "IMPOSTOR_GUESS") return fail("No guessing now.");
        if (actorId !== cur.impostorId) return fail("Only the caught impostor can guess.");
        const guess = action.guess ? cleanText(action.guess) : null;
        const correct = guess !== null && normalise(guess) === normalise(cur.word);
        const next: ImpState = { ...state, current: { ...cur, guess, guessCorrect: guess === null ? null : correct } };
        const t = finishRound(next, ctx, correct ? "impostor" : "crew", []);
        return ok(t.state, t.effects);
      }
    }
  },

  timeout(state, ctx) {
    switch (state.phase) {
      case "ROLE_REVEAL":
        return startClues(state, ctx);
      case "CLUES":
        return startVoting(state, ctx);
      case "VOTING":
        return resolveVote(state, ctx);
      case "IMPOSTOR_GUESS":
        return finishRound(state, ctx, "crew", []);
      case "RESULT_REVEAL":
        return nextRound(state, ctx);
    }
  },
  hostAdvance(state, ctx) {
    return impostor.timeout(state, ctx);
  },
  publicView: impPublicView,
  privateView: impPrivateView,
};
