import { describe, expect, it } from "vitest";
import { finishTheSentence, ftsPublicView } from "@/lib/games/finish-the-sentence";
import { impPrivateView, impPublicView, impostor } from "@/lib/games/impostor";
import { mltPublicView, mostLikelyTo } from "@/lib/games/most-likely-to";
import { whoSaidThat, wstPublicView } from "@/lib/games/who-said-that";
import { at, expectOk, makeCtx, makePlayers } from "./helpers";

describe("Most Likely To", () => {
  it("hides live candidate counts and voter identities during voting", () => {
    const ctx = makeCtx(makePlayers(4));
    let s = mostLikelyTo.init(ctx, mostLikelyTo.defaultConfig(3, ctx.settings)).state;
    s = expectOk(mostLikelyTo.act(s, "p1", { type: "vote", targetId: "p2" }, ctx)).state;
    const view = mltPublicView(s, ctx);
    expect(view.voted).toBe(1);
    expect(view.result).toBeNull();
    expect(JSON.stringify(view)).not.toContain("p2");
  });

  it("reveals aggregated results only, with ties", () => {
    const ctx = makeCtx(makePlayers(4));
    let s = mostLikelyTo.init(ctx, mostLikelyTo.defaultConfig(3, ctx.settings)).state;
    s = expectOk(mostLikelyTo.act(s, "p1", { type: "vote", targetId: "p2" }, ctx)).state;
    s = expectOk(mostLikelyTo.act(s, "p2", { type: "vote", targetId: "p3" }, ctx)).state;
    s = expectOk(mostLikelyTo.act(s, "p3", { type: "vote", targetId: "p2" }, ctx)).state;
    const r = expectOk(mostLikelyTo.act(s, "p4", { type: "vote", targetId: "p3" }, ctx));
    expect(r.state.phase).toBe("RESULT_REVEAL");
    const view = mltPublicView(r.state, ctx);
    expect(view.result?.counts).toEqual({ p2: 2, p3: 2 });
    expect(view.result?.winners).toEqual(["p2", "p3"]);
    expect(JSON.stringify(view)).not.toContain("p1"); // voters never appear
    expect(r.effects.some((e) => e.type === "score")).toBe(false);
  });

  it("rejects duplicate votes and disallowed self votes", () => {
    const ctx = makeCtx(makePlayers(3));
    let s = mostLikelyTo.init(ctx, { rounds: 2, allowSelfVote: false }).state;
    expect(mostLikelyTo.act(s, "p1", { type: "vote", targetId: "p1" }, ctx).ok).toBe(false);
    s = expectOk(mostLikelyTo.act(s, "p1", { type: "vote", targetId: "p2" }, ctx)).state;
    expect(mostLikelyTo.act(s, "p1", { type: "vote", targetId: "p3" }, ctx).ok).toBe(false);
  });
});

describe("Who Said That?", () => {
  function setup() {
    const ctx = makeCtx(makePlayers(3));
    let s = whoSaidThat.init(ctx, whoSaidThat.defaultConfig(3, ctx.settings)).state;
    for (const p of ctx.players) s = expectOk(whoSaidThat.act(s, p.id, { type: "submit-fact", text: `Fact from ${p.id}!`, consent: true }, ctx)).state;
    return { ctx, s };
  }

  it("hides the author while guessing", () => {
    const { ctx, s } = setup();
    expect(s.phase).toBe("GUESSING");
    const view = wstPublicView(s, ctx);
    const fact = s.facts.find((f) => f.id === s.order[0])!;
    expect(view.fact).toBe(fact.text);
    expect(JSON.stringify(view)).not.toContain("authorId");
  });

  it("awards correct guessers but never the author", () => {
    const { ctx, s: start } = setup();
    let s = start;
    const author = s.facts.find((f) => f.id === s.order[0])!.authorId;
    const effects: import("@/lib/engine/types").Effect[] = [];
    for (const p of ctx.players) {
      const r = expectOk(whoSaidThat.act(s, p.id, { type: "guess", targetId: author }, ctx));
      s = r.state;
      effects.push(...r.effects);
    }
    expect(s.phase).toBe("RESULT_REVEAL");
    const scored = effects.filter((e) => e.type === "score").map((e) => (e as { playerId: string }).playerId);
    expect(scored).not.toContain(author);
    expect(scored).toHaveLength(2);
    expect(wstPublicView(s, ctx).result?.authorId).toBe(author);
  });

  it("lets the author withdraw before the reveal", () => {
    const { ctx, s } = setup();
    const author = s.facts.find((f) => f.id === s.order[0])!.authorId;
    const r = expectOk(whoSaidThat.act(s, author, { type: "withdraw" }, ctx));
    const view = wstPublicView(r.state, ctx);
    expect(view.result?.withdrawn).toBe(true);
    expect(view.result?.authorId).toBeNull();
  });

  it("requires explicit identity consent", () => {
    const ctx = makeCtx(makePlayers(3));
    const s = whoSaidThat.init(ctx, whoSaidThat.defaultConfig(3, ctx.settings)).state;
    expect(whoSaidThat.actionSchema.safeParse({ type: "submit-fact", text: "hello world", consent: false }).success).toBe(false);
    expect(s.phase).toBe("SUBMISSION");
  });
});

