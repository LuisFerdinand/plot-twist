import { describe, expect, it } from "vitest";
import { missionPrivateView, missionRecap } from "@/lib/engine/missions";
import {
  createPartyState,
  MAX_PAUSE_MS,
  PAUSE_MS,
  partyAct,
  partyPrivateView,
  partyPublicView,
  reconcileParty,
  syncPlayers,
  type PartyState,
} from "@/lib/engine/party";
import type { Effect } from "@/lib/engine/types";
import { at, expectOk, makeCtx, makePlayers } from "./helpers";

const playlist = [
  { entryId: "e1", gameType: "most-likely-to" as const, rounds: 1, config: { rounds: 1, allowSelfVote: true } },
  { entryId: "e2", gameType: "impostor" as const, rounds: 1, config: { rounds: 1, categoryHint: true } },
];

function runToEnd(state: PartyState, ctx: ReturnType<typeof makeCtx>, max = 60) {
  let s = state;
  let c = ctx;
  const effects: Effect[] = [];
  for (let i = 0; i < max && s.phase !== "PARTY_COMPLETE"; i++) {
    const d = s.phase === "IN_GAME" ? s.game?.deadline ?? null : s.deadline;
    c = at(c, d);
    const r = reconcileParty(s, c, 1);
    if (!r) break;
    s = r.state;
    effects.push(...r.effects);
  }
  return { state: s, effects };
}

