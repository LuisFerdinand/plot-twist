/**
 * Integration: plays a whole six-game party through the party engine with
 * simulated players acting only on what their own public + private views show,
 * and checks privacy invariants on every single view along the way.
 */
import { describe, expect, it } from "vitest";
import { createPartyState, effectiveDeadline, partyAct, partyPrivateView, partyPublicView, reconcileParty, type PartyCommand, type PartyState } from "@/lib/engine/party";
import type { Effect, EngineContext } from "@/lib/engine/types";
import type { GamePrivateView, GamePublicView } from "@/lib/games/registry";
import { makeCtx, makePlayers } from "../unit/helpers";

const PLAYLIST = [
  { entryId: "e1", gameType: "truth-or-dare" as const, rounds: 4, config: { rounds: 4, truthsPerPlayer: 1, daresPerPlayer: 1, selection: "balanced", variations: ["classic", "double", "everyone", "karma", "pick", "jury"] } },
  { entryId: "e2", gameType: "most-likely-to" as const, rounds: 2, config: { rounds: 2, allowSelfVote: false } },
  { entryId: "e3", gameType: "who-said-that" as const, rounds: 4, config: { rounds: 4 } },
  { entryId: "e4", gameType: "finish-the-sentence" as const, rounds: 2, config: { rounds: 2, revealAuthors: false } },
  { entryId: "e5", gameType: "impostor" as const, rounds: 2, config: { rounds: 2, categoryHint: true } },
  { entryId: "e6", gameType: "secret-mission" as const, rounds: 1, config: { rounds: 1, minutes: 3 } },
];

type AnyView = Record<string, unknown> & { type: string; phase: string };

/** What a well-behaved client would do next, decided only from its own views. */
function decide(id: string, ids: string[], pubG: GamePublicView, privG: GamePrivateView | null, i: number): Record<string, unknown> | null {
  const g = pubG as unknown as AnyView;
  const p = (privG ?? {}) as Record<string, unknown>;
  const others = ids.filter((x) => x !== id);
  const someone = others[i % others.length];
  switch (g.type) {
    case "truth-or-dare": {
      const targets = g.targets as string[];
      if (g.phase === "SUBMISSION") {
        const sub = p.submitted as { truth: number; dare: number };
        const req = (g.submission as { required: { truth: number; dare: number } }).required;
        if (sub.truth < req.truth) return { type: "submit-card", kind: "truth", text: `secret truth by ${id}` };
        if (sub.dare < req.dare) return { type: "submit-card", kind: "dare", text: `secret dare by ${id}` };
        return null;
      }
      if (g.phase === "CHOICE" && targets[0] === id) return { type: "choose", kind: (g.availableKinds as string[])[0] };
      if (g.phase === "PICK" && targets[0] === id) return { type: "pick-card", index: 1 };
      if (g.phase === "JURY" && !p.myJuryVote) return { type: "jury-vote", targetId: someone };
      if (g.phase === "ANSWERING" && !p.myAnswer) return { type: "answer", text: `answer from ${id}` };
      if (g.phase === "ACTIVE_ROUND" && targets.includes(id) && !(g.finished as string[]).includes(id) && !(g.skipped as string[]).includes(id))
        return { type: i % 3 === 0 && (p.skipsLeft as number) > 0 ? "skip" : "finish" };
      return null;
    }
    case "most-likely-to":
      return g.phase === "VOTING" && !p.myVote ? { type: "vote", targetId: someone } : null;
    case "who-said-that":
      if (g.phase === "SUBMISSION" && !p.myFact) return { type: "submit-fact", text: `fun fact authored by ${id}`, consent: true };
      if (g.phase === "GUESSING" && g.fact && !p.myGuess) return { type: "guess", targetId: someone };
      return null;
    case "finish-the-sentence":
      if (g.phase === "ANSWERING" && !p.myAnswer) return { type: "answer", text: `punchline by ${id}` };
      if (g.phase === "VOTING" && !p.myVote) {
        const choice = (g.ballot as { id: string }[]).find((b) => b.id !== p.myAnswerId);
        return choice ? { type: "vote", answerId: choice.id } : null;
      }
      return null;
    case "impostor":
      if (g.phase === "ROLE_REVEAL" && !p.ready) return { type: "ready" };
      if (g.phase === "CLUES" && !p.myClue) return { type: "clue", text: i % 2 ? null : "hmm" };
      if (g.phase === "VOTING" && !p.myVote) return { type: "vote", targetId: someone };
      if (g.phase === "IMPOSTOR_GUESS" && p.role === "impostor") return { type: "guess-word", guess: "nope" };
      return null;
  }
  return null;
}

