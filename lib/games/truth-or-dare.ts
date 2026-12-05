import { GAME_META } from "./meta";
import { z } from "zod";
import {
  cleanText,
  eligibleIntensities,
  everyoneActed,
  excludedBy,
  isPlayer,
  playerIds,
  seconds,
  setPhase,
  waitingOn,
} from "@/lib/engine/helpers";
import { pick, shuffle, type Rng } from "@/lib/engine/rng";
import { emptyHistory, selectPlayers, type SelectionHistory } from "@/lib/engine/selection";
import { CONTENT_CATEGORIES, INTENSITIES, type Intensity } from "@/lib/engine/settings";
import {
  fail,
  ok,
  type BaseGameState,
  type Effect,
  type EngineContext,
  type GameModule,
  type PlayerId,
  type Transition,
} from "@/lib/engine/types";
import { tally, resolveWinner } from "@/lib/engine/voting";

export const TOD_VARIATIONS = ["classic", "double", "everyone", "karma", "pick", "jury"] as const;
export type TodVariation = (typeof TOD_VARIATIONS)[number];
export type CardKind = "truth" | "dare";

export { TOD_VARIATION_META } from "./meta";

export interface TodCard {
  id: string;
  kind: CardKind;
  text: string;
  category: string;
  intensity: Intensity;
  /** Null for system cards. Never leaves the server. */
  authorId: PlayerId | null;
  used: boolean;
}

export interface TodRound {
  variation: TodVariation;
  targets: PlayerId[];
  wheel: { startAt: number; durationMs: number; targetIds: PlayerId[] } | null;
  kind: CardKind | null;
  cardId: string | null;
  availableKinds: CardKind[];
  offered: string[];
  juryVotes: Record<PlayerId, PlayerId>;
  answers: Record<PlayerId, string>;
  revealedAnswers: string[];
  finished: PlayerId[];
  skipped: PlayerId[];
}

export const todConfigSchema = z.object({
  rounds: z.number().int().min(1).max(30),
  truthsPerPlayer: z.number().int().min(0).max(5).default(2),
  daresPerPlayer: z.number().int().min(0).max(5).default(1),
  selection: z.enum(["balanced", "random", "rotation"]).default("balanced"),
  variations: z.array(z.enum(TOD_VARIATIONS)).min(1).default([...TOD_VARIATIONS]),
});
export type TodConfig = z.infer<typeof todConfigSchema>;

export interface TodState extends BaseGameState {
  type: "truth-or-dare";
  phase: "SUBMISSION" | "SELECTION" | "CHOICE" | "PICK" | "JURY" | "ANSWERING" | "ACTIVE_ROUND" | "RESULT_REVEAL";
  config: TodConfig;
  pool: TodCard[];
  submitted: Record<PlayerId, { truth: number; dare: number }>;
  history: SelectionHistory;
  current: TodRound | null;
  /** Players who have used their one safety skip this game. Optional for games saved before the limit existed. */
  skipsUsed?: PlayerId[];
}

/** Each player gets one safety skip per game. */
export const TOD_SKIPS_PER_GAME = 1;

function skipsLeft(state: TodState, id: PlayerId): number {
  const used = (state.skipsUsed ?? []).filter((p) => p === id).length;
  return Math.max(0, TOD_SKIPS_PER_GAME - used);
}

const idSchema = z.string().min(1).max(64);
export const todActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("submit-card"),
    kind: z.enum(["truth", "dare"]),
    text: z.string().min(3).max(200),
    category: z.enum(CONTENT_CATEGORIES).default("random"),
    intensity: z.enum(INTENSITIES).optional(),
  }),
  z.object({ type: z.literal("choose"), kind: z.enum(["truth", "dare"]) }),
  z.object({ type: z.literal("pick-card"), index: z.number().int().min(0).max(2) }),
  z.object({ type: z.literal("jury-vote"), targetId: idSchema }),
  z.object({ type: z.literal("answer"), text: z.string().min(1).max(280) }),
  z.object({ type: z.literal("finish") }),
  z.object({ type: z.literal("skip") }),
]);
export type TodAction = z.infer<typeof todActionSchema>;