describe("party engine", () => {
  it("progresses intro -> game -> results -> next game -> complete", () => {
    const ctx = makeCtx(makePlayers(4));
    let { state } = createPartyState(ctx, playlist);
    expect(state.phase).toBe("GAME_INTRO");
    const started = reconcileParty(state, at(ctx, state.deadline), 1)!;
    expect(started.state.phase).toBe("IN_GAME");
    expect(started.effects.some((e) => e.type === "game-started")).toBe(true);
    state = started.state;
    const end = runToEnd(state, ctx);
    expect(end.state.phase).toBe("PARTY_COMPLETE");
    expect(end.state.playlist.every((p) => p.status === "completed")).toBe(true);
    expect(end.effects.filter((e) => e.type === "game-finished")).toHaveLength(2);
  });

  it("only the host can control the party", () => {
    const ctx = makeCtx(makePlayers(3));
    const { state } = createPartyState(ctx, playlist);
    expect(partyAct(state, "p2", false, { scope: "host", type: "next" }, ctx).ok).toBe(false);
    expect(partyAct(state, "p1", true, { scope: "host", type: "next" }, ctx).ok).toBe(true);
  });

  it("rejects game actions outside a game and invalid action shapes", () => {
    const ctx = makeCtx(makePlayers(3));
    const { state } = createPartyState(ctx, playlist);
    expect(partyAct(state, "p1", false, { scope: "game", action: { type: "vote", targetId: "p2" } }, ctx).ok).toBe(false);
    const inGame = expectOk(partyAct(state, "p1", true, { scope: "host", type: "next" }, ctx)).state;
    expect(partyAct(inGame, "p1", false, { scope: "game", action: { type: "nonsense" } }, ctx).ok).toBe(false);
  });

  it("skips games that don't have enough players", () => {
    const ctx = makeCtx(makePlayers(2));
    const { state } = createPartyState(ctx, [
      { entryId: "e1", gameType: "impostor", rounds: 1, config: { rounds: 1 } },
      { entryId: "e2", gameType: "truth-or-dare", rounds: 1, config: { rounds: 1, truthsPerPlayer: 0, daresPerPlayer: 0 } },
    ]);
    const r = reconcileParty(state, at(ctx, state.deadline), 1)!;
    expect(r.state.playlist[0].status).toBe("skipped");
    expect(r.state.phase).toBe("GAME_INTRO");
    expect(r.state.index).toBe(1);
  });

  it("pauses and resumes timers", () => {
    const ctx = makeCtx(makePlayers(3));
    const { state } = createPartyState(ctx, playlist);
    const paused = expectOk(partyAct(state, "p1", true, { scope: "host", type: "pause" }, ctx)).state;
    expect(reconcileParty(paused, at(ctx, state.deadline! + 30_000))).toBeNull();
    const resumed = expectOk(partyAct(paused, "p1", true, { scope: "host", type: "resume" }, { ...ctx, now: ctx.now + 30_000 })).state;
    expect(resumed.paused).toBeNull();
    expect(resumed.deadline).toBeGreaterThan(ctx.now + 30_000);
  });

  it("a host break lasts one minute, then resumes on its own with the time that was left", () => {
    const ctx = makeCtx(makePlayers(3));
    const { state } = createPartyState(ctx, playlist);
    const left = state.deadline! - ctx.now;
    const paused = expectOk(partyAct(state, "p1", true, { scope: "host", type: "pause" }, ctx)).state;
    expect(paused.paused?.until).toBe(ctx.now + PAUSE_MS);
    expect(partyPublicView(paused, ctx)).toMatchObject({ paused: true, pausedUntil: ctx.now + PAUSE_MS, deadline: null });
    expect(reconcileParty(paused, at(ctx, ctx.now + PAUSE_MS - 2))).toBeNull();
    const r = reconcileParty(paused, at(ctx, ctx.now + PAUSE_MS), 1)!;
    expect(r.state.paused).toBeNull();
    expect(r.state.phase).toBe("GAME_INTRO");
    expect(r.state.deadline).toBe(ctx.now + PAUSE_MS + left);
  });

  it("the host can add a minute to the break, up to a cap", () => {
    const ctx = makeCtx(makePlayers(3));
    const { state } = createPartyState(ctx, playlist);
    let s = expectOk(partyAct(state, "p1", true, { scope: "host", type: "pause" }, ctx)).state;
    s = expectOk(partyAct(s, "p1", true, { scope: "host", type: "extend-pause" }, ctx)).state;
    expect(s.paused?.until).toBe(ctx.now + 2 * PAUSE_MS);
    expect(reconcileParty(s, at(ctx, ctx.now + PAUSE_MS + 1))).toBeNull();
    for (let i = 0; i < 20; i++) {
      const r = partyAct(s, "p1", true, { scope: "host", type: "extend-pause" }, ctx);
      if (!r.ok) break;
      s = r.state;
    }
    expect(s.paused?.until).toBe(ctx.now + MAX_PAUSE_MS);
    expect(partyAct(state, "p1", true, { scope: "host", type: "extend-pause" }, ctx).ok).toBe(false);
    expect(partyAct(s, "p2", false, { scope: "host", type: "extend-pause" }, ctx).ok).toBe(false);
  });

  it("an idle paused room catches up after the break", () => {
    const ctx = makeCtx(makePlayers(3));
    const { state } = createPartyState(ctx, playlist);
    const paused = expectOk(partyAct(state, "p1", true, { scope: "host", type: "pause" }, ctx)).state;
    const r = reconcileParty(paused, at(ctx, ctx.now + PAUSE_MS + 60_000))!;
    expect(r.state.paused).toBeNull();
    expect(r.state.phase).toBe("IN_GAME");
  });

  it("namespaces score keys per game session so awards are idempotent", () => {
    const ctx = makeCtx(makePlayers(4), { seed: 9 });
    const { state } = createPartyState(ctx, [playlist[1]]);
    const end = runToEnd(state, ctx);
    const keys = end.effects.filter((e) => e.type === "score").map((e) => (e as { key: string }).key);
    expect(keys.length).toBeGreaterThan(0);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(k.startsWith("id-")).toBe(true);
  });

  it("public view never includes private game data", () => {
    const ctx = makeCtx(makePlayers(4));
    const { state } = createPartyState(ctx, [playlist[1]]);
    const s = expectOk(partyAct(state, "p1", true, { scope: "host", type: "next" }, ctx)).state;
    const word = (s.game as { current: { word: string } }).current.word;
    expect(JSON.stringify(partyPublicView(s, ctx))).not.toContain(word);
    const priv = partyPrivateView(s, "p1", ctx);
    expect(priv.game).not.toBeNull();
  });
});