/** Privacy invariants that must hold for every public view. */
function checkPublic(state: PartyState, ctx: EngineContext) {
  const pub = partyPublicView(state, ctx);
  const json = JSON.stringify(pub);
  const g = state.game as unknown as AnyView | null;
  // Raw ballots (voter -> target maps) never appear.
  expect(json).not.toMatch(/"p\d+":"p\d+"/);
  // Authors of anonymous content never appear, except Who Said That? reveals (consented).
  const authorLeak = /"authorId":"p\d+"/.test(json);
  if (authorLeak) expect(g?.type === "who-said-that" && g.phase === "RESULT_REVEAL").toBe(true);
  // Submission text for ToD never carries its author in any form.
  expect(json).not.toMatch(/secret (truth|dare) by p\d+","author/);
  // Impostor identity and the secret word only at the reveal.
  if (g?.type === "impostor" && g.phase !== "RESULT_REVEAL") {
    expect(json).not.toContain("impostorId");
    const word = (g as unknown as { current: { word: string } | null }).current?.word;
    if (word) expect(json).not.toContain(`"${word}"`);
  }
  // Mission texts stay private until the recap, and then only with consent.
  for (const a of Object.values(state.missions?.assignments ?? {})) {
    if (json.includes(a.text)) expect(state.phase === "PARTY_COMPLETE" && a.shareInRecap).toBe(true);
  }
  return pub;
}

function checkPrivate(state: PartyState, id: string, ctx: EngineContext) {
  const priv = partyPrivateView(state, id, ctx);
  const json = JSON.stringify(priv);
  expect(json).not.toContain("impostorId");
  expect(json).not.toMatch(/"authorId"/);
  for (const a of Object.values(state.missions?.assignments ?? {})) {
    if (a.playerId === id) continue;
    if (json.includes(a.text)) expect(a.showToWitness && a.witnessId === id && a.status === "claimed").toBe(true);
  }
  return priv;
}

describe("full party simulation", () => {
  for (const seed of [1, 7, 42]) {
    it(`plays all six games to completion without leaking private data (seed ${seed})`, () => {
      const players = makePlayers(5);
      const ids = players.map((p) => p.id);
      let ctx = makeCtx(players, { seed, settings: { secretMissionOverlay: true, missionVerification: "peer", scoringEnabled: true } });
      let { state } = createPartyState(ctx, PLAYLIST);
      const allEffects: Effect[] = [];
      const seenGames = new Set<string>();
      let i = 0;

      for (let step = 0; step < 3000 && state.phase !== "PARTY_COMPLETE"; step++) {
        const pub = checkPublic(state, ctx);
        if (pub.game) seenGames.add(pub.game.type);
        let acted = false;
        for (const id of ids) {
          const priv = checkPrivate(state, id, ctx);
          // Missions: confirm any witness requests, occasionally claim.
          if (priv.missions) {
            for (const r of priv.missions.verifyRequests) {
              const res = partyAct(state, id, false, { scope: "mission", action: { type: "verify", claimantId: r.claimantId, approve: true } }, ctx);
              if (res.ok) {
                state = res.state;
                allEffects.push(...res.effects);
                acted = true;
              }
            }
            if (priv.missions.mission?.status === "pending" && (i++ % 9 === 0)) {
              const witness = ids[(ids.indexOf(id) + 1) % ids.length];
              const res = partyAct(state, id, false, { scope: "mission", action: { type: "claim", witnessId: witness, showToWitness: i % 2 === 0 } }, ctx);
              if (res.ok) {
                state = res.state;
                allEffects.push(...res.effects);
                acted = true;
              }
            }
          }
          if (state.phase !== "IN_GAME" || !pub.game) continue;
          const fresh = partyPublicView(state, ctx).game;
          if (!fresh) continue;
          const action = decide(id, ids, fresh, partyPrivateView(state, id, ctx).game, i++);
          if (!action) continue;
          const res = partyAct(state, id, false, { scope: "game", action } as PartyCommand, ctx);
          if (res.ok) {
            state = res.state;
            allEffects.push(...res.effects);
            acted = true;
          }
        }
        if (!acted) {
          const d = effectiveDeadline(state);
          expect(d).not.toBeNull();
          ctx = { ...ctx, now: Math.max(ctx.now, d!) + 1 };
          const t = reconcileParty(state, ctx);
          if (t) {
            state = t.state;
            allEffects.push(...t.effects);
          }
        } else {
          ctx = { ...ctx, now: ctx.now + 500 };
        }
      }

      expect(state.phase).toBe("PARTY_COMPLETE");
      expect([...seenGames].sort()).toEqual(PLAYLIST.map((p) => p.gameType).sort());
      expect(state.playlist.every((p) => p.status === "completed")).toBe(true);
      // Game state is dropped at the end so nothing private lingers.
      expect(state.game).toBeNull();
      // Every score effect has a unique idempotency key.
      const keys = allEffects.filter((e): e is Extract<Effect, { type: "score" }> => e.type === "score").map((e) => e.key);
      expect(new Set(keys).size).toBe(keys.length);
      // Scores are normalised to multiples of 10.
      for (const v of Object.values(state.scores)) expect(v % 10).toBe(0);
      // Awards reference real players and are unique per key.
      const awards = state.awards ?? [];
      expect(new Set(awards.map((a) => a.key)).size).toBe(awards.length);
      for (const a of awards) expect(ids).toContain(a.playerId);
      // Final public view is still privacy-safe.
      checkPublic(state, ctx);
    });
  }

  it("host commands are rejected for non-hosts at every phase", () => {
    const ctx = makeCtx(makePlayers(3));
    const { state } = createPartyState(ctx, PLAYLIST);
    for (const type of ["next", "skip-game", "pause", "extend-pause", "resume", "end-party"] as const) {
      expect(partyAct(state, "p2", false, { scope: "host", type }, ctx).ok).toBe(false);
    }
  });
});