/** Wheel spin length (wind-up, spin and slow creep). The client animates it; the server picked the result already. */
const WHEEL_MS = 7000;
/** Time on the landed wheel before the round moves on (landing celebration). */
const WHEEL_HOLD_MS = 2200;

function emptyRound(variation: TodVariation): TodRound {
  return {
    variation,
    targets: [],
    wheel: null,
    kind: null,
    cardId: null,
    availableKinds: [],
    offered: [],
    juryVotes: {},
    answers: {},
    revealedAnswers: [],
    finished: [],
    skipped: [],
  };
}

/* ----------------------------- card helpers ----------------------------- */

export function eligibleCards(
  state: TodState,
  ctx: EngineContext,
  opts: { kind?: CardKind; targets: readonly PlayerId[]; authorId?: PlayerId },
): TodCard[] {
  const intensities = eligibleIntensities(ctx);
  const excluded = excludedBy(ctx, opts.targets);
  return state.pool.filter(
    (c) =>
      !c.used &&
      (!opts.kind || c.kind === opts.kind) &&
      intensities.includes(c.intensity) &&
      !excluded.has(c.category) &&
      (opts.authorId === undefined || c.authorId === opts.authorId),
  );
}

/** Player-written cards are preferred over system cards. */
function chooseCard(cards: TodCard[], rng: Rng): TodCard | null {
  if (cards.length === 0) return null;
  const player = cards.filter((c) => c.authorId !== null);
  return pick(rng, player.length > 0 ? player : cards);
}

function markUsed(state: TodState, cardId: string): TodState {
  return { ...state, pool: state.pool.map((c) => (c.id === cardId ? { ...c, used: true } : c)) };
}

function recycleSystemCards(state: TodState): TodState {
  return { ...state, pool: state.pool.map((c) => (c.authorId === null ? { ...c, used: false } : c)) };
}

function drawCard(
  state: TodState,
  ctx: EngineContext,
  opts: { kind?: CardKind; targets: readonly PlayerId[]; authorId?: PlayerId },
): { state: TodState; card: TodCard | null } {
  let card = chooseCard(eligibleCards(state, ctx, opts), ctx.rng);
  let next = state;
  if (!card && opts.authorId === undefined) {
    next = recycleSystemCards(state);
    card = chooseCard(eligibleCards(next, ctx, opts), ctx.rng);
  }
  if (!card) return { state: next, card: null };
  return { state: markUsed(next, card.id), card };
}

function kindsAvailable(state: TodState, ctx: EngineContext, targets: readonly PlayerId[]): CardKind[] {
  const recycled = recycleSystemCards(state);
  return (["truth", "dare"] as const).filter((k) => eligibleCards(recycled, ctx, { kind: k, targets }).length > 0);
}

/* ------------------------------ lifecycle ------------------------------- */

function required(state: TodState) {
  return { truth: state.config.truthsPerPlayer, dare: state.config.daresPerPlayer };
}

function doneSubmitting(state: TodState, id: PlayerId): boolean {
  const s = state.submitted[id] ?? { truth: 0, dare: 0 };
  const r = required(state);
  return s.truth >= r.truth && s.dare >= r.dare;
}

function finishSubmission(state: TodState, ctx: EngineContext): Transition<TodState> {
  const intensities = eligibleIntensities(ctx);
  const system: TodCard[] = [
    ...ctx.content.items("truth", intensities).map((i) => ({ ...i, kind: "truth" as const })),
    ...ctx.content.items("dare", intensities).map((i) => ({ ...i, kind: "dare" as const })),
  ].map((i) => ({
    id: i.id,
    kind: i.kind,
    text: i.text,
    category: i.category,
    intensity: i.intensity,
    authorId: null,
    used: false,
  }));
  // Shuffle so the pool order reveals nothing about submission order.
  const pool = shuffle(ctx.rng, [...state.pool, ...system]);
  return startRound({ ...state, pool }, ctx, [{ type: "event", name: "PHASE_CHANGED" }]);
}