describe("Finish the Sentence", () => {
  it("shuffles anonymous ballots, blocks self votes, and defers scores", () => {
    const ctx = makeCtx(makePlayers(3));
    let s = finishTheSentence.init(ctx, { rounds: 1, revealAuthors: false }).state;
    for (const p of ctx.players) s = expectOk(finishTheSentence.act(s, p.id, { type: "answer", text: `answer ${p.id}` }, ctx)).state;
    expect(s.phase).toBe("VOTING");
    const ballot = ftsPublicView(s, ctx).ballot;
    expect(ballot).toHaveLength(3);
    expect(JSON.stringify(ballot)).not.toContain("authorId");
    const own = s.answers.find((a) => a.authorId === "p1")!;
    expect(finishTheSentence.act(s, "p1", { type: "vote", answerId: own.id }, ctx).ok).toBe(false);

    const p2Answer = s.answers.find((a) => a.authorId === "p2")!.id;
    const p3Answer = s.answers.find((a) => a.authorId === "p3")!.id;
    s = expectOk(finishTheSentence.act(s, "p1", { type: "vote", answerId: p2Answer }, ctx)).state;
    s = expectOk(finishTheSentence.act(s, "p3", { type: "vote", answerId: p2Answer }, ctx)).state;
    const r = expectOk(finishTheSentence.act(s, "p2", { type: "vote", answerId: p3Answer }, ctx));
    expect(r.state.phase).toBe("RESULT_REVEAL");
    // Scores are deferred while authors are anonymous.
    expect(r.effects.some((e) => e.type === "score")).toBe(false);
    expect(ftsPublicView(r.state, ctx).result?.tallies.every((t) => t.authorId === null)).toBe(true);
    const end = finishTheSentence.timeout(r.state, at(ctx, r.state.deadline));
    expect(end.state.complete).toBe(true);
    const scores = end.effects.filter((e) => e.type === "score") as { playerId: string; points: number }[];
    const p2 = scores.filter((e) => e.playerId === "p2").reduce((a, e) => a + e.points, 0);
    expect(p2).toBe(2 * 50 + 100);
  });

  it("reveals authors and scores immediately when configured", () => {
    const ctx = makeCtx(makePlayers(3));
    let s = finishTheSentence.init(ctx, { rounds: 2, revealAuthors: true }).state;
    for (const p of ctx.players) s = expectOk(finishTheSentence.act(s, p.id, { type: "answer", text: `answer ${p.id}` }, ctx)).state;
    const target = s.answers.find((a) => a.authorId === "p2")!.id;
    s = expectOk(finishTheSentence.act(s, "p1", { type: "vote", answerId: target }, ctx)).state;
    const r = finishTheSentence.timeout(s, at(ctx, s.deadline));
    expect(r.effects.some((e) => e.type === "score")).toBe(true);
    expect(ftsPublicView(r.state, ctx).result?.tallies[0].authorId).toBe("p2");
  });
});

