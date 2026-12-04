import { z } from "zod";
import { findPlayer, isPlayer, playerIds } from "./helpers";
import { pick } from "./rng";
import { fail, ok, type ActionResult, type Effect, type EngineContext, type PlayerId } from "./types";

/**
 * Secret Mission overlay. Lives at party level so it persists across games
 * and never interrupts other game phases.
 *
 * pending -> claimed -> verified (points) -> completed (at party end)
 *                    \-> rejected -> (claim again)
 * pending -> declined | replaced (new assignment)
 */
export type MissionStatus = "pending" | "claimed" | "verified" | "rejected" | "completed" | "declined";

export interface MissionAssignment {
  id: string;
  playerId: PlayerId;
  missionId: string;
  text: string;
  status: MissionStatus;
  witnessId: PlayerId | null;
  /** Claimant consented to show the mission text to their witness. */
  showToWitness: boolean;
  shareInRecap: boolean;
  replacements: number;
}

export interface MissionsState {
  verification: "honor" | "peer";
  assignments: Record<PlayerId, MissionAssignment>;
  usedMissionIds: string[];
}

export const MAX_REPLACEMENTS = 2;

export const missionActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("claim"), witnessId: z.string().min(1).max(64).nullable(), showToWitness: z.boolean().default(false) }),
  z.object({ type: z.literal("verify"), claimantId: z.string().min(1).max(64), approve: z.boolean() }),
  z.object({ type: z.literal("replace") }),
  z.object({ type: z.literal("decline") }),
  z.object({ type: z.literal("recap-consent"), share: z.boolean() }),
]);
export type MissionAction = z.infer<typeof missionActionSchema>;

function missionEffect(a: MissionAssignment): Effect {
  return { type: "mission", assignmentId: a.id, playerId: a.playerId, text: a.text, status: a.status, witnessId: a.witnessId, shareInRecap: a.shareInRecap };
}

function drawMission(state: MissionsState, ctx: EngineContext): { id: string; text: string } {
  const all = ctx.content.missions();
  const fresh = all.filter((m) => !state.usedMissionIds.includes(m.id));
  return pick(ctx.rng, fresh.length ? fresh : all);
}

export function createMissions(ctx: EngineContext): { state: MissionsState; effects: Effect[] } {
  return assignMissing({ verification: ctx.settings.missionVerification, assignments: {}, usedMissionIds: [] }, ctx);
}

/** Gives a mission to every active player who doesn't have one (late joiners). */
export function assignMissing(state: MissionsState, ctx: EngineContext): { state: MissionsState; effects: Effect[] } {
  let next = state;
  const effects: Effect[] = [];
  for (const id of playerIds(ctx)) {
    if (next.assignments[id]) continue;
    const m = drawMission(next, ctx);
    const a: MissionAssignment = {
      id: ctx.newId(),
      playerId: id,
      missionId: m.id,
      text: m.text,
      status: "pending",
      witnessId: null,
      showToWitness: false,
      shareInRecap: false,
      replacements: 0,
    };
    next = { ...next, assignments: { ...next.assignments, [id]: a }, usedMissionIds: [...next.usedMissionIds, m.id] };
    effects.push(missionEffect(a));
  }
  if (effects.length) effects.push({ type: "private", playerIds: effects.flatMap((e) => (e.type === "mission" ? [e.playerId] : [])) });
  return { state: next, effects };
}

function verified(state: MissionsState, a: MissionAssignment, ctx: EngineContext): { state: MissionsState; effects: Effect[] } {
  const updated: MissionAssignment = { ...a, status: "verified" };
  return {
    state: { ...state, assignments: { ...state.assignments, [a.playerId]: updated } },
    effects: [
      missionEffect(updated),
      { type: "score", playerId: a.playerId, points: ctx.scoring.missionVerified, reason: "Secret mission verified", key: `mission:${a.id}:verified` },
      { type: "stat", playerId: a.playerId, stat: "missionsVerified", inc: 1 },
      { type: "private", playerIds: [a.playerId] },
      { type: "event", name: "SCORE_UPDATED" },
    ],
  };
}