function feasibleVariations(state: TodState, ctx: EngineContext): TodVariation[] {
  const players = waitingOn(ctx);
  const enabled = state.config.variations;
  return enabled.filter((v) => {
    switch (v) {
      case "classic":
      case "pick":
        return players.length >= 1;
      case "double":
        return players.length >= 2;
      case "everyone":
        return players.length >= 2 && kindsAvailable(state, ctx, players).includes("truth");
      case "jury":
        return players.length >= 3;
      case "karma":
        return players.some((p) => eligibleCards(state, ctx, { targets: [p], authorId: p }).length > 0);
    }
  });
}

function chooseVariation(state: TodState, ctx: EngineContext): TodVariation {
  const feasible = feasibleVariations(state, ctx);
  if (feasible.length === 0) return "classic";
  if (state.round === 1 && feasible.includes("classic")) return "classic";
  // Classic is weighted higher so special rounds stay special.
  const weighted = feasible.flatMap((v) => (v === "classic" ? [v, v, v] : [v]));
  return pick(ctx.rng, weighted);
}

function startRound(state: TodState, ctx: EngineContext, effects: Effect[] = []): Transition<TodState> {
  const variation = chooseVariation(state, ctx);
  const players = waitingOn(ctx);
  let next: TodState = { ...state, current: emptyRound(variation) };

  if (variation === "everyone" || variation === "jury") {
    const kind: CardKind = variation === "everyone" ? "truth" : pick(ctx.rng, ["truth", "dare"] as const);
    const drawn = drawCard(next, ctx, { kind, targets: players });
    if (!drawn.card) return startClassicFallback(next, ctx, effects);
    next = { ...drawn.state, current: { ...next.current!, kind, cardId: drawn.card.id } };
    if (variation === "everyone") {
      next = setPhase(next, "ANSWERING", ctx, seconds(ctx.settings.answerSeconds));
      return { state: next, effects: [...effects, { type: "event", name: "QUESTION_REVEALED" }] };
    }
    next = setPhase(next, "JURY", ctx, seconds(ctx.settings.votingSeconds));
    return { state: next, effects: [...effects, { type: "event", name: "VOTING_STARTED" }] };
  }

  const count = variation === "double" ? 2 : 1;
  let candidates = players;
  if (variation === "karma") {
    candidates = players.filter((p) => eligibleCards(state, ctx, { targets: [p], authorId: p }).length > 0);
  }
  const { selected, history } = selectPlayers(state.config.selection, candidates, state.history, count, ctx.rng);
  if (selected.length === 0) return completeGame(next, ctx, effects);
  const startAt = ctx.now + 400;
  next = {
    ...next,
    history,
    current: { ...next.current!, targets: selected, wheel: { startAt, durationMs: WHEEL_MS, targetIds: selected } },
  };
  next = setPhase(next, "SELECTION", ctx, 400 + WHEEL_MS + WHEEL_HOLD_MS);
  return {
    state: next,
    effects: [
      ...effects,
      ...selected.map((id): Effect => ({ type: "participant", round: next.round, playerId: id, role: "selected" })),
      { type: "event", name: "WHEEL_STARTED", data: { startAt, durationMs: WHEEL_MS } },
    ],
  };
}

function startClassicFallback(state: TodState, ctx: EngineContext, effects: Effect[]): Transition<TodState> {
  if (!state.config.variations.includes("classic")) return completeGame(state, ctx, effects);
  return startRound({ ...state, config: { ...state.config, variations: ["classic"] } }, ctx, effects);
}

