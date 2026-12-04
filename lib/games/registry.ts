import type { BaseGameState, EngineContext, GameModule, GameType, PlayerId } from "@/lib/engine/types";
import { finishTheSentence, type FtsPrivateView, type FtsPublicView, type FtsState } from "./finish-the-sentence";
import { impostor, type ImpPrivateView, type ImpPublicView, type ImpState } from "./impostor";
import { mostLikelyTo, type MltPrivateView, type MltPublicView, type MltState } from "./most-likely-to";
import { secretMission, type SmPrivateView, type SmPublicView, type SmState } from "./secret-mission";
import { truthOrDare, type TodPrivateView, type TodPublicView, type TodState } from "./truth-or-dare";
import { whoSaidThat, type WstPrivateView, type WstPublicView, type WstState } from "./who-said-that";

export type GameState = TodState | MltState | WstState | FtsState | ImpState | SmState;
export type GamePublicView = TodPublicView | MltPublicView | WstPublicView | FtsPublicView | ImpPublicView | SmPublicView;
export type GamePrivateView = TodPrivateView | MltPrivateView | WstPrivateView | FtsPrivateView | ImpPrivateView | SmPrivateView;

/**
 * Game registry. To add a game: implement GameModule, add its metadata to
 * lib/games/meta.ts and register it here. The party system needs no changes.
 */
const REGISTRY = {
  "truth-or-dare": truthOrDare,
  "most-likely-to": mostLikelyTo,
  "who-said-that": whoSaidThat,
  "finish-the-sentence": finishTheSentence,
  impostor,
  "secret-mission": secretMission,
} satisfies Record<GameType, unknown>;

/** Type-erased module view used by the party engine (the single cast point). */
export interface AnyGameModule {
  type: GameType;
  meta: GameModule<BaseGameState, { type: string }, unknown>["meta"];
  configSchema: { safeParse(v: unknown): { success: true; data: unknown } | { success: false; error: { message: string } } };
  actionSchema: { safeParse(v: unknown): { success: true; data: { type: string } } | { success: false; error: { message: string } } };
  defaultConfig: GameModule<BaseGameState, { type: string }, unknown>["defaultConfig"];
  init(ctx: EngineContext, config: unknown): { state: GameState; effects: import("@/lib/engine/types").Effect[] };
  act(state: GameState, actorId: PlayerId, action: { type: string }, ctx: EngineContext): import("@/lib/engine/types").ActionResult<GameState>;
  timeout(state: GameState, ctx: EngineContext): import("@/lib/engine/types").Transition<GameState>;
  hostAdvance(state: GameState, ctx: EngineContext): import("@/lib/engine/types").Transition<GameState>;
  publicView(state: GameState, ctx: EngineContext): GamePublicView;
  privateView(state: GameState, playerId: PlayerId, ctx: EngineContext): GamePrivateView;
}

export function getGameModule(type: GameType): AnyGameModule {
  return REGISTRY[type] as unknown as AnyGameModule;
}
