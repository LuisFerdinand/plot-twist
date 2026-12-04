import type { z } from "zod";
import type { Rng } from "./rng";
import type { RoomSettings } from "./settings";
import type { ContentProvider } from "@/lib/content";
import type { RealtimeEventName } from "@/lib/realtime/events";

export const GAME_TYPES = [
  "truth-or-dare",
  "most-likely-to",
  "who-said-that",
  "finish-the-sentence",
  "impostor",
  "secret-mission",
] as const;
export type GameType = (typeof GAME_TYPES)[number];

export type PlayerId = string;

/** Player info the engine needs. Built by the server from room_members. */
export interface EnginePlayer {
  id: PlayerId;
  nickname: string;
  /** Connected within the presence window. Used to avoid stalling on absent players. */
  connected: boolean;
  excludedCategories: readonly string[];
}

export interface ScoringRules {
  correctGuess: number;
  creativeWin: number;
  creativeVote: number;
  impostorTeamWin: number;
  missionVerified: number;
}

export interface EngineContext {
  now: number;
  rng: Rng;
  /** Active (not left / kicked) players, in join order. */
  players: readonly EnginePlayer[];
  settings: RoomSettings;
  scoring: ScoringRules;
  content: ContentProvider;
  newId: () => string;
}

export type StatKey =
  | "correctGuesses"
  | "creativeVotes"
  | "creativeWins"
  | "impostorWins"
  | "crewWins"
  | "missionsVerified"
  | "contributions"
  | "participation";

/**
 * Side effects a transition requests. The engine never performs I/O: the
 * server applies these inside the same DB transaction as the state update.
 */
export type Effect =
  | { type: "score"; playerId: PlayerId; points: number; reason: string; key: string }
  | { type: "stat"; playerId: PlayerId; stat: StatKey; inc: number }
  | { type: "submission"; id: string; authorId: PlayerId; kind: string; content: string; category?: string }
  | { type: "vote"; round: number; ballot: string; voterId: PlayerId; target: string }
  | { type: "participant"; round: number; playerId: PlayerId; role: string }
  | { type: "role"; round: number; playerId: PlayerId; role: string }
  | { type: "round"; round: number; summary: Record<string, unknown> }
  | { type: "game-started"; gameSessionId: string; gameType: GameType; entryId: string }
  | { type: "game-finished"; gameSessionId: string; status: "completed" | "skipped"; entryId: string }
  | { type: "mission"; assignmentId: string; playerId: PlayerId; text: string; status: string; witnessId: PlayerId | null; shareInRecap: boolean }
  | { type: "event"; name: RealtimeEventName; data?: Record<string, string | number | boolean | null | string[]> }
  /** Ask specific players to refetch their private state. Carries no data. */
  | { type: "private"; playerIds: PlayerId[] };

export interface Transition<S> {
  state: S;
  effects: Effect[];
}

export type ActionResult<S> = ({ ok: true } & Transition<S>) | { ok: false; error: string };

export interface BaseGameState {
  type: GameType;
  phase: string;
  /** 1-based current round */
  round: number;
  totalRounds: number;
  /** Epoch ms when the current phase times out (null = waits for players/host). */
  deadline: number | null;
  phaseStartedAt: number;
  complete: boolean;
}

export interface GameMeta {
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  accent: "tod" | "mlt" | "wst" | "fts" | "imp" | "sm";
  cover: string;
  minutesPerRound: number;
  defaultRounds: number;
  maxRounds: number;
  howToPlay: string[];
  /** Shown before submissions when identities can be revealed. */
  identityNotice?: string;
  anonymous: boolean;
  competitive: boolean;
}

/**
 * A game module. Each module is a pure state machine; the party engine and
 * server orchestrate persistence, timers and broadcasting.
 */
export interface GameModule<S extends BaseGameState, A extends { type: string }, C> {
  type: S["type"];
  meta: GameMeta;
  configSchema: z.ZodType<C>;
  actionSchema: z.ZodType<A>;
  defaultConfig(rounds: number, settings: RoomSettings): C;
  init(ctx: EngineContext, config: C): Transition<S>;
  act(state: S, actorId: PlayerId, action: A, ctx: EngineContext): ActionResult<S>;
  /** Called when ctx.now >= state.deadline. Must be idempotent per phase. */
  timeout(state: S, ctx: EngineContext): Transition<S>;
  /** Host "next" control: force the current phase to resolve. */
  hostAdvance(state: S, ctx: EngineContext): Transition<S>;
  publicView(state: S, ctx: EngineContext): unknown;
  privateView(state: S, playerId: PlayerId, ctx: EngineContext): unknown;
}

export const ok = <S>(state: S, effects: Effect[] = []): ActionResult<S> => ({ ok: true, state, effects });
export const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