function afterSelection(state: TodState, ctx: EngineContext): Transition<TodState> {
  const cur = state.current!;
  const effects: Effect[] = [{ type: "event", name: "PLAYER_SELECTED" }];
  if (cur.variation === "double") {
    const kinds = kindsAvailable(state, ctx, cur.targets);
    if (kinds.length === 0) return endRound(state, ctx, effects);
    return reveal(state, ctx, pick(ctx.rng, kinds), effects);
  }
  if (cur.variation === "pick") {
    const options = shuffle(ctx.rng, eligibleCards(recycleSystemCards(state), ctx, { targets: cur.targets }));
    const players = options.filter((c) => c.authorId !== null);
    const ordered = [...players, ...options.filter((c) => c.authorId === null)].slice(0, 3);
    if (ordered.length === 0) return endRound(state, ctx, effects);
    const next = setPhase(
      { ...recycleSystemCards(state), current: { ...cur, offered: shuffle(ctx.rng, ordered.map((c) => c.id)) } },
      "PICK",
      ctx,
      seconds(Math.max(15, Math.round(ctx.settings.answerSeconds / 2))),
    );
    return { state: next, effects };
  }
  const availableKinds = kindsAvailable(state, ctx, cur.targets);
  if (availableKinds.length === 0) return endRound(state, ctx, effects);
  const next = setPhase(
    { ...state, current: { ...cur, availableKinds } },
    "CHOICE",
    ctx,
    seconds(Math.max(15, Math.round(ctx.settings.answerSeconds / 2))),
  );
  return { state: next, effects };
}

function reveal(state: TodState, ctx: EngineContext, kind: CardKind, effects: Effect[]): Transition<TodState> {
  const cur = state.current!;
  let drawn: { state: TodState; card: TodCard | null } = { state, card: null };
  if (cur.variation === "karma") {
    // Use a card this player wrote, presented exactly like a classic round.
    drawn = drawCard(state, ctx, { kind, targets: cur.targets, authorId: cur.targets[0] });
  }
  if (!drawn.card) drawn = drawCard(state, ctx, { kind, targets: cur.targets });
  if (!drawn.card) return endRound(state, ctx, effects);
  const next = setPhase(
    { ...drawn.state, current: { ...cur, kind, cardId: drawn.card.id } },
    "ACTIVE_ROUND",
    ctx,
    seconds(ctx.settings.answerSeconds),
  );
  return { state: next, effects: [...effects, { type: "event", name: "QUESTION_REVEALED" }] };
}

function resolveJury(state: TodState, ctx: EngineContext): Transition<TodState> {
  const cur = state.current!;
  const valid = new Set(playerIds(ctx));
  const winner = resolveWinner(tally(cur.juryVotes, valid), ctx.rng) ?? pick(ctx.rng, waitingOn(ctx));
  const next = setPhase(
    { ...state, current: { ...cur, targets: [winner] } },
    "ACTIVE_ROUND",
    ctx,
    seconds(ctx.settings.answerSeconds),
  );
  return {
    state: next,
    effects: [
      { type: "participant", round: state.round, playerId: winner, role: "jury-pick" },
      { type: "event", name: "VOTING_COMPLETED" },
      { type: "event", name: "PLAYER_SELECTED" },
    ],
  };
}

function revealAnswers(state: TodState, ctx: EngineContext): Transition<TodState> {
  const cur = state.current!;
  const revealedAnswers = shuffle(ctx.rng, Object.values(cur.answers));
  const next = setPhase(
    { ...state, current: { ...cur, revealedAnswers } },
    "RESULT_REVEAL",
    ctx,
    seconds(Math.min(25, 6 + revealedAnswers.length * 2)),
  );
  return { state: next, effects: [{ type: "event", name: "RESULT_REVEALED" }] };
}

function endRound(state: TodState, ctx: EngineContext, effects: Effect[] = []): Transition<TodState> {
  const cur = state.current;
  const summary: Record<string, unknown> = cur
    ? { variation: cur.variation === "karma" ? "classic" : cur.variation, targets: cur.targets, skipped: cur.skipped.length }
    : {};
  const roundEffects: Effect[] = [
    ...effects,
    { type: "round", round: state.round, summary },
    { type: "event", name: "ROUND_COMPLETED" },
  ];
  if (state.round >= state.totalRounds) return completeGame(state, ctx, roundEffects);
  return startRound({ ...state, round: state.round + 1 }, ctx, roundEffects);
}