describe("The Impostor", () => {
  function setup(seed = 1) {
    const ctx = makeCtx(makePlayers(4), { seed });
    const s = impostor.init(ctx, impostor.defaultConfig(2, ctx.settings)).state;
    return { ctx, s };
  }

  it("never puts roles or the word in the public view", () => {
    const { ctx, s } = setup();
    const view = JSON.stringify(impPublicView(s, ctx));
    expect(view).not.toContain(s.current!.word);
    expect(view).not.toContain(s.current!.impostorId);
    expect(view).not.toContain("\"role\"");
  });

  it("gives the word to crew only", () => {
    const { ctx, s } = setup();
    const imp = s.current!.impostorId;
    for (const p of ctx.players) {
      const v = impPrivateView(s, p.id);
      if (p.id === imp) {
        expect(v.role).toBe("impostor");
        expect(v.word).toBeNull();
      } else {
        expect(v.role).toBe("crew");
        expect(v.word).toBe(s.current!.word);
      }
    }
  });

  it("rejects crew clues containing the word", () => {
    const { ctx, s: start } = setup();
    let s = impostor.timeout(start, at(ctx, start.deadline)).state; // CLUES
    const crew = ctx.players.find((p) => p.id !== s.current!.impostorId)!.id;
    expect(impostor.act(s, crew, { type: "clue", text: `it's ${s.current!.word}` }, ctx).ok).toBe(false);
    s = expectOk(impostor.act(s, crew, { type: "clue", text: null }, ctx)).state;
    expect(s.current!.clues).toHaveLength(1);
  });

  it("crew wins when the impostor is caught and fails the guess", () => {
    const { ctx, s: start } = setup(3);
    let s = impostor.timeout(start, at(ctx, start.deadline)).state;
    s = impostor.timeout(s, at(ctx, s.deadline)).state; // VOTING
    const imp = s.current!.impostorId;
    for (const p of ctx.players) {
      const target = p.id === imp ? ctx.players.find((x) => x.id !== imp)!.id : imp;
      s = expectOk(impostor.act(s, p.id, { type: "vote", targetId: target }, ctx)).state;
    }
    expect(s.phase).toBe("IMPOSTOR_GUESS");
    const r = expectOk(impostor.act(s, imp, { type: "guess-word", guess: "definitely wrong" }, ctx));
    expect(r.state.current!.winner).toBe("crew");
    const winners = r.effects.filter((e) => e.type === "score").map((e) => (e as { playerId: string }).playerId);
    expect(winners).not.toContain(imp);
    expect(winners).toHaveLength(3);
  });

  it("impostor wins with a correct final guess", () => {
    const { ctx, s: start } = setup(4);
    let s = impostor.timeout(start, at(ctx, start.deadline)).state;
    s = impostor.timeout(s, at(ctx, s.deadline)).state;
    const imp = s.current!.impostorId;
    for (const p of ctx.players) {
      const target = p.id === imp ? ctx.players.find((x) => x.id !== imp)!.id : imp;
      s = expectOk(impostor.act(s, p.id, { type: "vote", targetId: target }, ctx)).state;
    }
    const r = expectOk(impostor.act(s, imp, { type: "guess-word", guess: s.current!.word.toUpperCase() }, ctx));
    expect(r.state.current!.winner).toBe("impostor");
  });

  it("a tied vote lets the impostor escape", () => {
    const { ctx, s: start } = setup(5);
    let s = impostor.timeout(start, at(ctx, start.deadline)).state;
    s = impostor.timeout(s, at(ctx, s.deadline)).state;
    const [a, b, c, d] = ctx.players.map((p) => p.id);
    s = expectOk(impostor.act(s, a, { type: "vote", targetId: b }, ctx)).state;
    s = expectOk(impostor.act(s, b, { type: "vote", targetId: a }, ctx)).state;
    s = expectOk(impostor.act(s, c, { type: "vote", targetId: d }, ctx)).state;
    s = expectOk(impostor.act(s, d, { type: "vote", targetId: c }, ctx)).state;
    expect(s.phase).toBe("RESULT_REVEAL");
    expect(s.current!.winner).toBe("impostor");
  });
});
