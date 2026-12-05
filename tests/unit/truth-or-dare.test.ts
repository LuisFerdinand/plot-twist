import { describe, expect, it } from "vitest";
import { eligibleCards, todPrivateView, todPublicView, truthOrDare, type TodState } from "@/lib/games/truth-or-dare";
import { at, expectOk, makeCtx, makePlayers } from "./helpers";

function submitAll(state: TodState, ctx: ReturnType<typeof makeCtx>) {
  let s = state;
  for (const p of ctx.players) {
    for (let i = 0; i < s.config.truthsPerPlayer; i++) {
      s = expectOk(truthOrDare.act(s, p.id, { type: "submit-card", kind: "truth", text: `Truth ${i} from ${p.id}`, category: "random" }, ctx)).state;
    }
    for (let i = 0; i < s.config.daresPerPlayer; i++) {
      s = expectOk(truthOrDare.act(s, p.id, { type: "submit-card", kind: "dare", text: `Dare ${i} from ${p.id}`, category: "random" }, ctx)).state;
    }
  }
  return s;
}

describe("Anonymous Truth or Dare", () => {
  it("starts in submission and enforces per-player limits", () => {
    const ctx = makeCtx(makePlayers(3));
    const { state } = truthOrDare.init(ctx, truthOrDare.defaultConfig(4, ctx.settings));
    expect(state.phase).toBe("SUBMISSION");
    let s = state;
    s = expectOk(truthOrDare.act(s, "p1", { type: "submit-card", kind: "dare", text: "Do a dance", category: "random" }, ctx)).state;
    const second = truthOrDare.act(s, "p1", { type: "submit-card", kind: "dare", text: "Another dance", category: "random" }, ctx);
    expect(second.ok).toBe(false);
  });

  it("moves to the wheel once everyone has submitted, with a server-chosen target", () => {
    const ctx = makeCtx(makePlayers(3), { settings: {} });
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(3, ctx.settings), variations: ["classic"] });
    const s = submitAll(init.state, ctx);
    expect(s.phase).toBe("SELECTION");
    expect(s.current?.wheel?.targetIds).toHaveLength(1);
    expect(ctx.players.map((p) => p.id)).toContain(s.current!.targets[0]);
  });

  it("never exposes authors, pool or submission order in the public view", () => {
    const ctx = makeCtx(makePlayers(3));
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(3, ctx.settings), variations: ["classic"] });
    let s = submitAll(init.state, ctx);
    s = truthOrDare.timeout(s, at(ctx, s.deadline)).state; // -> CHOICE
    const target = s.current!.targets[0];
    s = expectOk(truthOrDare.act(s, target, { type: "choose", kind: "truth" }, ctx)).state;
    expect(s.phase).toBe("ACTIVE_ROUND");
    const view = JSON.stringify(todPublicView(s, ctx));
    expect(view).not.toContain("authorId");
    expect(view).not.toContain("pool");
    for (const card of s.pool) expect(view).not.toContain(card.id);
  });

  it("presents karma rounds exactly like classic rounds", () => {
    const ctx = makeCtx(makePlayers(3), { seed: 5 });
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(5, ctx.settings), variations: ["karma"] });
    let s = submitAll(init.state, ctx);
    expect(s.current?.variation).toBe("karma");
    expect(todPublicView(s, ctx).variation).toBe("classic");
    s = truthOrDare.timeout(s, at(ctx, s.deadline)).state; // CHOICE
    const target = s.current!.targets[0];
    s = expectOk(truthOrDare.act(s, target, { type: "choose", kind: "truth" }, ctx)).state;
    const card = s.pool.find((c) => c.id === s.current!.cardId)!;
    expect(card.authorId).toBe(target); // self-authored, silently
    expect(JSON.stringify(todPublicView(s, ctx))).not.toMatch(/karma/i);
  });

  it("falls back to a classic round when no karma card is possible", () => {
    const ctx = makeCtx(makePlayers(3));
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(3, ctx.settings), truthsPerPlayer: 0, daresPerPlayer: 0, variations: ["karma", "classic"] });
    // No player cards at all -> karma infeasible.
    expect(init.state.phase).toBe("SELECTION");
    expect(init.state.current?.variation).toBe("classic");
  });

  it("respects player category exclusions when drawing cards", () => {
    const players = makePlayers(2, { 0: ["romance", "personal", "embarrassing", "physical", "social-media"] });
    const ctx = makeCtx(players, { settings: { intensity: "spicy" } });
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(3, ctx.settings), truthsPerPlayer: 0, daresPerPlayer: 0 });
    const cards = eligibleCards(init.state, ctx, { targets: ["p1"] });
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) expect(players[0].excludedCategories).not.toContain(c.category);
  });

  it("only allows the selected player to choose, and safety skip is free", () => {
    const ctx = makeCtx(makePlayers(3));
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(2, ctx.settings), variations: ["classic"] });
    let s = submitAll(init.state, ctx);
    s = truthOrDare.timeout(s, at(ctx, s.deadline)).state;
    const target = s.current!.targets[0];
    const other = ctx.players.find((p) => p.id !== target)!.id;
    expect(truthOrDare.act(s, other, { type: "choose", kind: "dare" }, ctx).ok).toBe(false);
    s = expectOk(truthOrDare.act(s, target, { type: "choose", kind: "dare" }, ctx)).state;
    const r = expectOk(truthOrDare.act(s, target, { type: "skip" }, ctx));
    expect(r.effects.some((e) => e.type === "score")).toBe(false);
    expect(r.state.round).toBe(2);
  });

  it("allows only one safety skip per player per game", () => {
    const ctx = makeCtx(makePlayers(2));
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(10, ctx.settings), truthsPerPlayer: 0, daresPerPlayer: 0, variations: ["classic"] });
    let s = init.state;
    const skippedOnce = new Set<string>();
    let refused = false;
    for (let guard = 0; guard < 40 && !s.complete && !refused; guard++) {
      if (s.phase !== "ACTIVE_ROUND") {
        s = truthOrDare.timeout(s, at(ctx, s.deadline ?? ctx.now)).state;
        continue;
      }
      const target = s.current!.targets[0];
      expect(todPrivateView(s, target).skipsLeft).toBe(skippedOnce.has(target) ? 0 : 1);
      const r = truthOrDare.act(s, target, { type: "skip" }, ctx);
      if (skippedOnce.has(target)) {
        expect(r.ok).toBe(false);
        refused = true;
      } else {
        s = expectOk(r).state;
        skippedOnce.add(target);
      }
    }
    expect(refused).toBe(true);
  });

  it("Everyone Answers reveals answers shuffled without authors", () => {
    const ctx = makeCtx(makePlayers(3));
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(2, ctx.settings), truthsPerPlayer: 1, daresPerPlayer: 0, variations: ["everyone"] });
    let s = submitAll(init.state, ctx);
    expect(s.phase).toBe("ANSWERING");
    for (const p of ctx.players) s = expectOk(truthOrDare.act(s, p.id, { type: "answer", text: `answer-${p.id}` }, ctx)).state;
    expect(s.phase).toBe("RESULT_REVEAL");
    const view = todPublicView(s, ctx);
    expect(view.answers.sort()).toEqual(["answer-p1", "answer-p2", "answer-p3"]);
    expect(JSON.stringify(view)).not.toMatch(/"p\d":/);
  });

  it("The Jury selects the top-voted player", () => {
    const ctx = makeCtx(makePlayers(4));
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(2, ctx.settings), truthsPerPlayer: 0, daresPerPlayer: 0, variations: ["jury"] });
    let s = init.state;
    // Round 1 prefers classic; jury is the only option so it is used.
    expect(s.phase).toBe("JURY");
    for (const voter of ["p1", "p2", "p3"]) s = expectOk(truthOrDare.act(s, voter, { type: "jury-vote", targetId: "p4" }, ctx)).state;
    s = expectOk(truthOrDare.act(s, "p4", { type: "jury-vote", targetId: "p1" }, ctx)).state;
    expect(s.phase).toBe("ACTIVE_ROUND");
    expect(s.current!.targets).toEqual(["p4"]);
  });

  it("Pick Your Poison offers up to three hidden cards", () => {
    const ctx = makeCtx(makePlayers(2));
    const init = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(2, ctx.settings), variations: ["pick"] });
    let s = submitAll(init.state, ctx);
    s = truthOrDare.timeout(s, at(ctx, s.deadline)).state;
    expect(s.phase).toBe("PICK");
    const view = todPublicView(s, ctx);
    expect(view.offered.length).toBe(3);
    expect(JSON.stringify(view.offered)).not.toContain("text");
    s = expectOk(truthOrDare.act(s, s.current!.targets[0], { type: "pick-card", index: 1 }, ctx)).state;
    expect(s.current!.cardId).toBe(s.current!.offered[1]);
  });

  it("completes after the configured number of rounds", () => {
    const ctx = makeCtx(makePlayers(2));
    let s = truthOrDare.init(ctx, { ...truthOrDare.defaultConfig(2, ctx.settings), truthsPerPlayer: 0, daresPerPlayer: 0, variations: ["classic"] }).state;
    let c = ctx;
    for (let i = 0; i < 20 && !s.complete; i++) {
      c = at(c, s.deadline);
      s = truthOrDare.timeout(s, c).state;
    }
    expect(s.complete).toBe(true);
    expect(s.round).toBe(2);
  });
});
