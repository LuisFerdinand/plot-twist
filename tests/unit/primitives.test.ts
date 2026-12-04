import { describe, expect, it } from "vitest";
import { computeAwards } from "@/lib/engine/awards";
import { seededRng, shuffle } from "@/lib/engine/rng";
import { normalizationFactor, scalePoints } from "@/lib/engine/scoring";
import { emptyHistory, selectPlayers } from "@/lib/engine/selection";
import { roomSettingsSchema } from "@/lib/engine/settings";
import { resolveWinner, tally } from "@/lib/engine/voting";

describe("selection", () => {
  const ids = ["a", "b", "c", "d"];

  it("never selects ineligible players", () => {
    const rng = seededRng(1);
    let h = emptyHistory();
    for (let i = 0; i < 50; i++) {
      const r = selectPlayers("random", ["b", "c"], h, 1, rng);
      expect(["b", "c"]).toContain(r.selected[0]);
      h = r.history;
    }
  });

  it("balanced selection spreads picks evenly", () => {
    const rng = seededRng(7);
    let h = emptyHistory();
    for (let i = 0; i < 40; i++) h = selectPlayers("balanced", ids, h, 1, rng).history;
    const counts = Object.values(h.timesSelected);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });

  it("balanced selection avoids immediate repeats", () => {
    const rng = seededRng(3);
    let h = emptyHistory();
    let last: string | undefined;
    for (let i = 0; i < 30; i++) {
      const r = selectPlayers("balanced", ids, h, 1, rng);
      expect(r.selected[0]).not.toBe(last);
      last = r.selected[0];
      h = r.history;
    }
  });

  it("rotation picks everyone once before repeating", () => {
    const rng = seededRng(11);
    let h = emptyHistory();
    const firstCycle: string[] = [];
    for (let i = 0; i < ids.length; i++) {
      const r = selectPlayers("rotation", ids, h, 1, rng);
      firstCycle.push(r.selected[0]);
      h = r.history;
    }
    expect(new Set(firstCycle).size).toBe(ids.length);
  });

  it("selects distinct players for multi-select", () => {
    const r = selectPlayers("balanced", ids, emptyHistory(), 2, seededRng(5));
    expect(new Set(r.selected).size).toBe(2);
  });

  it("handles empty eligibility", () => {
    expect(selectPlayers("balanced", [], emptyHistory(), 1, seededRng(1)).selected).toEqual([]);
  });
});

describe("voting", () => {
  it("aggregates votes and finds leaders", () => {
    const t = tally({ v1: "a", v2: "a", v3: "b" });
    expect(t.counts).toEqual({ a: 2, b: 1 });
    expect(t.leaders).toEqual(["a"]);
    expect(t.total).toBe(3);
  });

  it("ignores invalid targets", () => {
    const t = tally({ v1: "a", v2: "ghost" }, new Set(["a", "b"]));
    expect(t.counts).toEqual({ a: 1 });
  });

  it("resolves ties randomly among leaders only", () => {
    const t = tally({ v1: "a", v2: "b", v3: "c", v4: "a", v5: "b" });
    expect(t.leaders).toEqual(["a", "b"]);
    const seen = new Set<string>();
    for (let s = 0; s < 30; s++) seen.add(resolveWinner(t, seededRng(s))!);
    expect([...seen].sort()).toEqual(["a", "b"]);
  });

  it("returns null with no votes", () => {
    expect(resolveWinner(tally({}), seededRng(1))).toBeNull();
  });
});

describe("scoring", () => {
  it("does not scale games at or under their default length", () => {
    expect(normalizationFactor("who-said-that", 6)).toBe(1);
  });
  it("scales long games down but never below 50%", () => {
    expect(normalizationFactor("who-said-that", 12)).toBe(0.5);
    expect(normalizationFactor("who-said-that", 20)).toBe(0.5);
    expect(scalePoints(100, 0.75)).toBe(80);
  });
});

describe("awards", () => {
  it("derives awards from stats and skips zero counts", () => {
    const awards = computeAwards(
      ["a", "b", "c"],
      { a: 300, b: 500, c: 0 },
      { a: { correctGuesses: 3 }, b: { creativeWins: 2, creativeVotes: 5 }, c: {} },
    );
    const byKey = Object.fromEntries(awards.map((a) => [a.key, a.playerId]));
    expect(byKey["party-mvp"]).toBe("b");
    expect(byKey.detective).toBe("a");
    expect(byKey.comedian).toBe("b");
    expect(byKey["master-of-disguise"]).toBeUndefined();
  });
});

describe("settings", () => {
  it("validates room settings and applies defaults", () => {
    const s = roomSettingsSchema.parse({ partyName: "Friday" });
    expect(s.maxPlayers).toBe(12);
    expect(s.intensity).toBe("fun");
    expect(() => roomSettingsSchema.parse({ partyName: "x", maxPlayers: 50 })).toThrow();
  });
});

describe("rng", () => {
  it("shuffle preserves elements", () => {
    const out = shuffle(seededRng(9), [1, 2, 3, 4, 5]);
    expect(out.sort()).toEqual([1, 2, 3, 4, 5]);
  });
});