function completeGame(state: TodState, ctx: EngineContext, effects: Effect[]): Transition<TodState> {
  return { state: { ...setPhase(state, state.phase, ctx, null), complete: true }, effects };
}

/* --------------------------------- views -------------------------------- */

export function todPublicView(state: TodState, ctx: EngineContext) {
  const cur = state.current;
  const card = cur?.cardId ? state.pool.find((c) => c.id === cur.cardId) : undefined;
  const showCard = state.phase === "ACTIVE_ROUND" || state.phase === "ANSWERING" || state.phase === "JURY" || state.phase === "RESULT_REVEAL";
  const waiting = waitingOn(ctx);
  return {
    type: state.type,
    phase: state.phase,
    round: state.round,
    totalRounds: state.totalRounds,
    deadline: state.deadline,
    // Karma rounds are presented exactly like classic rounds.
    variation: cur ? (cur.variation === "karma" ? "classic" : cur.variation) : null,
    submission:
      state.phase === "SUBMISSION"
        ? { done: waiting.filter((id) => doneSubmitting(state, id)).length, total: waiting.length, required: required(state) }
        : null,
    targets: cur?.targets ?? [],
    wheel: cur?.wheel ?? null,
    availableKinds: state.phase === "CHOICE" ? cur?.availableKinds ?? [] : [],
    offered:
      state.phase === "PICK"
        ? (cur?.offered ?? []).map((id) => {
            const c = state.pool.find((p) => p.id === id);
            return c ? { kind: c.kind, intensity: c.intensity, category: c.category } : null;
          })
        : [],
    card: showCard && card ? { kind: card.kind, text: card.text, category: card.category, intensity: card.intensity } : null,
    jury: state.phase === "JURY" ? { voted: Object.keys(cur?.juryVotes ?? {}).length, total: waiting.length } : null,
    answering: state.phase === "ANSWERING" ? { answered: Object.keys(cur?.answers ?? {}).length, total: waiting.length } : null,
    answers: state.phase === "RESULT_REVEAL" ? cur?.revealedAnswers ?? [] : [],
    finished: cur?.finished ?? [],
    skipped: cur?.skipped ?? [],
  };
}

export function todPrivateView(state: TodState, playerId: PlayerId) {
  const cur = state.current;
  const mine = state.pool.filter((c) => c.authorId === playerId).map((c) => ({ kind: c.kind, text: c.text }));
  return {
    type: state.type,
    submitted: state.submitted[playerId] ?? { truth: 0, dare: 0 },
    myCards: state.phase === "SUBMISSION" ? mine : [],
    myJuryVote: cur?.juryVotes[playerId] ?? null,
    myAnswer: cur?.answers[playerId] ?? null,
    isTarget: cur?.targets.includes(playerId) ?? false,
    skipsLeft: skipsLeft(state, playerId),
  };
}

export type TodPublicView = ReturnType<typeof todPublicView>;
export type TodPrivateView = ReturnType<typeof todPrivateView>;

/* -------------------------------- module -------------------------------- */