export function missionAct(state: MissionsState, actorId: PlayerId, action: MissionAction, ctx: EngineContext): ActionResult<MissionsState> {
  if (!isPlayer(ctx, actorId)) return fail("You are not in this party.");
  const mine = state.assignments[actorId];
  switch (action.type) {
    case "claim": {
      if (!mine) return fail("You don't have a mission.");
      if (mine.status !== "pending" && mine.status !== "rejected") return fail("This mission can't be claimed right now.");
      if (state.verification === "honor") {
        const t = verified(state, { ...mine, status: "claimed" }, ctx);
        return ok(t.state, t.effects);
      }
      if (!action.witnessId || action.witnessId === actorId || !findPlayer(ctx, action.witnessId)) {
        return fail("Pick another player to verify your mission.");
      }
      const updated: MissionAssignment = { ...mine, status: "claimed", witnessId: action.witnessId, showToWitness: action.showToWitness };
      return ok({ ...state, assignments: { ...state.assignments, [actorId]: updated } }, [
        missionEffect(updated),
        { type: "private", playerIds: [actorId, action.witnessId] },
      ]);
    }
    case "verify": {
      const target = state.assignments[action.claimantId];
      if (!target || target.status !== "claimed" || target.witnessId !== actorId) return fail("There's nothing for you to verify.");
      if (action.approve) {
        const t = verified(state, target, ctx);
        return ok(t.state, [...t.effects, { type: "private", playerIds: [actorId] }]);
      }
      const updated: MissionAssignment = { ...target, status: "rejected" };
      return ok({ ...state, assignments: { ...state.assignments, [target.playerId]: updated } }, [
        missionEffect(updated),
        { type: "private", playerIds: [actorId, target.playerId] },
      ]);
    }
    case "replace": {
      if (!mine) return fail("You don't have a mission.");
      if (mine.status !== "pending" && mine.status !== "rejected") return fail("Only open missions can be replaced.");
      if (mine.replacements >= MAX_REPLACEMENTS) return fail("No replacements left.");
      const m = drawMission(state, ctx);
      const updated: MissionAssignment = {
        ...mine,
        id: ctx.newId(),
        missionId: m.id,
        text: m.text,
        status: "pending",
        witnessId: null,
        showToWitness: false,
        replacements: mine.replacements + 1,
      };
      return ok(
        { ...state, assignments: { ...state.assignments, [actorId]: updated }, usedMissionIds: [...state.usedMissionIds, m.id] },
        [missionEffect({ ...mine, status: "declined" }), missionEffect(updated), { type: "private", playerIds: [actorId] }],
      );
    }
    case "decline": {
      if (!mine || mine.status === "verified" || mine.status === "completed") return fail("Nothing to decline.");
      const updated: MissionAssignment = { ...mine, status: "declined", witnessId: null };
      return ok({ ...state, assignments: { ...state.assignments, [actorId]: updated } }, [missionEffect(updated), { type: "private", playerIds: [actorId] }]);
    }
    case "recap-consent": {
      if (!mine) return fail("You don't have a mission.");
      const updated: MissionAssignment = { ...mine, shareInRecap: action.share };
      return ok({ ...state, assignments: { ...state.assignments, [actorId]: updated } }, [missionEffect(updated), { type: "private", playerIds: [actorId] }]);
    }
  }
}

/** Party end: verified missions become completed. */
export function finalizeMissions(state: MissionsState): { state: MissionsState; effects: Effect[] } {
  const effects: Effect[] = [];
  const assignments: Record<PlayerId, MissionAssignment> = {};
  for (const [id, a] of Object.entries(state.assignments)) {
    if (a.status === "verified") {
      assignments[id] = { ...a, status: "completed" };
      effects.push(missionEffect(assignments[id]));
    } else assignments[id] = a;
  }
  return { state: { ...state, assignments }, effects };
}

export function missionPrivateView(state: MissionsState | null, playerId: PlayerId) {
  if (!state) return null;
  const mine = state.assignments[playerId];
  const requests = Object.values(state.assignments)
    .filter((a) => a.status === "claimed" && a.witnessId === playerId)
    .map((a) => ({ claimantId: a.playerId, missionText: a.showToWitness ? a.text : null }));
  return {
    verification: state.verification,
    mission: mine
      ? {
          text: mine.text,
          status: mine.status,
          witnessId: mine.witnessId,
          shareInRecap: mine.shareInRecap,
          replacementsLeft: MAX_REPLACEMENTS - mine.replacements,
        }
      : null,
    verifyRequests: requests,
  };
}

export type MissionPrivateView = NonNullable<ReturnType<typeof missionPrivateView>>;

export function missionPublicSummary(state: MissionsState | null) {
  if (!state) return null;
  const all = Object.values(state.assignments);
  return {
    active: true,
    verified: all.filter((a) => a.status === "verified" || a.status === "completed").length,
    total: all.filter((a) => a.status !== "declined").length,
  };
}

/** Recap only includes missions whose owners opted in. */
export function missionRecap(state: MissionsState | null) {
  if (!state) return [];
  return Object.values(state.assignments)
    .filter((a) => a.shareInRecap && (a.status === "completed" || a.status === "verified"))
    .map((a) => ({ playerId: a.playerId, text: a.text }));
}