describe("secret mission overlay", () => {
  it("assigns missions privately and supports peer verification", () => {
    const ctx = makeCtx(makePlayers(3), { settings: { secretMissionOverlay: true, missionVerification: "peer" } });
    let { state } = createPartyState(ctx, playlist);
    expect(Object.keys(state.missions!.assignments)).toHaveLength(3);
    const p1Mission = state.missions!.assignments.p1.text;
    // Others can't see p1's mission
    expect(JSON.stringify(missionPrivateView(state.missions, "p2"))).not.toContain(p1Mission);
    expect(JSON.stringify(partyPublicView(state, ctx))).not.toContain(p1Mission);

    state = expectOk(partyAct(state, "p1", false, { scope: "mission", action: { type: "claim", witnessId: "p2", showToWitness: false } }, ctx)).state;
    const witnessView = missionPrivateView(state.missions, "p2")!;
    expect(witnessView.verifyRequests).toEqual([{ claimantId: "p1", missionText: null }]);
    // Only the named witness may verify
    expect(partyAct(state, "p3", false, { scope: "mission", action: { type: "verify", claimantId: "p1", approve: true } }, ctx).ok).toBe(false);
    const r = expectOk(partyAct(state, "p2", false, { scope: "mission", action: { type: "verify", claimantId: "p1", approve: true } }, ctx));
    expect(r.state.missions!.assignments.p1.status).toBe("verified");
    expect(r.state.scores.p1).toBe(150);
    // Verifying twice is impossible
    expect(partyAct(r.state, "p2", false, { scope: "mission", action: { type: "verify", claimantId: "p1", approve: true } }, ctx).ok).toBe(false);
  });

  it("honor mode verifies on claim; replace and decline work", () => {
    const ctx = makeCtx(makePlayers(3), { settings: { secretMissionOverlay: true, missionVerification: "honor" } });
    let { state } = createPartyState(ctx, playlist);
    const before = state.missions!.assignments.p2.text;
    state = expectOk(partyAct(state, "p2", false, { scope: "mission", action: { type: "replace" } }, ctx)).state;
    expect(state.missions!.assignments.p2.text).not.toBe(before);
    state = expectOk(partyAct(state, "p3", false, { scope: "mission", action: { type: "decline" } }, ctx)).state;
    expect(state.missions!.assignments.p3.status).toBe("declined");
    state = expectOk(partyAct(state, "p1", false, { scope: "mission", action: { type: "claim", witnessId: null, showToWitness: false } }, ctx)).state;
    expect(state.missions!.assignments.p1.status).toBe("verified");
  });

  it("recap only reveals missions with consent", () => {
    const ctx = makeCtx(makePlayers(3), { settings: { secretMissionOverlay: true, missionVerification: "honor" } });
    let { state } = createPartyState(ctx, playlist);
    for (const id of ["p1", "p2"]) state = expectOk(partyAct(state, id, false, { scope: "mission", action: { type: "claim", witnessId: null, showToWitness: false } }, ctx)).state;
    state = expectOk(partyAct(state, "p1", false, { scope: "mission", action: { type: "recap-consent", share: true } }, ctx)).state;
    const end = expectOk(partyAct(state, "p1", true, { scope: "host", type: "end-party" }, ctx)).state;
    expect(end.missions!.assignments.p1.status).toBe("completed");
    expect(missionRecap(end.missions).map((m) => m.playerId)).toEqual(["p1"]);
  });

  it("late joiners receive a mission", () => {
    const ctx = makeCtx(makePlayers(2), { settings: { secretMissionOverlay: true } });
    const { state } = createPartyState(ctx, playlist);
    const ctx2 = { ...ctx, players: makePlayers(3) };
    const r = syncPlayers(state, ctx2)!;
    expect(r.state.missions!.assignments.p3).toBeDefined();
    expect(syncPlayers(r.state, ctx2)).toBeNull();
  });
});
