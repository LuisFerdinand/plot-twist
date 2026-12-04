import { GAME_META } from "./meta";
import { z } from "zod";
import { seconds, setPhase } from "@/lib/engine/helpers";
import { fail, type BaseGameState, type EngineContext, type GameModule } from "@/lib/engine/types";

/**
 * Standalone Secret Mission game: a timed "mission window" where everyone
 * works on their secret missions. The missions themselves live in the
 * party-level overlay (lib/engine/missions.ts), which the party engine
 * creates when this game starts.
 */
export const smConfigSchema = z.object({
  rounds: z.number().int().min(1).max(1).default(1),
  minutes: z.number().int().min(2).max(30).default(6),
});
export type SmConfig = z.infer<typeof smConfigSchema>;

export interface SmState extends BaseGameState {
  type: "secret-mission";
  phase: "ACTIVE" | "RESULT_REVEAL";
  config: SmConfig;
}

export const smActionSchema = z.discriminatedUnion("type", [z.object({ type: z.literal("noop") })]);
export type SmAction = z.infer<typeof smActionSchema>;

export function smPublicView(state: SmState) {
  return {
    type: state.type,
    phase: state.phase,
    round: state.round,
    totalRounds: state.totalRounds,
    deadline: state.deadline,
    minutes: state.config.minutes,
  };
}

export function smPrivateView(state: SmState) {
  return { type: state.type };
}

export type SmPublicView = ReturnType<typeof smPublicView>;
export type SmPrivateView = ReturnType<typeof smPrivateView>;

export const secretMission: GameModule<SmState, SmAction, SmConfig> = {
  type: "secret-mission",
  meta: GAME_META["secret-mission"],
  configSchema: smConfigSchema,
  actionSchema: smActionSchema,
  defaultConfig: () => smConfigSchema.parse({}),

  init(ctx: EngineContext, config) {
    const state: SmState = {
      type: "secret-mission",
      phase: "ACTIVE",
      round: 1,
      totalRounds: 1,
      deadline: null,
      phaseStartedAt: ctx.now,
      complete: false,
      config,
    };
    return { state: setPhase(state, "ACTIVE", ctx, seconds(config.minutes * 60)), effects: [{ type: "event", name: "PHASE_CHANGED" }] };
  },
  act() {
    return fail("Use the mission panel to claim or verify missions.");
  },
  timeout(state, ctx) {
    if (state.phase === "ACTIVE") {
      return { state: setPhase(state, "RESULT_REVEAL", ctx, seconds(8)), effects: [{ type: "event", name: "RESULT_REVEALED" }] };
    }
    return { state: { ...setPhase(state, state.phase, ctx, null), complete: true }, effects: [{ type: "event", name: "ROUND_COMPLETED" }] };
  },
  hostAdvance(state, ctx) {
    return secretMission.timeout(state, ctx);
  },
  publicView: smPublicView,
  privateView: smPrivateView,
};