export const truthOrDare: GameModule<TodState, TodAction, TodConfig> = {
  type: "truth-or-dare",
  meta: GAME_META["truth-or-dare"],
  configSchema: todConfigSchema,
  actionSchema: todActionSchema,
  defaultConfig: (rounds) => todConfigSchema.parse({ rounds }),

  init(ctx, config) {
    const base: TodState = {
      type: "truth-or-dare",
      phase: "SUBMISSION",
      round: 1,
      totalRounds: config.rounds,
      deadline: null,
      phaseStartedAt: ctx.now,
      complete: false,
      config,
      pool: [],
      submitted: {},
      history: emptyHistory(),
      current: null,
      skipsUsed: [],
    };
    if (config.truthsPerPlayer + config.daresPerPlayer === 0) return finishSubmission(base, ctx);
    return {
      state: setPhase(base, "SUBMISSION", ctx, seconds(Math.max(60, ctx.settings.answerSeconds * 2))),
      effects: [{ type: "event", name: "PHASE_CHANGED" }],
    };
  },

  act(state, actorId, action, ctx) {
    if (!isPlayer(ctx, actorId)) return fail("You are not in this game.");
    const cur = state.current;
    switch (action.type) {
      case "submit-card": {
        if (state.phase !== "SUBMISSION") return fail("Submissions are closed.");
        const counts = state.submitted[actorId] ?? { truth: 0, dare: 0 };
        const limit = action.kind === "truth" ? state.config.truthsPerPlayer : state.config.daresPerPlayer;
        if (counts[action.kind] >= limit) return fail(`You've already written your ${action.kind}s.`);
        const text = cleanText(action.text);
        if (text.length < 3) return fail("That card is too short.");
        const intensities = eligibleIntensities(ctx);
        const intensity = action.intensity && intensities.includes(action.intensity) ? action.intensity : ctx.settings.intensity;
        const card: TodCard = {
          id: ctx.newId(),
          kind: action.kind,
          text,
          category: action.category,
          intensity,
          authorId: actorId,
          used: false,
        };
        const submitted = { ...state.submitted, [actorId]: { ...counts, [action.kind]: counts[action.kind] + 1 } };
        const next: TodState = { ...state, pool: [...state.pool, card], submitted };
        const effects: Effect[] = [
          { type: "submission", id: card.id, authorId: actorId, kind: card.kind, content: card.text, category: card.category },
          { type: "stat", playerId: actorId, stat: "contributions", inc: 1 },
          { type: "private", playerIds: [actorId] },
        ];
        const done = waitingOn(ctx).filter((id) => doneSubmitting(next, id));
        if (everyoneActed(ctx, done)) {
          const t = finishSubmission(next, ctx);
          return ok(t.state, [...effects, ...t.effects]);
        }
        // Progress is only signalled when a player finishes, as an aggregate count.
        if (doneSubmitting(next, actorId)) effects.push({ type: "event", name: "SUBMISSION_PROGRESS" });
        return ok(next, effects);
      }
      case "choose": {
        if (state.phase !== "CHOICE" || !cur) return fail("Not choosing right now.");
        if (cur.targets[0] !== actorId) return fail("It's not your turn to choose.");
        if (!cur.availableKinds.includes(action.kind)) return fail(`No ${action.kind} cards available.`);
        const t = reveal(state, ctx, action.kind, []);
        return ok(t.state, t.effects);
      }
      case "pick-card": {
        if (state.phase !== "PICK" || !cur) return fail("Not picking right now.");
        if (cur.targets[0] !== actorId) return fail("It's not your pick.");
        const cardId = cur.offered[action.index];
        const card = state.pool.find((c) => c.id === cardId);
        if (!card) return fail("That card is gone.");
        const next = setPhase(
          { ...markUsed(state, card.id), current: { ...cur, kind: card.kind, cardId: card.id } },
          "ACTIVE_ROUND",
          ctx,
          seconds(ctx.settings.answerSeconds),
        );
        return ok(next, [{ type: "event", name: "QUESTION_REVEALED" }]);
      }
      case "jury-vote": {
        if (state.phase !== "JURY" || !cur) return fail("The jury isn't voting.");
        if (cur.juryVotes[actorId]) return fail("You already voted.");
        if (!isPlayer(ctx, action.targetId)) return fail("Pick a player in the room.");
        const next: TodState = { ...state, current: { ...cur, juryVotes: { ...cur.juryVotes, [actorId]: action.targetId } } };
        const effects: Effect[] = [
          { type: "vote", round: state.round, ballot: "jury", voterId: actorId, target: action.targetId },
          { type: "stat", playerId: actorId, stat: "participation", inc: 1 },
          { type: "private", playerIds: [actorId] },
          { type: "event", name: "STATE_CHANGED" },
        ];
        if (everyoneActed(ctx, Object.keys(next.current!.juryVotes))) {
          const t = resolveJury(next, ctx);
          return ok(t.state, [...effects, ...t.effects]);
        }
        return ok(next, effects);
      }
      case "answer": {
        if (state.phase !== "ANSWERING" || !cur) return fail("Answers are closed.");
        if (cur.answers[actorId]) return fail("You already answered.");
        const text = cleanText(action.text);
        if (!text) return fail("Write an answer first.");
        const id = ctx.newId();
        const next: TodState = { ...state, current: { ...cur, answers: { ...cur.answers, [actorId]: text } } };
        const effects: Effect[] = [
          { type: "submission", id, authorId: actorId, kind: "answer", content: text },
          { type: "stat", playerId: actorId, stat: "participation", inc: 1 },
          { type: "private", playerIds: [actorId] },
        ];
        if (everyoneActed(ctx, Object.keys(next.current!.answers))) {
          const t = revealAnswers(next, ctx);
          return ok(t.state, [...effects, ...t.effects]);
        }
        effects.push({ type: "event", name: "SUBMISSION_PROGRESS" });
        return ok(next, effects);
      }
      case "finish":
      case "skip": {
        if (state.phase !== "ACTIVE_ROUND" || !cur) return fail("Nothing to finish right now.");
        if (!cur.targets.includes(actorId)) return fail("This card isn't yours.");
        if (cur.finished.includes(actorId) || cur.skipped.includes(actorId)) return fail("Already done.");
        if (action.type === "skip" && skipsLeft(state, actorId) === 0) return fail("You've already used your safety skip this game.");
        const updated: TodRound =
          action.type === "finish"
            ? { ...cur, finished: [...cur.finished, actorId] }
            : { ...cur, skipped: [...cur.skipped, actorId] };
        const next: TodState =
          action.type === "skip"
            ? { ...state, current: updated, skipsUsed: [...(state.skipsUsed ?? []), actorId] }
            : { ...state, current: updated };
        if (updated.targets.every((t) => updated.finished.includes(t) || updated.skipped.includes(t))) {
          const t = endRound(next, ctx);
          return ok(t.state, t.effects);
        }
        return ok(next, [{ type: "event", name: "STATE_CHANGED" }]);
      }
    }
  },

  timeout(state, ctx) {
    switch (state.phase) {
      case "SUBMISSION":
        return finishSubmission(state, ctx);
      case "SELECTION":
        return afterSelection(state, ctx);
      case "CHOICE": {
        const kinds = state.current?.availableKinds ?? [];
        if (kinds.length === 0) return endRound(state, ctx);
        return reveal(state, ctx, pick(ctx.rng, kinds), []);
      }
      case "PICK": {
        const cur = state.current!;
        const cardId = cur.offered.length ? pick(ctx.rng, cur.offered) : null;
        const card = state.pool.find((c) => c.id === cardId);
        if (!card) return endRound(state, ctx);
        return {
          state: setPhase(
            { ...markUsed(state, card.id), current: { ...cur, kind: card.kind, cardId: card.id } },
            "ACTIVE_ROUND",
            ctx,
            seconds(ctx.settings.answerSeconds),
          ),
          effects: [{ type: "event", name: "QUESTION_REVEALED" }],
        };
      }
      case "JURY":
        return resolveJury(state, ctx);
      case "ANSWERING":
        return revealAnswers(state, ctx);
      case "ACTIVE_ROUND":
      case "RESULT_REVEAL":
        return endRound(state, ctx);
    }
  },

  hostAdvance(state, ctx) {
    return truthOrDare.timeout(state, ctx);
  },

  publicView: todPublicView,
  privateView: todPrivateView,
};

